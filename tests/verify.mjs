import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { calculateRingSize } from '../ring-sizer/ring-engine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const PARENT_DIST = path.resolve(PROJECT_ROOT, '..', 'dist');

async function testVercelServerlessHandler() {
  console.log('6. Checking Vercel Serverless Function (api/index.mjs with VERCEL=1 /tmp mode)...');
  const prevVercel = process.env.VERCEL;
  process.env.VERCEL = '1';
  const { default: handler } = await import(`../api/index.mjs?v=${Date.now()}`);

  const invoke = (method, url) =>
    new Promise((resolve) => {
      const req = new EventEmitter();
      req.method = method;
      req.url = url;
      req.headers = { host: 'inara.vercel.app' };
      req.socket = { remoteAddress: '127.0.0.1' };
      process.nextTick(() => req.emit('end'));

      const chunks = [];
      let statusCode = 200;
      const headers = {};
      const res = {
        headersSent: false,
        writeHead(code, hdrs = {}) {
          statusCode = code;
          Object.assign(headers, hdrs);
          res.headersSent = true;
        },
        end(body) {
          if (body) chunks.push(Buffer.isBuffer(body) ? body : Buffer.from(String(body)));
          resolve({ status: statusCode, headers, body: Buffer.concat(chunks).toString('utf8') });
        }
      };
      handler(req, res);
    });

  const health = await invoke('GET', '/api/health');
  assert.equal(health.status, 200);
  const healthJson = JSON.parse(health.body);
  assert.equal(healthJson.runtime, 'vercel-node');
  assert.equal(healthJson.ephemeral, true);

  const prods = await invoke('GET', '/api/products');
  assert.equal(prods.status, 200);
  assert.equal(JSON.parse(prods.body).products.length, 8);

  const blocked = await invoke('GET', '/data/inara_auth.sqlite');
  assert.equal(blocked.status, 403);

  const rewrittenHealth = await invoke('GET', '/api/index?__path=health');
  assert.equal(rewrittenHealth.status, 200);
  assert.equal(JSON.parse(rewrittenHealth.body).runtime, 'vercel-node');

  const rewrittenProds = await invoke('GET', '/api/index?__path=products&sort=newest');
  assert.equal(rewrittenProds.status, 200);
  assert.equal(JSON.parse(rewrittenProds.body).products.length, 8);

  for (const blockedUrl of ['/api/index?__blocked=1', '/api/index', '/api/index?__path=index']) {
    const res = await invoke('GET', blockedUrl);
    assert.equal(res.status, 403, `Expected 403 for ${blockedUrl}`);
  }

  const vercelCfg = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'vercel.json'), 'utf8'));
  assert.equal(vercelCfg.framework, null);
  assert.equal(vercelCfg.outputDirectory, '.');
  const vercelIgnore = fs.readFileSync(path.join(PROJECT_ROOT, '.vercelignore'), 'utf8');
  assert.ok(vercelIgnore.split(/\r?\n/).some((line) => line.trim() === 'server.mjs'));

  if (prevVercel === undefined) delete process.env.VERCEL;
  else process.env.VERCEL = prevVercel;
  console.log('   ✔ Vercel serverless handler, rewrites, .vercelignore + /tmp SQLite isolation verified.');
}

