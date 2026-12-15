// Courier serviceability & dynamic shipping rate lookup (Shiprocket, Delhivery, Ecom Express).
import { decryptSecrets } from './commerceSecrets.js';
import { paise } from './commercePricing.js';

export const courierNames = ['shiprocket', 'delhivery', 'ecom_express'];
export const courierCredentialFields = {
  shiprocket: ['email', 'password', 'channelId'],
  delhivery: ['apiToken', 'clientName'],
  ecom_express: ['username', 'password', 'apiKey'],
};

const RATE_CACHE = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;

function readSecrets(entry) {
  const env = entry?.environment === 'production' ? 'production' : 'sandbox';
  const raw = entry?.[env]?.secrets;
  return raw ? decryptSecrets(raw) : {};
}

function postalZoneEstimate(pickupPincode = '110001', deliveryPincode = '', basePaise = 9000) {
  const from = String(pickupPincode || '110001');
  const to = String(deliveryPincode || '');
  const base = Math.max(4000, Number(basePaise || 9000));
  if (from.slice(0, 3) === to.slice(0, 3)) {
    return { shippingPaise: base, etaDays: '2–3 days', zone: 'Local' };
  }
  if (from[0] === to[0]) {
    return { shippingPaise: Math.round(base * 1.15), etaDays: '3–4 days', zone: 'Regional' };
  }
  return { shippingPaise: Math.round(base * 1.4), etaDays: '4–6 days', zone: 'National' };
}

async function queryShiprocket(pincode, courier, secrets, weightKg) {
  if (!secrets.email || !secrets.password) return null;
  const authRes = await fetch('https://apiv2.shiprocket.in/v1/external/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: secrets.email, password: secrets.password }),
    signal: AbortSignal.timeout(3500),
  });
  if (!authRes.ok) return null;
  const authData = await authRes.json();
  if (!authData?.token) return null;
  const pickup = courier.pickupPincode || '110001';
  const url =
    `https://apiv2.shiprocket.in/v1/external/courier/serviceability/` +
    `?pickup_postcode=${encodeURIComponent(pickup)}&delivery_postcode=${encodeURIComponent(pincode)}&weight=${weightKg}&cod=1`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${authData.token}` },
    signal: AbortSignal.timeout(3500),
  });
  if (!res.ok) return null;
  const json = await res.json();
  const list = json?.data?.available_courier_companies;
  if (!Array.isArray(list) || !list.length) {
    return { serviceable: false, message: 'Shiprocket does not service this pincode' };
  }
  const best = [...list].sort((a, b) => Number(a.rate || 999999) - Number(b.rate || 999999))[0];
  return {
    serviceable: true,
    courierName: `Shiprocket · ${best.courier_name || 'Standard'}`,
    shippingPaise: paise(best.rate || courier.baseRate || '100'),
    etaDays: best.estimated_delivery_days ? `${best.estimated_delivery_days} days` : '3–5 days',
    codAvailable: Boolean(best.cod),
    city: json?.data?.city || '',
    state: json?.data?.state || '',
  };
}

async function queryDelhivery(pincode, courier, secrets, weightGrams) {
  if (!secrets.apiToken) return null;
  const pinRes = await fetch(
    `https://track.delhivery.com/c/api/pin-codes/json/?filter_codes=${encodeURIComponent(pincode)}`,
    {
      headers: { Authorization: `Token ${secrets.apiToken}` },
      signal: AbortSignal.timeout(3500),
    },
  );
  if (!pinRes.ok) return null;
  const pinJson = await pinRes.json();
  const entry = pinJson?.delivery_codes?.[0]?.postal_code;
  if (!entry) return { serviceable: false, message: 'Delhivery does not service this pincode' };
  const pickup = courier.pickupPincode || '110001';
  let shippingPaise = null;
  try {
    const rateRes = await fetch(
      `https://track.delhivery.com/api/kinko/v1/invoice/charges/.json?md=S&ss=Delivered&d_pin=${encodeURIComponent(pincode)}&o_pin=${encodeURIComponent(pickup)}&cgm=${weightGrams}`,
      {
        headers: { Authorization: `Token ${secrets.apiToken}` },
        signal: AbortSignal.timeout(3500),
      },
    );
    if (rateRes.ok) {
      const rateJson = await rateRes.json();
      const amount = rateJson?.[0]?.total_amount;
      if (amount !== undefined && Number(amount) > 0) shippingPaise = paise(amount);
    }
  } catch {
    // Fall back to baseRate zone pricing when charge preview endpoint is restricted.
  }
  const zone = postalZoneEstimate(pickup, pincode, paise(courier.baseRate || '100'));
  return {
    serviceable: true,
    courierName: 'Delhivery',
    shippingPaise: shippingPaise ?? zone.shippingPaise,
    etaDays: zone.etaDays,
    codAvailable: entry.cod === 'Y',
    city: entry.district || '',
    state: entry.state_code || '',
  };
}

