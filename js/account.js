import { api, escapeHtml, formatBdt, renderShell, showToast } from './common.js';
import { icon } from './icons.js';

async function initAccount() {
  await renderShell('account');
  const root = document.getElementById('accountRoot');

  async function load() {
    const { user } = await api('/api/auth/me').catch(() => ({ user: null }));
    const { products } = await api('/api/products').catch(() => ({ products: [] }));

    if (!user) {
      root.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:24px;">
          <form id="custLoginForm" style="padding:24px;border-radius:16px;border:1px solid #eee;background:#fff;display:grid;gap:12px;">
            <h2 class="font-serif" style="margin:0;font-size:24px;">Sign In</h2>
            <div>
              <label class="field-label">Email or Phone</label>
              <input id="lgId" class="text-input" required placeholder="you@example.com or 01XXXXXXXXX" />
            </div>
            <div>
              <label class="field-label">Password</label>
              <input id="lgPass" type="password" class="text-input" required />
            </div>
            <button type="submit" class="btn btn-primary">Sign In</button>
          </form>

          <form id="custRegForm" style="padding:24px;border-radius:16px;border:1px solid #eee;background:#f8f5f5;display:grid;gap:12px;">
            <h2 class="font-serif" style="margin:0;font-size:24px;">Create Customer Account</h2>
            <div>
              <label class="field-label">Full Name *</label>
              <input id="rgName" class="text-input" required placeholder="Your full name" />
            </div>
            <div>
              <label class="field-label">Phone *</label>
              <input id="rgPhone" class="text-input" required placeholder="01XXXXXXXXX" />
            </div>
            <div>
              <label class="field-label">Email (Optional)</label>
              <input id="rgEmail" type="email" class="text-input" placeholder="you@example.com" />
            </div>
            <div>
              <label class="field-label">Password (6+ chars) *</label>
              <input id="rgPass" type="password" minlength="6" class="text-input" required />
            </div>
            <button type="submit" class="btn btn-dark">Register</button>
          </form>
        </div>`;

      document.getElementById('custLoginForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await api('/api/auth/login', {
            method: 'POST',
            body: JSON.stringify({
              identifier: document.getElementById('lgId').value.trim(),
              password: document.getElementById('lgPass').value
            })
          });
          showToast('Signed in successfully!');
          load();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });

      document.getElementById('custRegForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await api('/api/auth/register', {
            method: 'POST',
            body: JSON.stringify({
              name: document.getElementById('rgName').value.trim(),
              phone: document.getElementById('rgPhone').value.trim(),
              email: document.getElementById('rgEmail').value.trim() || null,
              password: document.getElementById('rgPass').value
            })
          });
          showToast('Account created!');
          load();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
      return;
    }

    const { orders } = await api('/api/account/orders').catch(() => ({ orders: [] }));
    root.innerHTML = `
      <div style="padding:20px 24px;border-radius:16px;border:1px solid #eee;background:#fff;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:24px;">
        <div>
          <strong style="font-size:18px;">${escapeHtml(user.name)}</strong>
          <div style="font-size:13px;color:#666;">${escapeHtml(user.phone || '')} ${user.email ? ` &middot; ${escapeHtml(user.email)}` : ''} &middot; Roles: ${escapeHtml(user.roles.join(', '))}</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${user.roles.some((r) => r === 'Admin' || r === 'Super Admin') ? '<a href="/admin.html" class="btn btn-dark btn-sm">Open Admin</a>' : ''}
          <button type="button" id="custLogoutBtn" class="btn btn-outline btn-sm">${icon('log-out', 15)}<span>Sign Out</span></button>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:24px;align-items:start;">
        <div style="padding:22px;border-radius:16px;border:1px solid #eee;background:#fff;">
          <h2 class="font-serif" style="margin:0 0 14px;font-size:22px;">Order History (${orders.length})</h2>
          ${orders.length ? `
            <div style="display:grid;gap:10px;">
              ${orders.map((o) => `
                <div style="padding:12px;border:1px solid #eee;border-radius:10px;display:flex;justify-content:space-between;align-items:center;gap:10px;">
                  <div>
                    <strong style="color:#F00020;">${escapeHtml(o.order_number)}</strong>
                    <div style="font-size:12.5px;color:#666;">${escapeHtml(o.order_status)} &middot; ${formatBdt(o.total_amount_bdt)}</div>
                  </div>
                  <a href="/track-order.html?orderNumber=${encodeURIComponent(o.order_number)}&phone=${encodeURIComponent(o.phone)}" class="btn btn-outline btn-sm">Track</a>
                </div>
              `).join('')}
            </div>
          ` : '<p style="color:#777;font-size:14px;">No orders placed with this account yet.</p>'}
        </div>

        <form id="custReviewForm" style="padding:22px;border-radius:16px;border:1px solid #eee;background:#f8f5f5;display:grid;gap:12px;">
          <h2 class="font-serif" style="margin:0;font-size:22px;">Write a Product Review</h2>
          <p style="margin:0;font-size:12.5px;color:#666;">Reviews enter moderation and appear on the storefront once approved in Admin.</p>
          <div>
            <label class="field-label">Select Ring</label>
            <select id="rvProductId" class="select-input">
              ${products.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.title)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="field-label">Rating</label>
            <select id="rvRating" class="select-input">
              <option value="5">5 Stars — Loved it</option>
              <option value="4">4 Stars — Great</option>
              <option value="3">3 Stars — Good</option>
              <option value="2">2 Stars — Fair</option>
              <option value="1">1 Star — Poor</option>
            </select>
          </div>
          <div>
            <label class="field-label">Your Review</label>
            <textarea id="rvText" rows="3" minlength="5" required class="textarea-input" placeholder="Share your fit and engraving experience..."></textarea>
          </div>
          <button type="submit" class="btn btn-primary">Submit Review</button>
        </form>
      </div>`;

    document.getElementById('custLogoutBtn').addEventListener('click', async () => {
      await api('/api/auth/logout', { method: 'POST' });
      showToast('Signed out.');
      load();
    });

    document.getElementById('custReviewForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api('/api/reviews', {
          method: 'POST',
          body: JSON.stringify({
            productId: document.getElementById('rvProductId').value,
            rating: Number(document.getElementById('rvRating').value),
            reviewText: document.getElementById('rvText').value.trim()
          })
        });
        showToast('Review submitted for admin approval!');
        document.getElementById('rvText').value = '';
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  load();
}

initAccount();

