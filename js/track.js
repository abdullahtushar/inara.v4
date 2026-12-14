import { api, escapeHtml, formatBdt, renderShell } from './common.js';
import { icon } from './icons.js';

const COURIER_LABELS = { steadfast: 'Steadfast Courier', pathao: 'Pathao Courier', carrybee: 'CarryBee' };

async function initTrack() {
  await renderShell('track');
  const params = new URLSearchParams(window.location.search);
  const orderInput = document.getElementById('trOrderNum');
  const phoneInput = document.getElementById('trPhone');
  const resultEl = document.getElementById('trackResult');

  if (params.get('orderNumber')) orderInput.value = params.get('orderNumber');
  if (params.get('phone')) phoneInput.value = params.get('phone');

  async function lookup() {
    const orderNumber = orderInput.value.trim();
    const phone = phoneInput.value.trim();
    if (!orderNumber || !phone) return;
    resultEl.innerHTML = '<p style="color:#777;">Looking up order...</p>';
    try {
      const data = await api(`/api/orders/track?orderNumber=${encodeURIComponent(orderNumber)}&phone=${encodeURIComponent(phone)}`);
      const { order, items, history, payment, shipment, stages } = data;
      const activeIdx = stages.indexOf(order.order_status);

      resultEl.innerHTML = `
        <div style="padding:24px;border-radius:16px;border:1px solid #eee;background:#fff;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:14px;">
            <div>
              <span style="font-size:12px;color:#777;">Order Number</span>
              <h2 style="margin:2px 0 0;color:#F00020;font-size:22px;">${escapeHtml(order.order_number)}</h2>
            </div>
            <div style="text-align:right;">
              <span class="pill pill-red">${escapeHtml(order.order_status)}</span>
              <span class="pill" style="margin-left:6px;">Payment: ${escapeHtml(order.payment_status)}${payment?.verified_server_side ? ' (Verified)' : ''}</span>
            </div>
          </div>

          <div class="stage-timeline">
            ${stages.filter((s) => s !== 'Cancelled' || order.order_status === 'Cancelled').map((stage, idx) => {
              let cls = '';
              if (order.order_status === 'Cancelled') cls = stage === 'Cancelled' ? 'current' : '';
              else if (idx < activeIdx) cls = 'done';
              else if (idx === activeIdx) cls = 'current';
              return `<div class="stage-step ${cls}">${escapeHtml(stage)}</div>`;
            }).join('')}
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px;margin-top:20px;">
            <div style="padding:14px;border-radius:12px;background:#f8f5f5;">
              <strong style="display:flex;align-items:center;gap:6px;margin-bottom:8px;">${icon('truck', 16)}<span>Delivery &amp; Payment</span></strong>
              <div style="font-size:13px;line-height:1.7;color:#444;">
                <div>Recipient: <strong>${escapeHtml(order.customer_name)}</strong></div>
                <div>Address: ${escapeHtml(order.delivery_address)}, ${escapeHtml(order.district)}</div>
                <div>Method: <strong>${escapeHtml(order.payment_method)}</strong></div>
                <div>Total: <strong>${formatBdt(order.total_amount_bdt)}</strong></div>
                ${shipment ? `<div style="margin-top:6px;padding-top:6px;border-top:1px solid #e5e5e5;">Courier: <strong>${escapeHtml(COURIER_LABELS[shipment.provider] || shipment.provider)}</strong>${shipment.mode === 'DEMO' ? ' <span class="pill">DEMO</span>' : ''}<br>Tracking: <code>${escapeHtml(shipment.tracking_code)}</code> (${escapeHtml(shipment.courier_status)})</div>` : ''}
              </div>
            </div>
            <div style="padding:14px;border-radius:12px;background:#f8f5f5;">
              <strong style="display:flex;align-items:center;gap:6px;margin-bottom:8px;">${icon('clipboard-list', 16)}<span>Status Log</span></strong>
              <div style="display:grid;gap:6px;font-size:12.5px;color:#444;">
                ${history.map((h) => `<div><strong>${escapeHtml(h.new_status)}</strong> &mdash; ${escapeHtml(h.note || '')} <span style="color:#888;">(${new Date(h.created_at).toLocaleString()})</span></div>`).join('')}
              </div>
            </div>
          </div>

          <h3 style="margin:22px 0 10px;font-size:16px;">Ordered Rings</h3>
          <div style="display:grid;gap:10px;">
            ${items.map((it) => {
              let cust = null;
              try { cust = it.customization_data ? JSON.parse(it.customization_data) : null; } catch {}
              return `
                <div style="display:flex;gap:12px;padding:12px;border:1px solid #eee;border-radius:12px;align-items:center;">
                  <img src="${escapeHtml(it.image_path_snapshot || '/images/catalog/minimalist-rings.svg')}" alt="${escapeHtml(it.product_name_snapshot)}" width="58" height="58" loading="lazy" decoding="async" style="width:58px;height:58px;border-radius:8px;object-fit:cover;" />
                  <div style="flex:1;">
                    <strong>${escapeHtml(it.product_name_snapshot)}</strong>
                    <div style="font-size:12.5px;color:#666;">Size US ${escapeHtml(it.selected_ring_size)}${it.variant_name ? ` &middot; ${escapeHtml(it.variant_name)}` : ''} &times; ${it.quantity}</div>
                    ${cust ? `<div style="font-size:12px;color:#555;margin-top:4px;">Custom: ${escapeHtml([cust.engravedName, cust.specialDate, cust.shortMessage].filter(Boolean).join(' | '))}</div>` : ''}
                  </div>
                  <strong>${formatBdt(it.line_total_bdt)}</strong>
                </div>`;
            }).join('')}
          </div>
        </div>`;
    } catch (err) {
      resultEl.innerHTML = `<div style="padding:16px;border-radius:12px;background:#fef2f2;color:#b91c1c;font-size:14px;">${escapeHtml(err.message)}</div>`;
    }
  }

  document.getElementById('trackForm').addEventListener('submit', (e) => {
    e.preventDefault();
    lookup();
  });

  if (orderInput.value && phoneInput.value) lookup();
}

initTrack();

