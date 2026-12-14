import { escapeHtml, formatBdt, getBootstrap, renderShell, Store } from './common.js';
import { icon } from './icons.js';

async function initCart() {
  await renderShell('cart');
  const boot = await getBootstrap();
  const delCfg = boot.settings?.delivery_charges || { dhakaBdt: 70, freeOverBdt: 5000 };
  const root = document.getElementById('cartRoot');

  function render() {
    const cart = Store.getCart();
    if (!cart.length) {
      root.innerHTML = `
        <div style="padding:44px 24px;border-radius:16px;border:1px solid #eee;text-align:center;background:#f8f5f5;">
          <div style="display:inline-flex;padding:12px;border-radius:999px;background:#fff;border:1px solid #eee;margin-bottom:12px;color:#f00020;">${icon('shopping-bag', 24)}</div>
          <h2 class="font-serif" style="margin:0 0 10px;">Your cart is empty</h2>
          <p style="color:#777;margin:0 0 20px;">Explore INARA rings or measure your size with our Ring Size Guide.</p>
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
            <a href="/shop.html" class="btn btn-primary">Shop Rings</a>
            <a href="/ring-size-guide.html" class="btn btn-outline">Ring Size Guide</a>
          </div>
        </div>`;
      return;
    }

    const subtotal = cart.reduce((s, c) => s + Number(c.unitPriceBdt) * Number(c.quantity), 0);
    const estDelivery = subtotal >= Number(delCfg.freeOverBdt ?? 5000) ? 0 : Number(delCfg.dhakaBdt ?? 70);

    root.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:26px;align-items:start;">
        <div style="display:grid;gap:14px;">
          ${cart.map((item) => {
            const cust = item.customization || {};
            const custLines = [];
            if (cust.engravedName) custLines.push(`Engraving: ${escapeHtml(cust.engravedName)}`);
            if (cust.specialDate) custLines.push(`Date: ${escapeHtml(cust.specialDate)}`);
            if (cust.shortMessage) custLines.push(`Message: ${escapeHtml(cust.shortMessage)}`);
            if (cust.additionalNotes) custLines.push(`Notes: ${escapeHtml(cust.additionalNotes)}`);
            return `
              <div style="display:flex;gap:14px;padding:16px;border-radius:14px;border:1px solid #eee;background:#fff;align-items:flex-start;">
                <img src="${escapeHtml(item.imageUrl || '/images/catalog/minimalist-rings.svg')}" alt="${escapeHtml(item.title)}" width="84" height="84" loading="lazy" decoding="async" style="width:84px;height:84px;border-radius:10px;object-fit:cover;background:#f8f5f5;" />
                <div style="flex:1;">
                  <a href="/product.html?slug=${encodeURIComponent(item.slug)}" style="font-weight:700;font-size:15px;">${escapeHtml(item.title)}</a>
                  <div style="font-size:12.5px;color:#666;margin:4px 0;">
                    Size: <strong>US ${escapeHtml(item.usSize)}</strong>${item.diameterMm ? ` (${item.diameterMm} mm)` : ''}
                    ${item.variantName ? ` &middot; Finish: <strong>${escapeHtml(item.variantName)}</strong>` : ''}
                  </div>
                  ${custLines.length ? `<div style="font-size:12px;color:#555;background:#f8f5f5;padding:6px 10px;border-radius:8px;margin:6px 0;">${custLines.join(' &middot; ')}</div>` : ''}
                  ${cust.fingerprintUrl ? `<div style="display:flex;align-items:center;gap:8px;margin-top:6px;"><img src="${escapeHtml(cust.fingerprintUrl)}" alt="Fingerprint" style="width:36px;height:36px;border-radius:6px;object-fit:cover;border:1px solid #ddd;" /><small style="color:#555;">Fingerprint uploaded</small></div>` : ''}
                  ${cust.referenceUrl ? `<div style="display:flex;align-items:center;gap:8px;margin-top:6px;"><img src="${escapeHtml(cust.referenceUrl)}" alt="Reference" style="width:36px;height:36px;border-radius:6px;object-fit:cover;border:1px solid #ddd;" /><small style="color:#555;">Reference image uploaded</small></div>` : ''}
                  <div style="display:flex;align-items:center;justify-content:space-between;margin-top:10px;flex-wrap:wrap;gap:10px;">
                    <div style="display:inline-flex;align-items:center;gap:8px;border:1px solid #ddd;border-radius:999px;padding:2px 8px;">
                      <button type="button" data-qty-dec="${escapeHtml(item.key)}" style="border:none;background:none;font-size:16px;padding:4px 6px;">&minus;</button>
                      <strong style="font-size:13px;">${item.quantity}</strong>
                      <button type="button" data-qty-inc="${escapeHtml(item.key)}" style="border:none;background:none;font-size:16px;padding:4px 6px;">+</button>
                    </div>
                    <strong style="color:#F00020;font-size:15px;">${formatBdt(item.unitPriceBdt * item.quantity)}</strong>
                    <button type="button" data-remove="${escapeHtml(item.key)}" style="border:none;background:none;color:#777;font-size:12.5px;text-decoration:underline;">Remove</button>
                  </div>
                </div>
              </div>`;
          }).join('')}
        </div>

        <div style="padding:22px;border-radius:16px;border:1px solid #eee;background:#f8f5f5;display:grid;gap:12px;">
          <h2 style="margin:0;font-size:18px;">Order Summary</h2>
          <div style="display:flex;justify-content:space-between;font-size:14px;">
            <span>Subtotal</span>
            <strong>${formatBdt(subtotal)}</strong>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:14px;">
            <span>Estimated Dhaka Delivery</span>
            <strong>${estDelivery === 0 ? 'Free' : formatBdt(estDelivery)}</strong>
          </div>
          <p style="margin:0;font-size:12px;color:#777;">Free delivery on orders ৳5,000+. Coupons like <strong>INARA10</strong> apply at checkout.</p>
          <a href="/checkout.html" class="btn btn-primary btn-full">Proceed to Checkout</a>
          <a href="/shop.html" class="btn btn-outline btn-full">Continue Shopping</a>
        </div>
      </div>`;
  }

  root.addEventListener('click', (e) => {
    const dec = e.target.closest('[data-qty-dec]');
    if (dec) { Store.updateQty(dec.dataset.qtyDec, -1); render(); return; }
    const inc = e.target.closest('[data-qty-inc]');
    if (inc) { Store.updateQty(inc.dataset.qtyInc, 1); render(); return; }
    const rem = e.target.closest('[data-remove]');
    if (rem) { Store.removeFromCart(rem.dataset.remove); render(); }
  });

  render();
}

initCart();

