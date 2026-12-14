import {
  api,
  DemoProductSync,
  escapeHtml,
  formatBdt,
  renderShell,
  showToast,
  Store,
  trackEvent
} from './common.js';
import { icon } from './icons.js';

async function initProduct() {
  await renderShell('shop');
  const root = document.getElementById('productDetailRoot');
  const params = new URLSearchParams(window.location.search);
  const slug = params.get('slug');
  const measuredSizeParam = params.get('measuredSize');
  const measuredDiamParam = params.get('measuredDiameter');

  if (!slug) {
    root.innerHTML = '<p>No ring selected. <a href="/shop.html" style="color:#F00020;font-weight:600;">Browse INARA Rings</a></p>';
    return;
  }

  let data;
  try {
    data = await api(`/api/products/${encodeURIComponent(slug)}`);
    const merged = DemoProductSync.mergeSingle(data.product);
    if (!merged) {
      root.innerHTML = '<p>Product not found. <a href="/shop.html" style="color:#F00020;font-weight:600;">Back to Shop</a></p>';
      return;
    }
    data.product = merged;
  } catch (err) {
    const localProd = DemoProductSync.findBySlug(slug);
    if (localProd) {
      data = { product: localProd, reviews: [] };
    } else {
      root.innerHTML = `<p>${escapeHtml(err.message)}. <a href="/shop.html" style="color:#F00020;font-weight:600;">Back to Shop</a></p>`;
      return;
    }
  }

  const p = data.product;
  const reviews = data.reviews || [];
  document.title = `${p.title} — INARA`;
  trackEvent('ViewContent', {
    content_ids: [p.id],
    content_name: p.title,
    value: p.priceBdt,
    currency: 'BDT'
  });

  const draftKey = `inara-pdp-draft-${p.slug}`;
  let draft = {};
  try {
    draft = JSON.parse(sessionStorage.getItem(draftKey) || '{}');
  } catch {}

  let selectedSize = measuredSizeParam || draft.selectedSize || p.sizes?.[0]?.usSize || '7';
  if (p.sizes?.length && !p.sizes.some((s) => s.usSize === selectedSize)) {
    selectedSize = p.sizes[0].usSize;
  }
  let selectedVariant = draft.selectedVariant || p.variants?.[0]?.name || '';
  let fingerprintUrl = draft.fingerprintUrl || '';
  let fingerprintFileName = draft.fingerprintFileName || '';
  let referenceUrl = draft.referenceUrl || '';
  let referenceFileName = draft.referenceFileName || '';

  const img = p.images?.[0]?.url || '/images/catalog/minimalist-rings.svg';

  root.innerHTML = `
    <a href="/" class="page-home-bar">&larr; Back to Home</a>
    <div style="margin-bottom:18px;font-size:13px;color:#777;">
      <a href="/">Home</a> &rsaquo; <a href="/shop.html">Shop</a> &rsaquo; <a href="/shop.html?category=${encodeURIComponent(p.categorySlug)}">${escapeHtml(p.categoryName)}</a> &rsaquo; <strong style="color:#111;">${escapeHtml(p.title)}</strong>
    </div>

    ${measuredSizeParam ? `
      <div style="margin-bottom:20px;padding:12px 16px;border-radius:12px;background:#ecfdf3;border:1px solid #bbf7d0;color:#027a48;font-size:13.5px;font-weight:600;">
        Ring Sizer Applied: US ${escapeHtml(measuredSizeParam)}${measuredDiamParam ? ` (${escapeHtml(measuredDiamParam)} mm inner diameter)` : ''}
      </div>
    ` : ''}

    <div class="pdp-grid">
      <div class="pdp-gallery">
        <img src="${escapeHtml(img)}" alt="${escapeHtml(p.title)}" fetchpriority="high" decoding="async" />
      </div>

      <div>
        <p class="section-kicker">${escapeHtml(p.categoryName)}</p>
        <h1 class="section-title" style="margin-bottom:8px;">${escapeHtml(p.title)}</h1>
        ${p.subtitle ? `<p style="margin:0 0 14px;color:#555;font-size:15px;">${escapeHtml(p.subtitle)}</p>` : ''}

        <div style="display:flex;align-items:baseline;gap:12px;margin-bottom:16px;">
          <strong id="pdpLivePrice" style="font-size:26px;color:#F00020;">${formatBdt(p.priceBdt)}</strong>
          ${p.previousPriceBdt ? `<span style="text-decoration:line-through;color:#888;font-size:15px;">${formatBdt(p.previousPriceBdt)}</span>` : ''}
          ${p.discountPercent ? `<span class="pill pill-red">Save ${p.discountPercent}%</span>` : ''}
        </div>

        <p style="font-size:14.5px;line-height:1.65;color:#333;margin:0 0 18px;">${escapeHtml(p.description)}</p>
        <div style="padding:12px 14px;border-radius:10px;background:#f8f5f5;border:1px solid #eee;font-size:13px;margin-bottom:18px;display:grid;gap:4px;">
          <span><strong>Material:</strong> ${escapeHtml(p.material)}</span>
          <span><strong>Delivery:</strong> ${escapeHtml(p.deliveryInfo)}</span>
        </div>

        ${p.variants?.length ? `
          <div style="margin-bottom:18px;">
            <label class="field-label">Select Finish / Edition</label>
            <div class="chip-row" id="pdpVariantRow">
              ${p.variants.map((v) => `
                <button type="button" class="chip-btn ${selectedVariant === v.name ? 'active' : ''}" data-variant="${escapeHtml(v.name)}">
                  ${escapeHtml(v.name)}${v.priceDeltaBdt ? ` (+${formatBdt(v.priceDeltaBdt)})` : ''}
                </button>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <div style="margin-bottom:18px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:10px;flex-wrap:wrap;">
            <label class="field-label" style="margin:0;">Select US Ring Size</label>
            <button type="button" id="pdpLaunchSizerBtn" class="btn btn-outline btn-sm" style="border-color:#F00020;color:#F00020;">
              ${icon('ruler', 15)}<span>Not Sure of Your Size? Measure Now</span>
            </button>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;" id="pdpSizesRow">
            ${p.sizes.map((s) => `
              <button type="button" class="size-btn ${selectedSize === s.usSize ? 'active' : ''}" data-size="${escapeHtml(s.usSize)}" ${s.stockQty <= 0 && !p.allowBackorder ? 'disabled' : ''}>
                US ${escapeHtml(s.usSize)}
                <small>${s.diameterMm ? `${s.diameterMm} mm` : `${s.stockQty} left`}</small>
              </button>
            `).join('')}
          </div>
        </div>

        ${p.isCustomizable ? `
          <div style="padding:18px;border-radius:14px;background:#f8f5f5;border:1px solid #eee;margin-bottom:18px;display:grid;gap:12px;">
            <strong style="font-size:14.5px;">Personalization &amp; Engraving Studio</strong>
            ${p.allowEngravedName ? `
              <div>
                <label class="field-label" for="engravedName">Engraved Name / Word</label>
                <input id="engravedName" class="text-input" maxlength="32" value="${escapeHtml(draft.engravedName || '')}" placeholder="e.g. Anika &amp; Farhan" />
              </div>` : ''}
            ${p.allowSpecialDate ? `
              <div>
                <label class="field-label" for="specialDate">Special Date</label>
                <input id="specialDate" class="text-input" maxlength="24" value="${escapeHtml(draft.specialDate || '')}" placeholder="e.g. 14.02.2026" />
              </div>` : ''}
            ${p.allowShortMessage ? `
              <div>
                <label class="field-label" for="shortMessage">Short Inner Message</label>
                <input id="shortMessage" class="text-input" maxlength="48" value="${escapeHtml(draft.shortMessage || '')}" placeholder="e.g. Always Yours" />
              </div>` : ''}
            ${p.allowFingerprint ? `
              <div>
                <label class="field-label" for="fpFileInput">Upload Clear Fingerprint Photo (JPG/PNG/WebP, max 5 MB)</label>
                <input id="fpFileInput" type="file" accept=".jpg,.jpeg,.png,.webp" class="text-input" />
                <div id="fpPreview" style="margin-top:8px;"></div>
              </div>` : ''}
            ${p.allowReferenceImage ? `
              <div>
                <label class="field-label" for="refFileInput">Reference Design / Sketch Image (Optional)</label>
                <input id="refFileInput" type="file" accept=".jpg,.jpeg,.png,.webp" class="text-input" />
                <div id="refPreview" style="margin-top:8px;"></div>
              </div>` : ''}
            ${p.allowAdditionalNotes ? `
              <div>
                <label class="field-label" for="additionalNotes">Additional Notes</label>
                <textarea id="additionalNotes" rows="2" maxlength="240" class="textarea-input" placeholder="Font style preference, gift box note...">${escapeHtml(draft.additionalNotes || '')}</textarea>
              </div>` : ''}
          </div>
        ` : ''}

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px;">
          <button type="button" id="pdpAddCartBtn" class="btn btn-primary">${icon('shopping-bag', 16)}<span>ADD TO CART</span></button>
          <button type="button" id="pdpBuyNowBtn" class="btn btn-dark">BUY NOW</button>
        </div>
        <button type="button" id="pdpWishBtn" class="btn btn-outline btn-full">
          ${icon(Store.isWishlisted(p.id) ? 'heart-filled' : 'heart', 16)}
          <span>${Store.isWishlisted(p.id) ? 'Saved in Wishlist' : 'Save to Wishlist'}</span>
        </button>
      </div>
    </div>

    <section style="margin-top:48px;padding-top:32px;border-top:1px solid #eee;">
      <h2 class="font-serif" style="margin:0 0 16px;font-size:26px;">Customer Reviews</h2>
      ${reviews.length ? `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:14px;">
          ${reviews.map((r) => `
            <div style="padding:16px;border-radius:12px;border:1px solid #eee;background:#fff;">
              <div class="star-row" style="margin-bottom:6px;">${icon('star-filled', 14).repeat(r.rating)}</div>
              <p style="margin:0 0 8px;font-size:13.5px;">${escapeHtml(r.review_text)}</p>
              <small style="color:#777;"><strong>${escapeHtml(r.author_name)}</strong>${r.verified_purchase ? ' &middot; Verified Purchase' : ''}</small>
            </div>
          `).join('')}
        </div>
      ` : '<p style="color:#777;font-size:14px;">No approved reviews for this ring yet. Verified buyers can submit a review from the <a href="/account.html" style="color:#F00020;font-weight:600;">Customer Portal</a>.</p>'}
    </section>
  `;

  function updatePrice() {
    const v = p.variants?.find((x) => x.name === selectedVariant);
    const unitPrice = p.priceBdt + Number(v?.priceDeltaBdt || 0);
    document.getElementById('pdpLivePrice').textContent = formatBdt(unitPrice);
    return unitPrice;
  }
  updatePrice();

  document.getElementById('pdpVariantRow')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-variant]');
    if (!btn) return;
    selectedVariant = btn.dataset.variant;
    document.querySelectorAll('#pdpVariantRow .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
    updatePrice();
  });

  document.getElementById('pdpSizesRow')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-size]');
    if (!btn || btn.disabled) return;
    selectedSize = btn.dataset.size;
    document.querySelectorAll('#pdpSizesRow .size-btn').forEach((b) => b.classList.toggle('active', b === btn));
  });

  function renderUploadPreview(containerId, url, name) {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.innerHTML = url
      ? `<div style="display:flex;align-items:center;gap:10px;padding:8px;background:#fff;border:1px solid #ddd;border-radius:8px;">
           <img src="${escapeHtml(url)}" alt="${escapeHtml(name)}" style="width:46px;height:46px;object-fit:cover;border-radius:6px;" />
           <span style="font-size:12.5px;">Uploaded: <strong>${escapeHtml(name)}</strong></span>
         </div>`
      : '';
  }
  if (fingerprintUrl) renderUploadPreview('fpPreview', fingerprintUrl, fingerprintFileName);
  if (referenceUrl) renderUploadPreview('refPreview', referenceUrl, referenceFileName);

  async function handleImageUpload(file, kind) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast('Image must be under 5 MB.', 'error');
      return;
    }
    const dataBase64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    try {
      const up = await api('/api/uploads/customization', {
        method: 'POST',
        body: JSON.stringify({ filename: file.name, dataBase64 })
      });
      if (kind === 'fingerprint') {
        fingerprintUrl = up.url;
        fingerprintFileName = up.originalName;
        renderUploadPreview('fpPreview', fingerprintUrl, fingerprintFileName);
      } else {
        referenceUrl = up.url;
        referenceFileName = up.originalName;
        renderUploadPreview('refPreview', referenceUrl, referenceFileName);
      }
      showToast(`Uploaded ${up.originalName} safely.`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  document.getElementById('fpFileInput')?.addEventListener('change', (e) => handleImageUpload(e.target.files?.[0], 'fingerprint'));
  document.getElementById('refFileInput')?.addEventListener('change', (e) => handleImageUpload(e.target.files?.[0], 'reference'));

  document.getElementById('pdpLaunchSizerBtn')?.addEventListener('click', () => {
    try {
      sessionStorage.setItem(
        draftKey,
        JSON.stringify({
          selectedVariant,
          selectedSize,
          engravedName: document.getElementById('engravedName')?.value || '',
          specialDate: document.getElementById('specialDate')?.value || '',
          shortMessage: document.getElementById('shortMessage')?.value || '',
          additionalNotes: document.getElementById('additionalNotes')?.value || '',
          fingerprintUrl,
          fingerprintFileName,
          referenceUrl,
          referenceFileName
        })
      );
    } catch {}
    const returnTo = `/product.html?slug=${encodeURIComponent(p.slug)}`;
    window.location.assign(`/ring-sizer/index.html?returnTo=${encodeURIComponent(returnTo)}`);
  });

  function buildItemPayload() {
    const sizeObj = p.sizes?.find((s) => s.usSize === selectedSize);
    const unitPriceBdt = updatePrice();
    return {
      productId: p.id,
      slug: p.slug,
      title: p.title,
      imageUrl: img,
      unitPriceBdt,
      usSize: selectedSize,
      diameterMm: sizeObj?.diameterMm ?? null,
      variantName: selectedVariant || null,
      quantity: 1,
      isCustomizable: p.isCustomizable,
      customization: p.isCustomizable
        ? {
            engravedName: document.getElementById('engravedName')?.value.trim() || undefined,
            specialDate: document.getElementById('specialDate')?.value.trim() || undefined,
            shortMessage: document.getElementById('shortMessage')?.value.trim() || undefined,
            fingerprintUrl: fingerprintUrl || undefined,
            fingerprintFileName: fingerprintFileName || undefined,
            referenceUrl: referenceUrl || undefined,
            referenceFileName: referenceFileName || undefined,
            additionalNotes: document.getElementById('additionalNotes')?.value.trim() || undefined
          }
        : undefined
    };
  }

  document.getElementById('pdpAddCartBtn')?.addEventListener('click', () => {
    Store.addToCart(buildItemPayload());
  });

  document.getElementById('pdpBuyNowBtn')?.addEventListener('click', () => {
    Store.addToCart(buildItemPayload());
    window.location.assign('/checkout.html');
  });

  document.getElementById('pdpWishBtn')?.addEventListener('click', (e) => {
    const added = Store.toggleWishlist(p);
    e.currentTarget.textContent = added ? 'Saved in Wishlist' : 'Save to Wishlist';
  });
}

initProduct();

