import {
  api,
  bindProductCardEvents,
  DemoBannerSync,
  DemoProductSync,
  escapeHtml,
  getBootstrap,
  renderProductCardHtml,
  renderShell,
  showToast
} from './common.js';
import { icon } from './icons.js';
import { calculateRingSize } from '../ring-sizer/ring-engine.js';

const DEFAULT_BANNER = {
  imageUrl: '/assets/inara-cover-banner.jpg',
  badgeText: 'Featured Collection',
  headline: 'Every Ring Has a Story.',
  subtitle: 'Make your moments unforgettable with personalized name engravings, real fingerprint keepsake bands, and easy online ring sizing.',
  captionText: 'Custom Engravings · Fingerprint Keepsakes · Promise Rings'
};

function applyHeroBanner(boot) {
  const serverBanner = boot.settings?.home_banner;
  const localBanner = DemoBannerSync.get();
  let active = DEFAULT_BANNER;

  if (serverBanner && localBanner) {
    const sTime = String(serverBanner.updatedAt || '');
    const lTime = String(localBanner.updatedAt || '');
    active = { ...DEFAULT_BANNER, ...(lTime > sTime ? localBanner : serverBanner) };
  } else if (serverBanner) {
    active = { ...DEFAULT_BANNER, ...serverBanner };
  } else if (localBanner) {
    active = { ...DEFAULT_BANNER, ...localBanner };
  }

  const imgEl = document.getElementById('heroBannerImg');
  if (imgEl) {
    const targetSrc = active.imageUrl || DEFAULT_BANNER.imageUrl;
    imgEl.onerror = () => {
      if (active.dataUrl && imgEl.src !== active.dataUrl) {
        imgEl.src = active.dataUrl;
      } else if (!imgEl.src.endsWith(DEFAULT_BANNER.imageUrl)) {
        imgEl.src = DEFAULT_BANNER.imageUrl;
      }
    };
    imgEl.src = targetSrc;
  }

  const badgeEl = document.getElementById('heroBannerBadge');
  if (badgeEl) badgeEl.textContent = active.badgeText || DEFAULT_BANNER.badgeText;

  const capEl = document.getElementById('heroBannerCaption');
  if (capEl) capEl.textContent = active.captionText || DEFAULT_BANNER.captionText;

  const headEl = document.getElementById('heroBannerHeadline');
  if (headEl) headEl.textContent = active.headline || DEFAULT_BANNER.headline;

  const subEl = document.getElementById('heroBannerSubtitle');
  if (subEl) subEl.textContent = active.subtitle || DEFAULT_BANNER.subtitle;

  const handleEl = document.getElementById('heroSocialHandle');
  if (handleEl) handleEl.textContent = boot.settings?.social_links?.handle || '@inara.rings';
}