async function queryEcomExpress(pincode, courier, secrets) {
  if (!secrets.username || !secrets.password) return null;
  const form = new URLSearchParams({
    username: secrets.username,
    password: secrets.password,
    pincode,
  });
  const res = await fetch('https://api.ecomexpress.in/apiv2/pincode/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
    signal: AbortSignal.timeout(3500),
  });
  if (!res.ok) return null;
  const json = await res.json();
  const item = Array.isArray(json) ? json[0] : json;
  if (!item || item.active === false) {
    return { serviceable: false, message: 'Ecom Express does not service this pincode' };
  }
  const zone = postalZoneEstimate(courier.pickupPincode || '110001', pincode, paise(courier.baseRate || '100'));
  return {
    serviceable: true,
    courierName: 'Ecom Express',
    shippingPaise: zone.shippingPaise,
    etaDays: zone.etaDays,
    codAvailable: item.cod === true || item.cod === 'Y' || true,
    city: item.city || '',
    state: item.state || '',
  };
}

export async function lookupCourierQuote(pincode, delivery, options = {}) {
  const couriers = delivery?.couriers || {};
  const enabled = courierNames.filter((name) => couriers[name]?.enabled);
  if (!enabled.length) return null;

  const weightGrams = Math.max(250, Number(options.weightGrams || 500));
  const weightKg = (weightGrams / 1000).toFixed(2);
  const cacheKey = `${pincode}:${weightGrams}:${enabled.map((n) => `${n}:${couriers[n].environment}:${couriers[n].baseRate}`).join(',')}`;
  const cached = RATE_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  for (const name of enabled) {
    const cfg = couriers[name];
    const secrets = readSecrets(cfg);
    let liveResult = null;
    try {
      if (name === 'shiprocket') liveResult = await queryShiprocket(pincode, cfg, secrets, weightKg);
      if (name === 'delhivery') liveResult = await queryDelhivery(pincode, cfg, secrets, weightGrams);
      if (name === 'ecom_express') liveResult = await queryEcomExpress(pincode, cfg, secrets);
    } catch {
      liveResult = null;
    }

    if (liveResult && liveResult.serviceable === false) {
      continue;
    }
    if (liveResult?.serviceable) {
      RATE_CACHE.set(cacheKey, { value: liveResult, expiresAt: Date.now() + CACHE_TTL_MS });
      return liveResult;
    }

    // Dynamic zone estimate for sandbox/configured courier when live merchant API is offline/mocked.
    const labelMap = {
      shiprocket: 'Shiprocket',
      delhivery: 'Delhivery',
      ecom_express: 'Ecom Express',
    };
    const base = paise(cfg.baseRate || delivery.shipping || '100');
    const zone = postalZoneEstimate(cfg.pickupPincode || '110001', pincode, base);
    const estimate = {
      serviceable: true,
      courierName: `${labelMap[name]} (${cfg.environment === 'production' ? 'Standard' : 'Sandbox Rate'})`,
      shippingPaise: zone.shippingPaise,
      etaDays: zone.etaDays,
      codAvailable: true,
      city: '',
      state: '',
    };
    RATE_CACHE.set(cacheKey, { value: estimate, expiresAt: Date.now() + CACHE_TTL_MS });
    return estimate;
  }

  return null;
}

export function cachedCourierRate(pincode, delivery, weightGrams = 500) {
  const couriers = delivery?.couriers || {};
  const enabled = courierNames.filter((name) => couriers[name]?.enabled);
  if (!enabled.length) return null;
  const weight = Math.max(250, Number(weightGrams || 500));
  const cacheKey = `${pincode}:${weight}:${enabled.map((n) => `${n}:${couriers[n].environment}:${couriers[n].baseRate}`).join(',')}`;
  const cached = RATE_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const first = couriers[enabled[0]];
  const labelMap = {
    shiprocket: 'Shiprocket',
    delhivery: 'Delhivery',
    ecom_express: 'Ecom Express',
  };
  const zone = postalZoneEstimate(
    first.pickupPincode || '110001',
    pincode,
    paise(first.baseRate || delivery.shipping || '100'),
  );
  return {
    serviceable: true,
    courierName: labelMap[enabled[0]],
    shippingPaise: zone.shippingPaise,
    etaDays: zone.etaDays,
    codAvailable: true,
    city: '',
    state: '',
  };
}
