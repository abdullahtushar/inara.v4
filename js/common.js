import { icon } from './icons.js';

export const CART_KEY = 'inara_cart_v1';
export const WISHLIST_KEY = 'inara_wishlist_v1';
export const CUSTOM_PRODUCTS_KEY = 'inara_custom_products_v1';
export const BANNER_KEY = 'inara_home_banner_v1';

export const DemoBannerSync = {
  get() {
    try {
      const raw = JSON.parse(localStorage.getItem(BANNER_KEY) || 'null');
      return raw && typeof raw === 'object' ? raw : null;
    } catch {
      return null;
    }
  },
  save(banner) {
    try {
      localStorage.setItem(BANNER_KEY, JSON.stringify(banner));
    } catch {}
  },
  clear() {
    try {
      localStorage.removeItem(BANNER_KEY);
    } catch {}
  }
};

export const DemoProductSync = {
  getAll() {
    try {
      const raw = JSON.parse(localStorage.getItem(CUSTOM_PRODUCTS_KEY) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  },
  saveAll(list) {
    try {
      localStorage.setItem(CUSTOM_PRODUCTS_KEY, JSON.stringify(list));
    } catch {}
  },
  upsert(product) {
    if (!product || !product.id) return;
    const entry = {
      ...product,
      updatedAt: product.updatedAt || new Date().toISOString()
    };
    const list = DemoProductSync.getAll().filter((p) => p.id !== entry.id && p.slug !== entry.slug);
    list.unshift(entry);
    DemoProductSync.saveAll(list);
    try {
      const wish = JSON.parse(localStorage.getItem(WISHLIST_KEY) || '[]');
      if (Array.isArray(wish) && wish.some((w) => w.id === entry.id)) {
        const imgObj = entry.images?.[0];
        const nextWish = wish.map((w) =>
          w.id === entry.id
            ? {
                ...w,
                slug: entry.slug,
                title: entry.title,
                priceBdt: entry.priceBdt,
                previousPriceBdt: entry.previousPriceBdt,
                imageUrl: imgObj?.thumbUrl || imgObj?.url || w.imageUrl,
                categoryName: entry.categoryName || w.categoryName
              }
            : w
        );
        localStorage.setItem(WISHLIST_KEY, JSON.stringify(nextWish));
      }
    } catch {}
  },
  remove(productId) {
    const list = DemoProductSync.getAll().filter((p) => p.id !== productId);
    DemoProductSync.saveAll(list);
  },
  findBySlug(slug) {
    return DemoProductSync.getAll().find((p) => p.slug === slug && p.productStatus === 'ACTIVE') || null;
  },
  mergeSingle(serverProduct) {
    if (!serverProduct) return null;
    const lp = DemoProductSync.getAll().find((p) => p.id === serverProduct.id || p.slug === serverProduct.slug);
    if (lp && String(lp.updatedAt || '') >= String(serverProduct.updatedAt || '')) {
      return lp.productStatus === 'ACTIVE' ? lp : null;
    }
    return serverProduct;
  },
  mergeList(serverProducts = [], opts = {}) {
    const map = new Map();
    for (const p of serverProducts) {
      map.set(p.id, p);
    }
    for (const lp of DemoProductSync.getAll()) {
      if (map.has(lp.id)) {
        const existing = map.get(lp.id);
        if (String(lp.updatedAt || '') >= String(existing.updatedAt || '')) {
          map.set(lp.id, lp);
        }
      } else if (lp.productStatus === 'ACTIVE') {
        map.set(lp.id, lp);
      }
    }
    let items = [...map.values()].filter((p) => p.productStatus === 'ACTIVE');
    if (opts.category) {
      items = items.filter((p) => p.categorySlug === opts.category);
    }
    if (opts.customizable) {
      items = items.filter((p) => Boolean(p.isCustomizable));
    }
    if (opts.bestSeller) {
      items = items.filter((p) => Boolean(p.isBestSeller));
    }
    if (opts.newArrival) {
      items = items.filter((p) => Boolean(p.isNewArrival));
    }
    if (opts.q) {
      const q = String(opts.q).trim().toLowerCase();
      items = items.filter(
        (p) =>
          String(p.title || '').toLowerCase().includes(q) ||
          String(p.subtitle || '').toLowerCase().includes(q) ||
          String(p.material || '').toLowerCase().includes(q)
      );
    }
    const sort = opts.sort || 'featured';
    const stamp = (p) => String(p.updatedAt || p.createdAt || '');
    if (sort === 'price-asc') {
      items.sort((a, b) => Number(a.priceBdt) - Number(b.priceBdt));
    } else if (sort === 'price-desc') {
      items.sort((a, b) => Number(b.priceBdt) - Number(a.priceBdt));
    } else if (sort === 'newest') {
      items.sort((a, b) => stamp(b).localeCompare(stamp(a)));
    } else if (sort === 'best-selling') {
      items.sort((a, b) => Number(b.isBestSeller) - Number(a.isBestSeller) || stamp(b).localeCompare(stamp(a)));
    } else {
      items.sort((a, b) => stamp(b).localeCompare(stamp(a)) || Number(b.isBestSeller) - Number(a.isBestSeller));
    }
    return items;
  }
};

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatBdt(amount) {
  const num = Number(amount || 0);
  return `৳${num.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
}

export async function api(path, options = {}) {
  const res = await fetch(path, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export function showToast(message, type = 'ok') {
  let stack = document.getElementById('inaraToastStack');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'inaraToastStack';
    stack.className = 'toast-stack';
    document.body.appendChild(stack);
  }
  const el = document.createElement('div');
  el.className = `toast ${type === 'error' ? 'error' : ''}`;
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

export const Store = {
  getCart() {
    try {
      return JSON.parse(localStorage.getItem(CART_KEY) || '[]');
    } catch {
      return [];
    }
  },
  saveCart(items) {
    localStorage.setItem(CART_KEY, JSON.stringify(items));
    updateBadges();
  },
  addToCart(item) {
    const cart = Store.getCart();
    const custKey = item.customization ? JSON.stringify(item.customization) : '';
    const key = `${item.productId}::${item.usSize}::${item.variantName || ''}::${custKey}`;
    const existing = cart.find((c) => c.key === key);
    if (existing) {
      existing.quantity = Math.min(20, existing.quantity + (item.quantity || 1));
    } else {
      cart.push({ ...item, key, quantity: item.quantity || 1 });
    }
    Store.saveCart(cart);
    showToast(`Added ${item.title} (US ${item.usSize}) to cart.`);
    trackEvent('AddToCart', {
      content_ids: [item.productId],
      content_name: item.title,
      value: item.unitPriceBdt * (item.quantity || 1),
      currency: 'BDT'
    });
  },
  updateQty(key, delta) {
    const cart = Store.getCart();
    const target = cart.find((c) => c.key === key);
    if (!target) return;
    target.quantity = Math.max(1, Math.min(20, target.quantity + delta));
    Store.saveCart(cart);
  },
  removeFromCart(key) {
    Store.saveCart(Store.getCart().filter((c) => c.key !== key));
  },
  clearCart() {
    Store.saveCart([]);
  },
  getWishlist() {
    try {
      return JSON.parse(localStorage.getItem(WISHLIST_KEY) || '[]');
    } catch {
      return [];
    }
  },
  isWishlisted(productId) {
    return Store.getWishlist().some((w) => w.id === productId);
  },
  toggleWishlist(product) {
    const list = Store.getWishlist();
    const idx = list.findIndex((w) => w.id === product.id);
    let added = false;
    if (idx >= 0) {
      list.splice(idx, 1);
      showToast(`Removed ${product.title} from wishlist.`);
    } else {
      list.push({
        id: product.id,
        slug: product.slug,
        title: product.title,
        priceBdt: product.priceBdt,
        previousPriceBdt: product.previousPriceBdt,
        imageUrl: product.images?.[0]?.url || '/images/catalog/minimalist-rings.svg',
        categoryName: product.categoryName
      });
      added = true;
      showToast(`Saved ${product.title} to wishlist.`);
      trackEvent('AddToWishlist', { content_ids: [product.id], content_name: product.title, value: product.priceBdt, currency: 'BDT' });
    }
    localStorage.setItem(WISHLIST_KEY, JSON.stringify(list));
    updateBadges();
    return added;
  }
};

export function updateBadges() {
  const cartQty = Store.getCart().reduce((s, c) => s + Number(c.quantity || 1), 0);
  const wishQty = Store.getWishlist().length;
  document.querySelectorAll('[data-cart-badge]').forEach((el) => {
    el.textContent = String(cartQty);
    el.style.display = cartQty > 0 ? 'inline-flex' : 'none';
  });
  document.querySelectorAll('[data-wish-badge]').forEach((el) => {
    el.textContent = String(wishQty);
    el.style.display = wishQty > 0 ? 'inline-flex' : 'none';
  });
}

let cachedBootstrap = null;
let bootstrapPromise = null;
export async function getBootstrap() {
  if (cachedBootstrap) return cachedBootstrap;
  if (!bootstrapPromise) {
    bootstrapPromise = api('/api/store/bootstrap')
      .catch(() => ({
        settings: {},
        categories: [],
        marketing: null
      }))
      .then((res) => {
        cachedBootstrap = res;
        return res;
      });
  }
  return bootstrapPromise;
}

export async function trackEvent(eventName, customData = {}, opts = {}) {
  try {
    const eventId = opts.eventId || `evt_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
    await fetch('/api/tracking/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventName, eventId, orderNumber: opts.orderNumber || null, customData })
    });
  } catch {}
}

