import { escapeHtml, formatBdt, renderShell, Store } from './common.js';
import { icon } from './icons.js';

async function initWishlist() {
  await renderShell('shop');
  const root = document.getElementById('wishlistRoot');

  function render() {
    const items = Store.getWishlist();
    if (!items.length) {
      root.innerHTML = `
        <div style="padding:40px;border-radius:16px;border:1px solid #eee;text-align:center;background:#f8f5f5;">
          <div style="display:inline-flex;padding:12px;border-radius:999px;background:#fff;border:1px solid #eee;margin-bottom:12px;color:#f00020;">${icon('heart', 24)}</div>
          <h2 class="font-serif" style="margin:0 0 10px;">Your wishlist is empty</h2>
          <a href="/shop.html" class="btn btn-primary">Explore INARA Rings</a>
        </div>`;
      return;
    }
    root.innerHTML = `
      <div class="product-grid">
        ${items.map((w) => `
          <article class="product-card">
            <div class="product-media">
              <a href="/product.html?slug=${encodeURIComponent(w.slug)}">
                <img src="${escapeHtml(w.imageUrl || '/images/catalog/minimalist-rings.svg')}" alt="${escapeHtml(w.title)}" width="280" height="280" loading="lazy" decoding="async" />
              </a>
            </div>
            <div class="product-body">
              <span class="product-cat">${escapeHtml(w.categoryName || 'Rings')}</span>
              <h3 class="product-title"><a href="/product.html?slug=${encodeURIComponent(w.slug)}">${escapeHtml(w.title)}</a></h3>
              <div class="product-price-row">
                <span class="price-now">${formatBdt(w.priceBdt)}</span>
                ${w.previousPriceBdt ? `<span class="price-old">${formatBdt(w.previousPriceBdt)}</span>` : ''}
              </div>
              <div class="product-card-actions">
                <a href="/product.html?slug=${encodeURIComponent(w.slug)}" class="btn btn-primary btn-sm">Select Size</a>
                <button type="button" class="btn btn-outline btn-sm" data-wish-rm="${escapeHtml(w.id)}">Remove</button>
              </div>
            </div>
          </article>
        `).join('')}
      </div>`;
  }

  root.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-wish-rm]');
    if (!btn) return;
    const item = Store.getWishlist().find((x) => x.id === btn.dataset.wishRm);
    if (item) {
      Store.toggleWishlist(item);
      render();
    }
  });

  render();
}

initWishlist();

