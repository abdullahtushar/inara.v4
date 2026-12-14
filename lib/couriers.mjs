import crypto from 'node:crypto';

export const COURIER_PROVIDERS = {
  steadfast: {
    id: 'steadfast',
    name: 'Steadfast Courier',
    shortCode: 'SF',
    supportsStoreId: false,
    supportsClientId: false,
    supportsWebhookSecret: true,
    apiKeyLabel: 'API Key',
    apiSecretLabel: 'Secret Key',
    defaults: {
      enabled: true,
      mode: 'DEMO',
      apiBaseUrl: 'https://portal.packzy.com/api/v1',
      apiKey: 'DEMO_STEADFAST_API_KEY',
      apiSecret: 'DEMO_STEADFAST_SECRET_KEY',
      clientId: '',
      storeId: '',
      webhookSecret: 'DEMO_STEADFAST_WEBHOOK_SECRET'
    }
  },
  pathao: {
    id: 'pathao',
    name: 'Pathao Courier',
    shortCode: 'PT',
    supportsStoreId: true,
    supportsClientId: true,
    supportsWebhookSecret: true,
    apiKeyLabel: 'Merchant Email / Username',
    apiSecretLabel: 'Client Secret',
    clientIdLabel: 'Client ID',
    storeIdLabel: 'Store ID',
    defaults: {
      enabled: true,
      mode: 'DEMO',
      apiBaseUrl: 'https://api-hermes.pathao.com',
      apiKey: 'demo@inara.rings',
      apiSecret: 'DEMO_PATHAO_CLIENT_SECRET',
      clientId: 'DEMO_PATHAO_CLIENT_ID',
      storeId: 'DEMO_PATHAO_STORE_ID',
      webhookSecret: 'DEMO_PATHAO_WEBHOOK_SECRET'
    }
  },
  carrybee: {
    id: 'carrybee',
    name: 'CarryBee',
    shortCode: 'CB',
    supportsStoreId: true,
    supportsClientId: true,
    supportsWebhookSecret: true,
    apiKeyLabel: 'API Key',
    apiSecretLabel: 'Client Secret',
    clientIdLabel: 'Client ID',
    storeIdLabel: 'Store / Context ID',
    defaults: {
      enabled: false,
      mode: 'DEMO',
      apiBaseUrl: 'https://developers.carrybee.com',
      apiKey: 'DEMO_CARRYBEE_API_KEY',
      apiSecret: 'DEMO_CARRYBEE_CLIENT_SECRET',
      clientId: 'DEMO_CARRYBEE_CLIENT_ID',
      storeId: 'DEMO_CARRYBEE_CONTEXT_ID',
      webhookSecret: 'DEMO_CARRYBEE_WEBHOOK_SECRET'
    }
  }
};

export const COURIER_IDS = Object.keys(COURIER_PROVIDERS);

function maskSecret(val) {
  const s = String(val || '').trim();
  if (!s) return '';
  if (s.length <= 8) return '••••' + s.slice(-2);
  return `${s.slice(0, 4)}••••${s.slice(-4)}`;
}

function isPlaceholderValue(val) {
  const s = String(val || '').trim();
  if (!s) return true;
  return s.toUpperCase().startsWith('DEMO_') || s.toLowerCase().startsWith('demo@');
}

function computeConnectionStatus(cfg, meta) {
  if (!cfg.enabled) return 'DISABLED';
  if (cfg.mode !== 'LIVE') return 'DEMO_MODE';
  const hasCore =
    Boolean(cfg.apiBaseUrl) &&
    !isPlaceholderValue(cfg.apiSecret) &&
    (!meta.supportsClientId || !isPlaceholderValue(cfg.clientId)) &&
    (!meta.supportsStoreId || !isPlaceholderValue(cfg.storeId)) &&
    !isPlaceholderValue(cfg.apiKey);
  return hasCore ? 'LIVE_CONFIGURED' : 'NEEDS_CREDENTIALS';
}

export function getCourierConfigs(settingsMap = {}) {
  const stored = settingsMap.courier_integrations && typeof settingsMap.courier_integrations === 'object'
    ? settingsMap.courier_integrations
    : {};
  const out = {};
  for (const id of COURIER_IDS) {
    const meta = COURIER_PROVIDERS[id];
    const row = stored[id] && typeof stored[id] === 'object' ? stored[id] : {};
    out[id] = {
      ...meta.defaults,
      ...row,
      enabled: row.enabled !== undefined ? Boolean(row.enabled) : meta.defaults.enabled,
      mode: row.mode === 'LIVE' ? 'LIVE' : 'DEMO',
      updatedAt: row.updatedAt || null
    };
  }
  return out;
}