export function renderProductCardHtml(p) {
  const firstImg = p.images?.[0];
  const img = firstImg?.thumbUrl || firstImg?.url || '/images/catalog/minimalist-rings.svg';
  const wished = Store.isWishlisted(p.id);
  return `
    <article class="product-card" data-product-id="${escapeHtml(p.id)}">
      <div class="product-media">
        <a href="/product.html?slug=${encodeURIComponent(p.slug)}">
          <img src="${escapeHtml(img)}" alt="${escapeHtml(p.title)}" width="280" height="280" loading="lazy" decoding="async" />
        </a>
        <div class="product-badges">
          ${p.isCustomizable ? '<span class="pill pill-dark">Custom</span>' : ''}
          ${p.discountPercent ? `<span class="pill pill-red">-${p.discountPercent}%</span>` : ''}
          ${p.isBestSeller ? '<span class="pill">Best Seller</span>' : ''}
        </div>
        <button type="button" class="product-wish-btn ${wished ? 'active' : ''}" data-wish-toggle="${escapeHtml(p.id)}" aria-label="Save to wishlist">
          ${icon(wished ? 'heart-filled' : 'heart', 16)}
        </button>
      </div>
      <div class="product-body">
        <span class="product-cat">${escapeHtml(p.categoryName || 'Rings')}</span>
        <h3 class="product-title">
          <a href="/product.html?slug=${encodeURIComponent(p.slug)}">${escapeHtml(p.title)}</a>
        </h3>
        <div class="product-price-row">
          <span class="price-now">${formatBdt(p.priceBdt)}</span>
          ${p.previousPriceBdt ? `<span class="price-old">${formatBdt(p.previousPriceBdt)}</span>` : ''}
        </div>
        <div class="product-card-actions">
          <a href="/product.html?slug=${encodeURIComponent(p.slug)}" class="btn btn-outline btn-sm">View Ring</a>
          <button type="button" class="btn btn-dark btn-sm" data-quick-view="${escapeHtml(p.slug)}">Quick View</button>
        </div>
      </div>
    </article>
  `;
}

