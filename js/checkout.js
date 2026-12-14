import {
  api,
  escapeHtml,
  formatBdt,
  getBootstrap,
  renderShell,
  showToast,
  Store,
  trackEvent
} from './common.js';
import { icon } from './icons.js';

async function initCheckout() {
  await renderShell('cart');
  const root = document.getElementById('checkoutRoot');
  const cart = Store.getCart();

  if (!cart.length) {
    root.innerHTML = `
      <div style="padding:40px;border-radius:16px;border:1px solid #eee;text-align:center;">
        <h2 class="font-serif" style="margin:0 0 10px;">Your cart is empty</h2>
        <a href="/shop.html" class="btn btn-primary">Browse INARA Rings</a>
      </div>`;
    return;
  }

  const boot = await getBootstrap();
  const delCfg = boot.settings?.delivery_charges || { dhakaBdt: 70, outsideDhakaBdt: 130, freeOverBdt: 5000 };
  const advCfg = boot.settings?.advance_payment_rule || { enabled: true, amountBdt: 200, applyToCustomizableOnly: true };
  const { user } = await api('/api/auth/me').catch(() => ({ user: null }));

  const idempotencyKey = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `idemp-${Date.now()}`;

  let paymentMethod = 'COD';
  let appliedDiscount = 0;
  let appliedCoupon = '';

  const subtotal = cart.reduce((s, c) => s + Number(c.unitPriceBdt) * Number(c.quantity), 0);
  const hasCustom = cart.some((c) => c.isCustomizable);

  trackEvent('InitiateCheckout', {
    content_ids: cart.map((c) => c.productId),
    value: subtotal,
    currency: 'BDT',
    num_items: cart.reduce((s, c) => s + c.quantity, 0)
  });

  root.innerHTML = `
    <form id="checkoutForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(310px,1fr));gap:28px;align-items:start;">
      <div style="display:grid;gap:14px;padding:22px;border-radius:16px;border:1px solid #eee;background:#fff;">
        <h2 style="margin:0;font-size:18px;">Customer &amp; Delivery Details</h2>
        <div id="checkoutError" style="display:none;padding:12px;border-radius:10px;background:#fef2f2;color:#b91c1c;font-size:13px;"></div>

        <div>
          <label class="field-label">Full Name *</label>
          <input id="ckName" class="text-input" required value="${escapeHtml(user?.name || '')}" placeholder="Your full name" />
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          <div>
            <label class="field-label">Phone *</label>
            <input id="ckPhone" class="text-input" required value="${escapeHtml(user?.phone || '')}" placeholder="01XXXXXXXXX" />
          </div>
          <div>
            <label class="field-label">Email (Optional)</label>
            <input id="ckEmail" type="email" class="text-input" value="${escapeHtml(user?.email || '')}" placeholder="you@example.com" />
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          <div>
            <label class="field-label">District *</label>
            <select id="ckDistrict" class="select-input">
              <option value="Dhaka">Dhaka City</option>
              <option value="Chattogram">Chattogram</option>
              <option value="Sylhet">Sylhet</option>
              <option value="Rajshahi">Rajshahi</option>
              <option value="Khulna">Khulna</option>
              <option value="Other">Outside Dhaka (Nationwide)</option>
            </select>
          </div>
          <div>
            <label class="field-label">Area / Thana</label>
            <input id="ckArea" class="text-input" placeholder="e.g. Bashundhara R/A" />
          </div>
        </div>

        <div>
          <label class="field-label">Full Delivery Address *</label>
          <textarea id="ckAddress" rows="3" required class="textarea-input" placeholder="House, Road, Block, Landmark"></textarea>
        </div>

        <div>
          <label class="field-label">Payment Method *</label>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;" id="ckPayMethods">
            ${['COD', 'BKASH', 'NAGAD', 'SSLCOMMERZ'].map((m) => `
              <button type="button" data-pay="${m}" style="padding:10px 12px;border-radius:10px;border:${m === 'COD' ? '2px solid #F00020' : '1px solid #ddd'};background:${m === 'COD' ? '#fff5f6' : '#fff'};font-weight:600;font-size:13px;">
                ${m === 'COD' ? 'Cash on Delivery' : m}
              </button>
            `).join('')}
          </div>
        </div>

        <div id="ckTrxWrap" style="display:none;">
          <label class="field-label">Transaction ID (verified by admin before dispatch)</label>
          <input id="ckTrxId" class="text-input" placeholder="Enter TrxID after sending" />
        </div>

        <div style="display:grid;grid-template-columns:1fr auto;gap:8px;align-items:end;">
          <div>
            <label class="field-label">Coupon Code (Try INARA10)</label>
            <input id="ckCoupon" class="text-input" placeholder="INARA10" />
          </div>
          <button type="button" id="ckApplyCouponBtn" class="btn btn-outline">Apply</button>
        </div>

        <div>
          <label class="field-label">Order Notes</label>
          <input id="ckNotes" class="text-input" placeholder="Gift note or preferred delivery time" />
        </div>
      </div>

      <div style="padding:22px;border-radius:16px;border:1px solid #eee;background:#f8f5f5;display:grid;gap:12px;">
        <h2 style="margin:0;font-size:18px;">Order Summary (${cart.length} item${cart.length > 1 ? 's' : ''})</h2>
        <div style="display:grid;gap:8px;border-bottom:1px solid #e5e5e5;padding-bottom:12px;">
          ${cart.map((c) => `
            <div style="display:flex;justify-content:space-between;font-size:13.5px;gap:10px;">
              <span>${escapeHtml(c.title)} (US ${escapeHtml(c.usSize)}) &times; ${c.quantity}</span>
              <strong>${formatBdt(c.unitPriceBdt * c.quantity)}</strong>
            </div>
          `).join('')}
        </div>
        <div id="ckSummaryRows" style="display:grid;gap:8px;font-size:14px;"></div>
        <button type="submit" id="ckSubmitBtn" class="btn btn-primary btn-full">Place Order</button>
        <p style="margin:0;font-size:12px;color:#666;">Server-verified totals, atomic stock check &amp; 9-stage tracking.</p>
      </div>
    </form>
  `;

  function updateSummary() {
    const district = document.getElementById('ckDistrict').value;
    const afterDiscount = Math.max(0, subtotal - appliedDiscount);
    const delivery = afterDiscount >= Number(delCfg.freeOverBdt ?? 5000)
      ? 0
      : district === 'Dhaka'
        ? Number(delCfg.dhakaBdt ?? 70)
        : Number(delCfg.outsideDhakaBdt ?? 130);
    const total = afterDiscount + delivery;
    const advance = advCfg.enabled && (!advCfg.applyToCustomizableOnly || hasCustom)
      ? Math.min(total, Number(advCfg.amountBdt ?? 200))
      : 0;
    const remaining = Math.max(0, total - advance);

    document.getElementById('ckSummaryRows').innerHTML = `
      <div style="display:flex;justify-content:space-between;"><span>Subtotal</span><strong>${formatBdt(subtotal)}</strong></div>
      ${appliedDiscount > 0 ? `<div style="display:flex;justify-content:space-between;color:#16a34a;"><span>Coupon (${escapeHtml(appliedCoupon)})</span><strong>-${formatBdt(appliedDiscount)}</strong></div>` : ''}
      <div style="display:flex;justify-content:space-between;"><span>Delivery (${district === 'Dhaka' ? 'Dhaka City' : 'Outside Dhaka'})</span><strong>${delivery === 0 ? 'Free' : formatBdt(delivery)}</strong></div>
      <div style="display:flex;justify-content:space-between;font-size:18px;border-top:1px solid #e5e5e5;padding-top:10px;">
        <strong>Total</strong><strong style="color:#F00020;">${formatBdt(total)}</strong>
      </div>
      ${advance > 0 ? `
        <div style="font-size:12.5px;color:#555;background:#fff;padding:10px;border-radius:8px;border:1px solid #e5e5e5;">
          Custom Ring Advance: <strong>${formatBdt(advance)}</strong> &middot; On Delivery: <strong>${formatBdt(remaining)}</strong>
        </div>` : ''}
    `;
  }
  updateSummary();

  document.getElementById('ckDistrict').addEventListener('change', updateSummary);

  document.getElementById('ckPayMethods').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pay]');
    if (!btn) return;
    paymentMethod = btn.dataset.pay;
    document.querySelectorAll('#ckPayMethods [data-pay]').forEach((b) => {
      const active = b.dataset.pay === paymentMethod;
      b.style.border = active ? '2px solid #F00020' : '1px solid #ddd';
      b.style.background = active ? '#fff5f6' : '#fff';
    });
    document.getElementById('ckTrxWrap').style.display =
      paymentMethod === 'BKASH' || paymentMethod === 'NAGAD' ? 'block' : 'none';
    trackEvent('AddPaymentInfo', { value: subtotal, currency: 'BDT', payment_method: paymentMethod });
  });

  document.getElementById('ckApplyCouponBtn').addEventListener('click', async () => {
    const code = document.getElementById('ckCoupon').value.trim();
    if (!code) return;
    try {
      const res = await api('/api/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({ code, subtotal })
      });
      appliedDiscount = res.discountAmount;
      appliedCoupon = res.code;
      showToast(`Coupon ${res.code} applied (-${formatBdt(res.discountAmount)})!`);
      updateSummary();
    } catch (err) {
      appliedDiscount = 0;
      appliedCoupon = '';
      showToast(err.message, 'error');
      updateSummary();
    }
  });

  document.getElementById('checkoutForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('checkoutError');
    const submitBtn = document.getElementById('ckSubmitBtn');
    errEl.style.display = 'none';
    submitBtn.disabled = true;
    submitBtn.textContent = 'Confirming Order...';

    try {
      const phone = document.getElementById('ckPhone').value.trim();
      const res = await api('/api/orders', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({
          customerName: document.getElementById('ckName').value.trim(),
          phone,
          email: document.getElementById('ckEmail').value.trim() || null,
          district: document.getElementById('ckDistrict').value,
          cityArea: document.getElementById('ckArea').value.trim() || null,
          deliveryAddress: document.getElementById('ckAddress').value.trim(),
          orderNotes: document.getElementById('ckNotes').value.trim() || null,
          paymentMethod,
          transactionId: document.getElementById('ckTrxId').value.trim() || null,
          couponCode: appliedCoupon || document.getElementById('ckCoupon').value.trim() || null,
          items: cart.map((c) => ({
            productId: c.productId,
            quantity: c.quantity,
            usSize: c.usSize,
            diameterMm: c.diameterMm,
            variantName: c.variantName,
            customization: c.customization
          }))
        })
      });

      if (res.shouldFireBrowserPurchase && res.purchaseEventId) {
        trackEvent('Purchase', { value: res.totalAmount, currency: 'BDT', order_id: res.orderNumber }, { eventId: res.purchaseEventId, orderNumber: res.orderNumber });
      }
      Store.clearCart();

      root.innerHTML = `
        <div style="max-width:620px;margin:0 auto;padding:32px;border-radius:16px;border:1px solid #e1e3e5;background:#fff;text-align:center;">
          <div style="width:52px;height:52px;border-radius:999px;background:#ecfdf3;color:#16a34a;display:inline-flex;align-items:center;justify-content:center;margin-bottom:12px;">${icon('check-circle', 28)}</div>
          <p class="section-kicker">Order Confirmed in Queue</p>
          <h2 class="section-title" style="margin-bottom:8px;">Thank You for Your Order</h2>
          <p style="color:#555;margin-bottom:18px;">
            Your Order ID is <strong style="color:#F00020;font-size:18px;">${escapeHtml(res.orderNumber)}</strong>
          </p>
          <div style="padding:16px;border-radius:12px;background:#f8f5f5;text-align:left;margin-bottom:22px;font-size:14px;display:grid;gap:6px;">
            <div style="display:flex;justify-content:space-between;"><span>Order Total</span><strong>${formatBdt(res.totalAmount)}</strong></div>
            ${res.advancePayable > 0 ? `<div style="display:flex;justify-content:space-between;"><span>Custom Ring Advance</span><strong>${formatBdt(res.advancePayable)}</strong></div>` : ''}
            <div style="display:flex;justify-content:space-between;"><span>Payable on Delivery</span><strong>${formatBdt(res.remainingPayable)}</strong></div>
          </div>
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
            <a href="/track-order.html?orderNumber=${encodeURIComponent(res.orderNumber)}&phone=${encodeURIComponent(phone)}" class="btn btn-primary">Track Order</a>
            <a href="/shop.html" class="btn btn-outline">Continue Shopping</a>
          </div>
        </div>`;
    } catch (err) {
      errEl.textContent = err.message;
      errEl.style.display = 'block';
      submitBtn.disabled = false;
      submitBtn.textContent = 'Place Order';
    }
  });
}

initCheckout();