export function maskCourierConfigs(configs, origin = '') {
  const cleanOrigin = String(origin || '').replace(/\/+$/, '');
  const list = [];
  for (const id of COURIER_IDS) {
    const meta = COURIER_PROVIDERS[id];
    const cfg = configs[id] || meta.defaults;
    const webhookPath = `/api/webhooks/courier/${id}`;
    list.push({
      id,
      name: meta.name,
      enabled: Boolean(cfg.enabled),
      mode: cfg.mode === 'LIVE' ? 'LIVE' : 'DEMO',
      connectionStatus: computeConnectionStatus(cfg, meta),
      apiBaseUrl: cfg.apiBaseUrl || meta.defaults.apiBaseUrl,
      apiKeyLabel: meta.apiKeyLabel,
      apiSecretLabel: meta.apiSecretLabel,
      clientIdLabel: meta.clientIdLabel || 'Client ID',
      storeIdLabel: meta.storeIdLabel || 'Store ID',
      supportsClientId: meta.supportsClientId,
      supportsStoreId: meta.supportsStoreId,
      supportsWebhookSecret: meta.supportsWebhookSecret,
      apiKey: cfg.apiKey || '',
      hasApiSecret: Boolean(cfg.apiSecret),
      apiSecretMasked: maskSecret(cfg.apiSecret),
      clientId: cfg.clientId || '',
      storeId: cfg.storeId || '',
      hasWebhookSecret: Boolean(cfg.webhookSecret),
      webhookSecretMasked: maskSecret(cfg.webhookSecret),
      webhookPath,
      webhookUrl: cleanOrigin ? `${cleanOrigin}${webhookPath}` : webhookPath,
      usingPlaceholderCreds:
        isPlaceholderValue(cfg.apiKey) ||
        isPlaceholderValue(cfg.apiSecret) ||
        (meta.supportsClientId && isPlaceholderValue(cfg.clientId)),
      updatedAt: cfg.updatedAt || null
    });
  }
  return list;
}

export function sanitizeCourierUpdate(providerId, incoming = {}, existing = {}) {
  const meta = COURIER_PROVIDERS[providerId];
  if (!meta) return { ok: false, error: 'Unsupported courier provider.' };

  const baseUrl = String(incoming.apiBaseUrl ?? existing.apiBaseUrl ?? meta.defaults.apiBaseUrl).trim().replace(/\/+$/, '');
  if (!/^https:\/\/[a-z0-9.-]+/i.test(baseUrl)) {
    return { ok: false, error: 'API Base URL must be a valid https:// URL.' };
  }

  const next = {
    enabled: incoming.enabled !== undefined ? Boolean(incoming.enabled) : Boolean(existing.enabled),
    mode: incoming.mode === 'LIVE' ? 'LIVE' : 'DEMO',
    apiBaseUrl: baseUrl,
    apiKey: incoming.apiKey !== undefined ? String(incoming.apiKey).trim() : String(existing.apiKey || ''),
    apiSecret: incoming.apiSecret ? String(incoming.apiSecret).trim() : String(existing.apiSecret || ''),
    clientId: incoming.clientId !== undefined ? String(incoming.clientId).trim() : String(existing.clientId || ''),
    storeId: incoming.storeId !== undefined ? String(incoming.storeId).trim() : String(existing.storeId || ''),
    webhookSecret: incoming.webhookSecret ? String(incoming.webhookSecret).trim() : String(existing.webhookSecret || ''),
    updatedAt: new Date().toISOString()
  };

  return { ok: true, config: next };
}

export function testCourierConnection(providerId, config) {
  const meta = COURIER_PROVIDERS[providerId];
  if (!meta) return { ok: false, httpStatus: 404, status: 'UNKNOWN_PROVIDER', message: 'Unknown courier provider.' };

  if (!config.enabled) {
    return {
      ok: false,
      httpStatus: 400,
      mode: config.mode,
      authenticated: false,
      status: 'DISABLED',
      message: `${meta.name} is currently disabled. Enable it before testing.`
    };
  }

  if (config.mode !== 'LIVE') {
    const missing = [];
    if (!config.apiBaseUrl) missing.push('API Base URL');
    if (!config.apiKey) missing.push(meta.apiKeyLabel);
    if (!config.apiSecret) missing.push(meta.apiSecretLabel);
    if (meta.supportsClientId && !config.clientId) missing.push(meta.clientIdLabel);
    if (meta.supportsStoreId && !config.storeId) missing.push(meta.storeIdLabel);

    if (missing.length) {
      return {
        ok: false,
        httpStatus: 400,
        mode: 'DEMO',
        authenticated: false,
        status: 'INCOMPLETE_DEMO_CONFIG',
        message: `Missing fields: ${missing.join(', ')}`
      };
    }

    return {
      ok: true,
      httpStatus: 200,
      mode: 'DEMO',
      authenticated: false,
      status: 'DEMO_MODE_READY',
      message: `Demo mode validated locally for ${meta.name}. No live API call was sent — switch to LIVE mode with real credentials when ready for production.`
    };
  }

  const placeholderFields = [];
  if (isPlaceholderValue(config.apiKey)) placeholderFields.push(meta.apiKeyLabel);
  if (isPlaceholderValue(config.apiSecret)) placeholderFields.push(meta.apiSecretLabel);
  if (meta.supportsClientId && isPlaceholderValue(config.clientId)) placeholderFields.push(meta.clientIdLabel);
  if (meta.supportsStoreId && isPlaceholderValue(config.storeId)) placeholderFields.push(meta.storeIdLabel);

  if (placeholderFields.length) {
    return {
      ok: false,
      httpStatus: 400,
      mode: 'LIVE',
      authenticated: false,
      status: 'CREDENTIALS_REQUIRED',
      message: `Cannot authenticate in LIVE mode with missing or placeholder values: ${placeholderFields.join(', ')}.`
    };
  }

  return {
    ok: false,
    httpStatus: 501,
    mode: 'LIVE',
    authenticated: false,
    status: 'LIVE_HANDSHAKE_NOT_ENABLED',
    message: `Live credentials detected, but outbound live courier bookings are intentionally disabled in this build. Use DEMO mode to test payloads and webhooks safely.`
  };
}