async function run() {
  console.log('1. Verifying Ring Engine math & verbatim copy...');
  assert.equal(calculateRingSize(54.4, 'circumference').size, 7);
  assert.equal(calculateRingSize(17.35, 'diameter').size, 7);
  assert.equal(calculateRingSize(62.33, 'circumference').size, 10);
  assert.equal(calculateRingSize('৫৪.৪', 'circumference', 'mm').size, 7);
  assert.equal(calculateRingSize((54.4 + 55.7) / 2, 'circumference').size, 7.5);

  const hasParentDist = fs.existsSync(PARENT_DIST);
  for (const file of ['ring-engine.js', 'measurementCalibration.js', 'physical-scale.js', 'app.js', 'styles.css', 'index.html']) {
    const localPath = path.join(PROJECT_ROOT, 'ring-sizer', file);
    assert.ok(fs.existsSync(localPath), `Missing ring-sizer/${file}`);
    const a = fs.readFileSync(localPath);
    assert.ok(a.length > 0, `Empty ring-sizer/${file}`);
    if (hasParentDist) {
      const b = fs.readFileSync(path.join(PARENT_DIST, file));
      assert.equal(Buffer.compare(a, b), 0, `ring-sizer/${file} must be byte-identical to dist/${file}`);
    }
  }
  console.log('   ✔ Ring Engine math and verbatim files verified.');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'inara-test-'));
  const port = 8099;
  const baseUrl = `http://127.0.0.1:${port}`;
  const proc = spawn(process.execPath, [path.join(PROJECT_ROOT, 'server.mjs')], {
    env: {
      ...process.env,
      PORT: String(port),
      INARA_AUTH_DB: path.join(tmpDir, 'test_auth.sqlite'),
      INARA_STORE_DB: path.join(tmpDir, 'test_store.sqlite')
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  let ready = false;
  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch(`${baseUrl}/api/health`);
      if (r.ok) { ready = true; break; }
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  assert.ok(ready, 'INARA server failed to start');

  try {
    console.log('2. Checking HTML pages and security blocks...');
    const pages = [
      '/',
      '/shop.html',
      '/product.html',
      '/ring-size-guide.html',
      '/ring-sizer/index.html',
      '/cart.html',
      '/checkout.html',
      '/track-order.html',
      '/wishlist.html',
      '/account.html',
      '/admin.html'
    ];
    for (const p of pages) {
      const res = await fetch(`${baseUrl}${p}`);
      assert.equal(res.status, 200, `Page ${p} should return 200`);
    }
    for (const priv of ['/data/inara_auth.sqlite', '/data/inara_store.sqlite', '/data/seed-catalog.json', '/server.mjs', '/php-api.php', '/api/index.mjs']) {
      const res = await fetch(`${baseUrl}${priv}`);
      assert.equal(res.status, 403, `Private path ${priv} must be blocked (403)`);
    }
    console.log('   ✔ All 11 HTML pages return 200 and private DB/backend files are blocked.');

    console.log('3. Checking catalog, search, and /api/media/:id image serving...');
    const boot = await (await fetch(`${baseUrl}/api/store/bootstrap`)).json();
    assert.equal(boot.categories.length, 8);
    const prods = await (await fetch(`${baseUrl}/api/products`)).json();
    assert.equal(prods.products.length, 8);
    const ayaat = await (await fetch(`${baseUrl}/api/products/ayaat-fingerprint-keepsake-ring`)).json();
    assert.equal(ayaat.product.allowFingerprint, true);

    const validPngB64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const upOk = await fetch(`${baseUrl}/api/uploads/customization`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: 'fp.png', dataBase64: validPngB64 })
    });
    assert.equal(upOk.status, 201);
    const upJson = await upOk.json();
    assert.ok(upJson.url.startsWith('/api/media/'));

    const mediaFetch = await fetch(`${baseUrl}${upJson.url}`);
    assert.equal(mediaFetch.status, 200);
    assert.equal(mediaFetch.headers.get('content-type'), 'image/png');

    const upBad = await fetch(`${baseUrl}/api/uploads/customization`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: 'fake.png', dataBase64: Buffer.from('not-an-image').toString('base64') })
    });
    assert.equal(upBad.status, 400);
    console.log('   ✔ Catalog, magic-byte upload guard, and /api/media/:id binary serving verified.');

    console.log('4. Checking customer auth, checkout, coupon, stock deduction, and tracking...');
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test Customer', phone: '01711000011', email: 'cust@test.local', password: 'Password123!' })
    });
    assert.equal(regRes.status, 201);
    const custCookie = regRes.headers.get('set-cookie')?.split(';')[0];
    assert.ok(custCookie);

    const meRes = await (await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: custCookie } })).json();
    assert.equal(meRes.user.phone, '01711000011');

    const orderRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'verify-key-1', Cookie: custCookie },
      body: JSON.stringify({
        customerName: 'Test Customer',
        phone: '01711000011',
        district: 'Dhaka',
        deliveryAddress: 'House 8/J, Bashundhara R/A',
        paymentMethod: 'COD',
        couponCode: 'INARA10',
        items: [{
          productId: ayaat.product.id,
          quantity: 1,
          usSize: ayaat.product.sizes[0].usSize,
          customization: { engravedName: 'Noor', fingerprintUrl: upJson.url }
        }]
      })
    });
    assert.equal(orderRes.status, 201);
    const ordJson = await orderRes.json();
    assert.equal(ordJson.discountAmount, 245);
    assert.equal(ordJson.deliveryCharge, 70);
    assert.equal(ordJson.totalAmount, 2275);
    assert.equal(ordJson.advancePayable, 200);

    const trk = await (await fetch(`${baseUrl}/api/orders/track?orderNumber=${ordJson.orderNumber}&phone=01711000011`)).json();
    assert.equal(trk.order.order_status, 'Order Received');
    console.log('   ✔ Customer registration, checkout totals, coupon, custom advance, and tracking verified.');

    console.log('5. Checking Admin RBAC, adding sample product -> live storefront, payment verify & Meta logs...');
    const admUnauth = await fetch(`${baseUrl}/api/admin/overview`, { headers: { Cookie: custCookie } });
    assert.equal(admUnauth.status, 403);

    const admLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'admin@inara.rings', password: 'InaraAdmin2026!' })
    });
    assert.equal(admLogin.status, 200);
    const admCookie = admLogin.headers.get('set-cookie')?.split(';')[0];
    assert.ok(admCookie);

    // Admin uploads product image with preview/thumb variants & creates a sample product
    const prodImgUp = await (await fetch(`${baseUrl}/api/admin/uploads/product`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admCookie },
      body: JSON.stringify({
        filename: 'sample.png',
        dataBase64: validPngB64,
        variants: { previewBase64: validPngB64, thumbBase64: validPngB64 }
      })
    })).json();
    assert.equal(prodImgUp.ok, true);
    assert.ok(prodImgUp.thumbUrl.includes('?variant=thumb'));

    const thumbFetch = await fetch(`${baseUrl}${prodImgUp.thumbUrl}`);
    assert.equal(thumbFetch.status, 200);
    const thumbEtag = thumbFetch.headers.get('etag');
    assert.ok(thumbEtag);
    const thumb304 = await fetch(`${baseUrl}${prodImgUp.thumbUrl}`, { headers: { 'If-None-Match': thumbEtag } });
    assert.equal(thumb304.status, 304);

    // Admin uploads homepage banner image & saves home_banner settings
    const bannerUpRes = await fetch(`${baseUrl}/api/admin/uploads/banner`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admCookie },
      body: JSON.stringify({ filename: 'hero-banner.png', dataBase64: validPngB64 })
    });
    assert.equal(bannerUpRes.status, 201);
    const bannerUp = await bannerUpRes.json();
    assert.equal(bannerUp.ok, true);
    assert.ok(bannerUp.url.startsWith('/api/media/'));

    const bannerMedia = await fetch(`${baseUrl}${bannerUp.url}`);
    assert.equal(bannerMedia.status, 200);
    assert.equal(bannerMedia.headers.get('content-type'), 'image/png');

    const saveBannerRes = await fetch(`${baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: admCookie },
      body: JSON.stringify({
        home_banner: {
          imageUrl: bannerUp.url,
          badgeText: 'Eid Drop',
          headline: 'Fresh Custom Rings',
          subtitle: 'Crafted for your story.',
          captionText: 'Handmade in Dhaka'
        }
      })
    });
    assert.equal(saveBannerRes.status, 200);
    const bootAfterBanner = await (await fetch(`${baseUrl}/api/store/bootstrap`)).json();
    assert.equal(bootAfterBanner.settings.home_banner.imageUrl, bannerUp.url);
    assert.equal(bootAfterBanner.settings.home_banner.headline, 'Fresh Custom Rings');

    const newProdRes = await fetch(`${baseUrl}/api/admin/products`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admCookie },
      body: JSON.stringify({
        title: 'Meher Royal Sample Ring',
        categoryId: boot.categories[0].id,
        priceBdt: 1950,
        imageUrl: prodImgUp.url,
        isCustomizable: true,
        isNewArrival: true
      })
    });
    assert.equal(newProdRes.status, 201);
    const newProdJson = await newProdRes.json();
    assert.equal(newProdJson.product.title, 'Meher Royal Sample Ring');

    // Verify new product immediately appears #1 in New Arrivals & Shop
    const newestFeed = await (await fetch(`${baseUrl}/api/products?newArrival=1&sort=newest`)).json();
    assert.equal(newestFeed.products[0].id, newProdJson.id);
    const singleFeed = await (await fetch(`${baseUrl}/api/products/${encodeURIComponent(newProdJson.slug)}`)).json();
    assert.equal(singleFeed.product.images[0].url, prodImgUp.url);
    assert.ok(singleFeed.product.images[0].thumbUrl.includes('?variant=thumb'));

    // Product pagination, filtering, validation, edit (with sizes), and delete/archive
    const pagedProds = await (await fetch(`${baseUrl}/api/admin/products?page=1&limit=4&status=ACTIVE`, { headers: { Cookie: admCookie } })).json();
    assert.equal(pagedProds.products.length, 4);
    assert.equal(pagedProds.pagination.total, 9);
    assert.equal(pagedProds.pagination.totalPages, 3);

    const badProdEdit = await fetch(`${baseUrl}/api/admin/products/${newProdJson.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: admCookie },
      body: JSON.stringify({ title: '', priceBdt: -50 })
    });
    assert.equal(badProdEdit.status, 400);

    const editProdRes = await fetch(`${baseUrl}/api/admin/products/${newProdJson.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: admCookie },
      body: JSON.stringify({
        title: 'Meher Royal Updated Ring',
        priceBdt: 1800,
        previousPriceBdt: 2000,
        sizes: [
          { usSize: '7', diameterMm: 17.35, stockQty: 15 },
          { usSize: '8', diameterMm: 18.19, stockQty: 5 }
        ]
      })
    });
    assert.equal(editProdRes.status, 200);
    const editProdJson = await editProdRes.json();
    assert.equal(editProdJson.product.title, 'Meher Royal Updated Ring');
    assert.equal(editProdJson.product.discountPercent, 10);
    assert.equal(editProdJson.product.totalStock, 20);
    assert.ok(editProdJson.product.updatedAt);

    // Editing a Best Seller with a newly uploaded image immediately surfaces it #1 in Best Sellers & Product Detail
    const bestBefore = await (await fetch(`${baseUrl}/api/products?bestSeller=1&sort=newest`)).json();
    const targetBest = bestBefore.products[bestBefore.products.length - 1];
    const editBestImgRes = await fetch(`${baseUrl}/api/admin/products/${targetBest.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: admCookie },
      body: JSON.stringify({ imageUrl: prodImgUp.url })
    });
    assert.equal(editBestImgRes.status, 200);
    const bestAfter = await (await fetch(`${baseUrl}/api/products?bestSeller=1&sort=newest`)).json();
    assert.equal(bestAfter.products[0].id, targetBest.id);
    assert.equal(bestAfter.products[0].images[0].url, prodImgUp.url);
    assert.ok(bestAfter.products[0].images[0].thumbUrl.includes('?variant=thumb'));
    const bestDetailAfter = await (await fetch(`${baseUrl}/api/products/${encodeURIComponent(targetBest.slug)}`)).json();
    assert.equal(bestDetailAfter.product.images[0].url, prodImgUp.url);

    // Bootstrap category card randomly picks an uploaded product image from that category
    const bootCatAfter = await (await fetch(`${baseUrl}/api/store/bootstrap`)).json();
    assert.equal(bootCatAfter.categories[0].imageUrl, `${prodImgUp.url}?variant=preview`);

    const delMissing = await fetch(`${baseUrl}/api/admin/products/prd_does_not_exist`, {
      method: 'DELETE',
      headers: { Cookie: admCookie }
    });
    assert.equal(delMissing.status, 404);

    // Duplicate & permanently delete a test product with no orders
    const dupProd = await (await fetch(`${baseUrl}/api/admin/products/${newProdJson.id}/duplicate`, {
      method: 'POST',
      headers: { Cookie: admCookie }
    })).json();
    const delPerm = await (await fetch(`${baseUrl}/api/admin/products/${dupProd.id}?permanent=1`, {
      method: 'DELETE',
      headers: { Cookie: admCookie }
    })).json();
    assert.equal(delPerm.deleted, true);

    const ov = await (await fetch(`${baseUrl}/api/admin/overview`, { headers: { Cookie: admCookie } })).json();
    assert.equal(ov.kpis.totalOrders, 1);
    assert.equal(ov.kpis.totalRevenue, 2275);

    const vpay = await fetch(`${baseUrl}/api/admin/orders/${ordJson.orderId}/verify-payment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admCookie },
      body: JSON.stringify({ paymentStatus: 'PAID', transactionId: 'TX-VERIFIED-1' })
    });
    assert.equal(vpay.status, 200);
    const vpayJson = await vpay.json();
    assert.equal(vpayJson.verifiedServerSide, true);
    assert.equal(vpayJson.orderStatus, 'Confirmed');

    const revRes = await fetch(`${baseUrl}/api/reviews`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: custCookie },
      body: JSON.stringify({ productId: ayaat.product.id, rating: 5, reviewText: 'Perfect sizing with the Ring Engine!' })
    });
    assert.equal(revRes.status, 201);
    const revJson = await revRes.json();

    const appRev = await fetch(`${baseUrl}/api/admin/reviews/${revJson.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: admCookie },
      body: JSON.stringify({ approvalStatus: 'APPROVED', featured: true })
    });
    assert.equal(appRev.status, 200);

    const mkt = await (await fetch(`${baseUrl}/api/admin/marketing`, { headers: { Cookie: admCookie } })).json();
    assert.ok(mkt.logs.some((l) => l.event_name === 'Purchase' && l.order_number === ordJson.orderNumber));

    // Courier integration (Demo mode, secret masking, dispatch, duplicate prevention, webhook)
    const bootPublic = await (await fetch(`${baseUrl}/api/store/bootstrap`)).json();
    assert.equal(bootPublic.settings.courier_integrations, undefined);

    const couriersRes = await (await fetch(`${baseUrl}/api/admin/couriers`, { headers: { Cookie: admCookie } })).json();
    assert.equal(couriersRes.providers.length, 3);
    const sfCfg = couriersRes.providers.find((p) => p.id === 'steadfast');
    assert.equal(sfCfg.mode, 'DEMO');
    assert.ok(sfCfg.apiSecretMasked.includes('••••'));

    const sfSave = await fetch(`${baseUrl}/api/admin/couriers/steadfast`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: admCookie },
      body: JSON.stringify({ enabled: true, mode: 'DEMO', apiBaseUrl: 'https://portal.packzy.com/api/v1' })
    });
    assert.equal(sfSave.status, 200);

    const sfTest = await (await fetch(`${baseUrl}/api/admin/couriers/steadfast/test`, {
      method: 'POST',
      headers: { Cookie: admCookie }
    })).json();
    assert.equal(sfTest.mode, 'DEMO');
    assert.equal(sfTest.authenticated, false);
    assert.equal(sfTest.status, 'DEMO_MODE_READY');

    const dispatchRes = await fetch(`${baseUrl}/api/admin/orders/${ordJson.orderId}/courier-dispatch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admCookie },
      body: JSON.stringify({ provider: 'steadfast' })
    });
    assert.equal(dispatchRes.status, 201);
    const dispatchJson = await dispatchRes.json();
    assert.equal(dispatchJson.mode, 'DEMO');
    assert.ok(dispatchJson.shipment.tracking_code.startsWith('DEMO-SF-'));

    const dupDispatch = await fetch(`${baseUrl}/api/admin/orders/${ordJson.orderId}/courier-dispatch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admCookie },
      body: JSON.stringify({ provider: 'pathao' })
    });
    assert.equal(dupDispatch.status, 409);

    const badWebhook = await fetch(`${baseUrl}/api/webhooks/courier/steadfast`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-webhook-secret': 'WRONG_SECRET' },
      body: JSON.stringify({ tracking_code: dispatchJson.shipment.tracking_code, status: 'delivered' })
    });
    assert.equal(badWebhook.status, 401);

    const okWebhook = await fetch(`${baseUrl}/api/webhooks/courier/steadfast`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-webhook-secret': 'DEMO_STEADFAST_WEBHOOK_SECRET' },
      body: JSON.stringify({ tracking_code: dispatchJson.shipment.tracking_code, status: 'delivered' })
    });
    assert.equal(okWebhook.status, 200);
    const okWhJson = await okWebhook.json();
    assert.equal(okWhJson.mappedOrderStatus, 'Delivered');

    const trkAfterWh = await (await fetch(`${baseUrl}/api/orders/track?orderNumber=${ordJson.orderNumber}&phone=01711000011`)).json();
    assert.equal(trkAfterWh.order.order_status, 'Delivered');
    assert.equal(trkAfterWh.shipment.tracking_code, dispatchJson.shipment.tracking_code);
    console.log('   ✔ Admin product CRUD/pagination, multi-variant media, courier demo mode & webhook verified.');

    await testVercelServerlessHandler();

    console.log('\nALL INARA & VERCEL CHECKS PASSED!');
  } finally {
    await new Promise((resolve) => {
      proc.once('exit', resolve);
      proc.kill();
      setTimeout(resolve, 1000);
    });
    fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