export function bindProductCardEvents(container, productsList) {
  if (!container) return;
  const map = new Map(productsList.map((p) => [p.id, p]));
  const slugMap = new Map(productsList.map((p) => [p.slug, p]));

  container.addEventListener('click', (e) => {
    const wishBtn = e.target.closest('[data-wish-toggle]');
    if (wishBtn) {
      const prod = map.get(wishBtn.dataset.wishToggle);
      if (prod) {
        const added = Store.toggleWishlist(prod);
        wishBtn.classList.toggle('active', added);
        wishBtn.innerHTML = icon(added ? 'heart-filled' : 'heart', 16);
      }
      return;
    }
    const qvBtn = e.target.closest('[data-quick-view]');
    if (qvBtn) {
      const prod = slugMap.get(qvBtn.dataset.quickView);
      if (prod) openQuickView(prod);
    }
  });
}

export function openQuickView(p) {
  const existing = document.getElementById('inaraQuickViewModal');
  if (existing) existing.remove();
  const img = p.images?.[0]?.url || '/images/catalog/minimalist-rings.svg';
  const defaultSize = p.sizes?.[0]?.usSize || '7';
  const defaultDiam = p.sizes?.[0]?.diameterMm ?? null;
  const modal = document.createElement('div');
  modal.id = 'inaraQuickViewModal';
  modal.className = 'modal-backdrop';
  modal.innerHTML = `
    <div class="modal-card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
        <span class="section-kicker" style="margin:0;">${escapeHtml(p.categoryName || 'INARA')}</span>
        <button type="button" class="btn btn-outline btn-sm" id="qvCloseBtn">Close</button>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:22px;align-items:start;">
        <div style="border-radius:14px;overflow:hidden;border:1px solid #eee;background:#f8f5f5;">
          <img src="${escapeHtml(img)}" alt="${escapeHtml(p.title)}" style="width:100%;aspect-ratio:1/1;object-fit:cover;" />
        </div>
        <div>
          <h2 class="font-serif" style="margin:0 0 8px;font-size:24px;">${escapeHtml(p.title)}</h2>
          <div style="display:flex;align-items:baseline;gap:10px;margin-bottom:12px;">
            <strong style="font-size:20px;color:#F00020;">${formatBdt(p.priceBdt)}</strong>
            ${p.previousPriceBdt ? `<span style="text-decoration:line-through;color:#777;font-size:13px;">${formatBdt(p.previousPriceBdt)}</span>` : ''}
          </div>
          <p style="font-size:13.5px;color:#555;line-height:1.6;margin:0 0 14px;">${escapeHtml(p.description)}</p>
          <p style="font-size:12.5px;color:#777;margin:0 0 14px;"><strong>Material:</strong> ${escapeHtml(p.material)}</p>
          ${p.sizes?.length ? `
            <label class="field-label">Select US Size</label>
            <select id="qvSizeSelect" class="select-input" style="margin-bottom:14px;">
              ${p.sizes.map((s) => `<option value="${escapeHtml(s.usSize)}" data-diam="${s.diameterMm ?? ''}" ${s.stockQty <= 0 && !p.allowBackorder ? 'disabled' : ''}>US ${escapeHtml(s.usSize)}${s.diameterMm ? ` (${s.diameterMm} mm)` : ''} — ${s.stockQty} in stock</option>`).join('')}
            </select>
          ` : ''}
          <div style="display:grid;gap:8px;">
            ${p.isCustomizable
              ? `<a href="/product.html?slug=${encodeURIComponent(p.slug)}" class="btn btn-primary btn-full">Customize &amp; Order</a>`
              : `<button type="button" id="qvAddCartBtn" class="btn btn-primary btn-full">Add to Cart</button>`}
            <a href="/product.html?slug=${encodeURIComponent(p.slug)}" class="btn btn-outline btn-full">Full Product Details</a>
            <a href="/ring-sizer/index.html?returnTo=${encodeURIComponent('/product.html?slug=' + p.slug)}" class="btn btn-dark btn-full">Find My Ring Size</a>
          </div>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal || e.target.id === 'qvCloseBtn') modal.remove();
  });
  const addBtn = modal.querySelector('#qvAddCartBtn');
  if (addBtn) {
    addBtn.addEventListener('click', () => {
      const sel = modal.querySelector('#qvSizeSelect');
      const usSize = sel ? sel.value : defaultSize;
      const diamStr = sel ? sel.selectedOptions[0]?.dataset?.diam : defaultDiam;
      Store.addToCart({
        productId: p.id,
        slug: p.slug,
        title: p.title,
        imageUrl: img,
        unitPriceBdt: p.priceBdt,
        usSize,
        diameterMm: diamStr ? Number(diamStr) : null,
        variantName: p.variants?.[0]?.name || null,
        quantity: 1,
        isCustomizable: p.isCustomizable
      });
      modal.remove();
    });
  }
}

export async function renderShell(activeNav = '') {
  const boot = await getBootstrap();
  const contact = boot.settings?.brand_contact || {
    whatsapp: '01881990054',
    phone: '01881-990054',
    address: 'House: 8/J, Block D, Road 1, Bashundhara, Dhaka, Bangladesh, 1229'
  };
  const social = boot.settings?.social_links || {
    handle: '@inara.rings',
    facebook: 'https://www.facebook.com/inara.rings',
    instagram: 'https://www.instagram.com/inara.rings',
    tiktok: 'https://www.tiktok.com/@inara.rings'
  };

  const navItems = [
    { id: 'home', href: '/', label: 'Home' },
    { id: 'shop', href: '/shop.html', label: 'Shop' },
    { id: 'custom', href: '/shop.html?customizable=true', label: 'Custom Rings' },
    { id: 'ring-guide', href: '/ring-size-guide.html', label: 'Ring Size Guide' },
    { id: 'track', href: '/track-order.html', label: 'Track Order' },
    { id: 'admin', href: '/admin.html', label: 'Admin' }
  ];

  const headerTarget = document.getElementById('siteHeaderRoot');
  if (headerTarget) {
    headerTarget.innerHTML = `
      <div class="announcement-bar">
        <strong>INARA Bangladesh</strong> · Nationwide Delivery · Use coupon <strong>INARA10</strong> for 10% off · Easy Ring Size Guide
      </div>
      <header class="site-header">
        <div class="container header-inner">
          <div style="display:flex;align-items:center;gap:10px;">
            <button type="button" class="icon-btn mobile-menu-btn" id="openMobileMenu" aria-label="Menu">${icon('menu', 18)}</button>
            <a href="/" class="brand-logo">
              <img src="/assets/inara-logo-transparent.png" alt="INARA" />
            </a>
          </div>
          <nav class="nav-links" aria-label="Main navigation">
            ${navItems.map((n) => `<a href="${n.href}" class="${activeNav === n.id ? 'active' : ''}">${n.label}</a>`).join('')}
          </nav>
          <div class="header-actions">
            <a href="/" class="home-pill-btn ${activeNav === 'home' ? 'active' : ''}" title="Home" aria-label="Home">${icon('home', 16)}<span>Home</span></a>
            <button type="button" class="icon-btn" id="openSearchModalBtn" title="Search rings" aria-label="Search">${icon('search', 17)}</button>
            <a href="/wishlist.html" class="icon-btn" title="Wishlist" aria-label="Wishlist">
              ${icon('heart', 17)}
              <span class="badge-count" data-wish-badge style="display:none;">0</span>
            </a>
            <a href="/account.html" class="icon-btn" title="My Account" aria-label="Account">${icon('user', 17)}</a>
            <a href="/cart.html" class="icon-btn" title="Cart" aria-label="Cart">
              ${icon('shopping-bag', 17)}
              <span class="badge-count" data-cart-badge style="display:none;">0</span>
            </a>
          </div>
        </div>
      </header>
      <div class="mobile-drawer" id="mobileDrawer">
        <div class="mobile-drawer-panel">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <img src="/assets/inara-logo-transparent.png" alt="INARA" style="height:26px;" />
            <button type="button" class="btn btn-outline btn-sm" id="closeMobileMenu">Close</button>
          </div>
          ${navItems.map((n) => `<a href="${n.href}" style="padding:10px 4px;border-bottom:1px solid #eee;font-weight:600;">${n.label}</a>`).join('')}
          <a href="/account.html" style="padding:10px 4px;border-bottom:1px solid #eee;font-weight:600;">Customer Account</a>
        </div>
      </div>
    `;

    const drawer = document.getElementById('mobileDrawer');
    document.getElementById('openMobileMenu')?.addEventListener('click', () => drawer?.classList.add('open'));
    document.getElementById('closeMobileMenu')?.addEventListener('click', () => drawer?.classList.remove('open'));
    drawer?.addEventListener('click', (e) => {
      if (e.target === drawer) drawer.classList.remove('open');
    });
    document.getElementById('openSearchModalBtn')?.addEventListener('click', openSearchModal);
  }

  const footerTarget = document.getElementById('siteFooterRoot');
  if (footerTarget) {
    const waDigits = String(contact.whatsapp || '01881990054').replace(/\D+/g, '');
    const waIntl = waDigits.startsWith('88') ? waDigits : `88${waDigits}`;
    footerTarget.innerHTML = `
      <footer class="site-footer">
        <div class="container">
          <div class="footer-grid">
            <div>
              <img src="/assets/inara-logo-transparent.png" alt="INARA" style="height:30px;margin-bottom:12px;" />
              <p style="margin:0 0 10px;font-size:13.5px;color:#b5b5b5;line-height:1.6;">
                Where Every Ring Tells a Story. Personalized engravings, fingerprint keepsake rings, and our easy online Ring Size Guide.
              </p>
              <p style="margin:0;font-size:12.5px;color:#888;">${escapeHtml(contact.address)}</p>
            </div>
            <div class="footer-col">
              <h4>Collections</h4>
              <a href="/shop.html">All Rings</a>
              <a href="/shop.html?category=couple-rings">Couple Rings</a>
              <a href="/shop.html?category=name-engraved-rings">Name Engraved</a>
              <a href="/shop.html?category=fingerprint-rings">Fingerprint Rings</a>
              <a href="/shop.html?customizable=true">Bespoke Customizer</a>
            </div>
            <div class="footer-col">
              <h4>Sizing &amp; Support</h4>
              <a href="/ring-size-guide.html">Ring Size Guide</a>
              <a href="/ring-sizer/index.html">Measure Ring on Screen</a>
              <a href="/track-order.html">Track Your Order</a>
              <a href="/account.html">Customer Portal</a>
              <a href="/admin.html">Admin Dashboard</a>
            </div>
            <div class="footer-col">
              <h4>Connect (${escapeHtml(social.handle)})</h4>
              <a href="${escapeHtml(social.facebook)}" target="_blank" rel="noopener">Facebook · ${escapeHtml(social.handle)}</a>
              <a href="${escapeHtml(social.instagram)}" target="_blank" rel="noopener">Instagram · ${escapeHtml(social.handle)}</a>
              <a href="${escapeHtml(social.tiktok)}" target="_blank" rel="noopener">TikTok · ${escapeHtml(social.handle)}</a>
              <a href="https://wa.me/${waIntl}" target="_blank" rel="noopener">WhatsApp: ${escapeHtml(contact.phone)}</a>
            </div>
          </div>
          <div class="footer-bottom">
            <span>&copy; ${new Date().getFullYear()} INARA Bangladesh. All rights reserved.</span>
            <span>Custom Engraved &amp; Fingerprint Rings &middot; Easy Ring Size Guide</span>
          </div>
        </div>
      </footer>
      <a class="whatsapp-float" href="https://wa.me/${waIntl}" target="_blank" rel="noopener">${icon('message-circle', 16)}<span>WhatsApp ${escapeHtml(contact.phone)}</span></a>
      <nav class="mobile-bottom-nav" aria-label="Mobile quick links">
        <a href="/" class="${activeNav === 'home' ? 'active' : ''}">${icon('home', 18)}<span>Home</span></a>
        <a href="/shop.html" class="${activeNav === 'shop' ? 'active' : ''}">${icon('gem', 18)}<span>Shop</span></a>
        <a href="/ring-size-guide.html" class="${activeNav === 'ring-guide' ? 'active' : ''}">${icon('ruler', 18)}<span>Size Guide</span></a>
        <a href="/cart.html" class="${activeNav === 'cart' ? 'active' : ''}">${icon('shopping-bag', 18)}<span>Cart</span></a>
        <a href="/account.html" class="${activeNav === 'account' ? 'active' : ''}">${icon('user', 18)}<span>Account</span></a>
      </nav>
    `;
  }

  updateBadges();
  trackEvent('PageView', { path: window.location.pathname });
}

function openSearchModal() {
  const ex = document.getElementById('inaraSearchModal');
  if (ex) ex.remove();
  const modal = document.createElement('div');
  modal.id = 'inaraSearchModal';
  modal.className = 'modal-backdrop';
  modal.innerHTML = `
    <div class="modal-card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <h3 class="font-serif" style="margin:0;font-size:22px;">Search INARA Rings</h3>
        <button type="button" class="btn btn-outline btn-sm" id="searchCloseBtn">Close</button>
      </div>
      <input type="search" id="searchModalInput" class="text-input" placeholder="Search by ring name, fingerprint, couple, silver..." autofocus />
      <div id="searchModalResults" style="margin-top:16px;display:grid;gap:10px;"></div>
    </div>
  `;
  document.body.appendChild(modal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal || e.target.id === 'searchCloseBtn') modal.remove();
  });

  const input = modal.querySelector('#searchModalInput');
  const resultsEl = modal.querySelector('#searchModalResults');
  let timer = null;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    const q = input.value.trim();
    if (!q) { resultsEl.innerHTML = ''; return; }
    timer = setTimeout(async () => {
      const { products: rawProducts } = await api(`/api/products?q=${encodeURIComponent(q)}`).catch(() => ({ products: [] }));
      const products = DemoProductSync.mergeList(rawProducts, { q });
      trackEvent('Search', { search_string: q });
      if (!products.length) {
        resultsEl.innerHTML = '<p style="color:#777;font-size:13.5px;">No matching rings found.</p>';
        return;
      }
      resultsEl.innerHTML = products.slice(0, 6).map((p) => `
        <a href="/product.html?slug=${encodeURIComponent(p.slug)}" style="display:flex;align-items:center;gap:12px;padding:10px;border:1px solid #eee;border-radius:10px;">
          <img src="${escapeHtml(p.images?.[0]?.thumbUrl || p.images?.[0]?.url || '/images/catalog/minimalist-rings.svg')}" alt="${escapeHtml(p.title)}" width="52" height="52" loading="lazy" decoding="async" style="width:52px;height:52px;border-radius:8px;object-fit:cover;" />
          <div style="flex:1;">
            <strong style="display:block;font-size:14px;">${escapeHtml(p.title)}</strong>
            <span style="font-size:12px;color:#777;">${escapeHtml(p.categoryName)}</span>
          </div>
          <strong style="color:#F00020;">${formatBdt(p.priceBdt)}</strong>
        </a>
      `).join('');
    }, 200);
  });
}