export function buildCourierOrderPayload(providerId, order, items = [], config = {}) {
  const codAmount = Math.max(0, Math.round(Number(order.remaining_payable_bdt ?? order.total_amount_bdt ?? 0)));
  const itemSummary = items.map((it) => `${it.product_name_snapshot} (US ${it.selected_ring_size}) x${it.quantity}`).join(', ').slice(0, 220);

  if (providerId === 'steadfast') {
    return {
      invoice: order.order_number,
      recipient_name: order.customer_name,
      recipient_phone: order.phone,
      recipient_address: `${order.delivery_address}, ${order.city_area || ''}, ${order.district}`.replace(/,\s*,/g, ','),
      cod_amount: codAmount,
      note: order.order_notes || itemSummary
    };
  }

  if (providerId === 'pathao') {
    return {
      store_id: config.storeId,
      merchant_order_id: order.order_number,
      recipient_name: order.customer_name,
      recipient_phone: order.phone,
      recipient_address: `${order.delivery_address}, ${order.city_area || ''}, ${order.district}`,
      delivery_type: 48,
      item_type: 2,
      item_quantity: items.reduce((s, it) => s + Number(it.quantity || 1), 0) || 1,
      item_weight: 0.2,
      amount_to_collect: codAmount,
      item_description: itemSummary
    };
  }

  return {
    store_id: config.storeId,
    merchant_order_id: order.order_number,
    recipient_name: order.customer_name,
    recipient_phone: order.phone,
    recipient_address: `${order.delivery_address}, ${order.district}`,
    collectable_amount: codAmount,
    item_description: itemSummary
  };
}

export function createDemoShipmentResult(providerId, order) {
  const meta = COURIER_PROVIDERS[providerId];
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  const trackingCode = `DEMO-${meta.shortCode}-${order.order_number.slice(-6)}-${suffix}`;
  return {
    ok: true,
    mode: 'DEMO',
    consignmentId: `demo_cn_${suffix.toLowerCase()}`,
    trackingCode,
    courierStatus: 'in_review',
    message: `Simulated ${meta.name} consignment created in DEMO mode (no real pickup booked).`
  };
}

export function mapCourierStatusToOrderStatus(providerId, rawStatus) {
  const s = String(rawStatus || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (!s) return null;

  if (['delivered', 'delivery_completed', 'completed'].includes(s)) return 'Delivered';
  if (['cancelled', 'canceled', 'returned', 'return_to_merchant', 'delivery_failed', 'partial_delivered_return'].includes(s)) {
    return 'Cancelled';
  }
  if (['picked', 'picked_up', 'in_transit', 'at_sorting_hub', 'assigned_for_delivery', 'out_for_delivery', 'on_the_way', 'hold'].includes(s)) {
    return 'Shipped';
  }
  if (['pending', 'in_review', 'pickup_requested', 'accepted', 'ready_to_ship'].includes(s)) {
    return 'Ready to Ship';
  }
  return null;
}

export function verifyWebhookSecret(req, config) {
  const expected = String(config?.webhookSecret || '').trim();
  if (!expected) return true;
  const authHdr = String(req.headers?.authorization || '');
  const bearer = authHdr.toLowerCase().startsWith('bearer ') ? authHdr.slice(7).trim() : '';
  const candidate =
    String(
      req.headers?.['x-webhook-secret'] ||
      req.headers?.['x-pathao-signature'] ||
      req.headers?.['x-carrybee-signature'] ||
      bearer ||
      ''
    ).trim();
  if (!candidate) return false;
  const a = Buffer.from(candidate);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function parseWebhookPayload(providerId, body = {}) {
  const trackingCode = String(
    body.tracking_code || body.consignment_id || body.tracking_id || body.consignmentId || ''
  ).trim();
  const orderNumber = String(
    body.invoice || body.merchant_order_id || body.order_number || body.orderNumber || ''
  ).trim();
  const rawStatus = String(
    body.status || body.delivery_status || body.event || body.order_status || ''
  ).trim();
  const mappedOrderStatus = mapCourierStatusToOrderStatus(providerId, rawStatus);
  return {
    trackingCode,
    orderNumber,
    rawStatus,
    mappedOrderStatus
  };
}