async function initHome() {
  await renderShell('home');
  const boot = await getBootstrap();
  applyHeroBanner(boot);

  const trustIcons = ['sparkles', 'ruler', 'truck', 'shield'];
  const trust = boot.settings?.trust_indicators || [];
  const trustGrid = document.getElementById('trustGrid');
  if (trustGrid) {
    trustGrid.innerHTML = trust
      .map(
        (t, idx) => `
      <div class="trust-item">
        <span class="trust-icon">${icon(trustIcons[idx % trustIcons.length], 18)}</span>
        <div>
          <strong>${escapeHtml(t.title)}</strong>
          <span>${escapeHtml(t.subtitle)}</span>
        </div>
      </div>`
      )
      .join('');
  }

  const [{ products: allRaw }, { reviews }] = await Promise.all([
    api('/api/products?sort=newest'),
    api('/api/reviews/approved')
  ]);

  const allProducts = DemoProductSync.mergeList(allRaw, { sort: 'newest' });
  const isUploadedImg = (u) => {
    const s = String(u || '').trim();
    return s.startsWith('/api/media/') || s.startsWith('/uploads/') || s.startsWith('data:image/') || /^https?:\/\//i.test(s);
  };

  const catGrid = document.getElementById('categoriesGrid');
  if (catGrid) {
    catGrid.innerHTML = (boot.categories || [])
      .map((c) => {
        const pool = [];
        for (const p of allProducts) {
          if (p.categoryId !== c.id && p.categorySlug !== c.slug) continue;
          const imgObj = p.images?.[0];
          const rawUrl = imgObj?.url || '';
          if (isUploadedImg(rawUrl) || isUploadedImg(imgObj?.previewUrl) || isUploadedImg(imgObj?.thumbUrl)) {
            pool.push(imgObj?.previewUrl || imgObj?.thumbUrl || rawUrl);
          }
        }
        const chosenImg = pool.length
          ? pool[Math.floor(Math.random() * pool.length)]
          : (c.imageUrl || '/images/catalog/minimalist-rings.svg');
        const fallbackImg = c.defaultImageUrl || '/images/catalog/minimalist-rings.svg';
        return `
      <a href="/shop.html?category=${encodeURIComponent(c.slug)}" class="category-card">
        <div class="category-thumb">
          <img src="${escapeHtml(chosenImg)}" alt="${escapeHtml(c.name)}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='${escapeHtml(fallbackImg)}';" />
        </div>
        <div class="category-body">
          <strong>${escapeHtml(c.name)}</strong>
          <span style="color:#F00020;display:inline-flex;">${icon('arrow-right', 16)}</span>
        </div>
      </a>`;
      })
      .join('');
  }

  const best = allProducts.filter((p) => Boolean(p.isBestSeller));
  const newest = allProducts.filter((p) => Boolean(p.isNewArrival));

  const bestGrid = document.getElementById('bestSellersGrid');
  if (bestGrid) {
    const list = best.slice(0, 4);
    bestGrid.innerHTML = list.map(renderProductCardHtml).join('');
    bindProductCardEvents(bestGrid, list);
  }

  const newGrid = document.getElementById('newArrivalsGrid');
  if (newGrid) {
    const list = newest.slice(0, 4);
    newGrid.innerHTML = list.map(renderProductCardHtml).join('');
    bindProductCardEvents(newGrid, list);
  }

  const revWrap = document.getElementById('homeReviewsWrap');
  if (revWrap) {
    if (reviews && reviews.length > 0) {
      revWrap.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;">
          ${reviews
            .map(
              (r) => `
            <div style="background:#fff;border:1px solid #eee;border-radius:14px;padding:20px;">
              <div class="star-row" style="margin-bottom:8px;">${icon('star-filled', 14).repeat(Math.max(1, Math.min(5, r.rating)))}</div>
              <p style="margin:0 0 12px;font-size:14px;line-height:1.6;">${escapeHtml(r.review_text)}</p>
              <div style="font-size:12px;color:#777;">
                <strong>${escapeHtml(r.author_name)}</strong>
                ${r.verified_purchase ? ' &middot; Verified Purchase' : ''}
                ${r.product_name ? ` &middot; ${escapeHtml(r.product_name)}` : ''}
              </div>
            </div>`
            )
            .join('')}
        </div>`;
    } else {
      revWrap.innerHTML = `
        <div style="background:#ffffff;border:1px solid #eeeeee;border-radius:14px;padding:28px;text-align:center;">
          <p style="margin:0 0 6px;font-weight:600;">Customer reviews appear here once verified orders are rated and approved.</p>
          <p style="margin:0;font-size:13px;color:#777;">INARA publishes genuine feedback from verified customers only.</p>
        </div>`;
    }
  }

  // Inline Ring Engine Quick Check using verbatim ring-engine.js
  const typeEl = document.getElementById('homeEngType');
  const unitEl = document.getElementById('homeEngUnit');
  const inputEl = document.getElementById('homeEngInput');
  const outEl = document.getElementById('homeEngOut');
  function updateQuickEngine() {
    if (!outEl) return;
    const res = calculateRingSize(inputEl.value, typeEl.value, unitEl.value);
    if (!res.ok) {
      outEl.innerHTML = `<span style="color:#fca5a5;font-size:13px;">${escapeHtml(res.message)}</span>`;
      return;
    }
    outEl.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px;">
        <div>
          <span style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#aaa;">Your Ring Size</span>
          <div style="font-size:26px;font-weight:700;color:#F00020;">US ${res.size}</div>
        </div>
        <div style="text-align:right;font-size:12.5px;color:#d4d4d4;">
          <div>Diameter: <strong>${res.diameter.toFixed(2)} mm</strong></div>
          <div>Circumference: <strong>${res.circumference.toFixed(2)} mm</strong></div>
        </div>
      </div>`;
  }
  [typeEl, unitEl, inputEl].forEach((el) => el?.addEventListener('input', updateQuickEngine));
  updateQuickEngine();

  document.getElementById('newsletterForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const emailInput = document.getElementById('newsletterEmail');
    try {
      await api('/api/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email: emailInput.value })
      });
      showToast('Subscribed to INARA Letters!');
      emailInput.value = '';
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

initHome();

