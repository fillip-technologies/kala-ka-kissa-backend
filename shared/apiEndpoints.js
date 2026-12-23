// ONE source of truth: edit endpoint paths here; Express + public/admin clients import them.
// This package has no server secrets, Node APIs or React dependencies.
export const APP_CONFIG = {
  apiPrefix: '/api',
  apiMode: 'same-origin', // Use 'direct' if browsers call backendOrigin directly.
  backendOrigin: 'http://localhost:3000',
  websiteOrigin: 'http://localhost:5173',
  adminOrigin: 'http://localhost:5174',
};

export const PUBLIC_ENDPOINTS = {
  EVENT_BOOK: '/events/:id/bookings',
  EVENT_BOOKINGS: '/event-bookings',
  PRICING_PREVIEW: '/pricing/preview',
  REQUEST_TYPES: '/request-types',
  REQUEST_OPTIONS: '/requests/options',
  REQUEST_IMAGES: '/requests/images',
  REQUESTS: '/requests',
  REQUEST_BY_ID: '/requests/:id',
  REQUEST_CANCEL: '/requests/:id/cancel',
  REQUEST_LISTING: '/requests/:id/listing',
  AUTH_ROLE_REQUEST: '/auth/role-request',
  AUTH_PHONE: '/auth/phone',
  AUTH_KYC_IMAGES: '/auth/kyc-images',
  KYC_FILE: '/kyc-files/:name',
  CREATOR_IMAGES: '/creator/images',
  CREATOR_SUBMISSIONS: '/creator/submissions',

  "PAYMENT_GATEWAYS": "/payment-gateways",
  "OPPORTUNITIES_BY_SLUG_APPLICATIONS": "/opportunities/:slug/applications",
  "AUTH_SIGNUP": "/auth/signup",
  "AUTH_LOGIN": "/auth/login",
  "AUTH_ME": "/auth/me",
  "AUTH_LOGOUT": "/auth/logout",
  "PAINTINGS": "/paintings",
  "PAINTINGS_BY_SLUG": "/paintings/:slug",
  "CRAFTS": "/crafts",
  "CRAFTS_BY_SLUG": "/crafts/:slug",
  "ARTISTS": "/artists",
  "ARTISTS_BY_SLUG": "/artists/:slug",
  "STORIES": "/stories",
  "STORIES_BY_SLUG": "/stories/:slug",
  "DELIVERY_PINCODES_BY_PINCODE": "/delivery/pincodes/:pincode",
  "ENQUIRIES": "/enquiries",
  "FEEDBACK": "/feedback",
  "CHECKOUT_QUOTE": "/checkout/quote",
  "ORDERS": "/orders",
  "ORDERS_BY_ID": "/orders/:id",
  "ORDERS_BY_ID_CANCEL": "/orders/:id/cancel",
  "ORDERS_BY_ID_PAYMENT": "/orders/:id/payment",
  "PAYMENTS_BY_REFERENCE_VERIFY": "/payments/:reference/verify",
  "SITE": "/site",
  "EVENTS": "/events",
  "EVENTS_BY_SLUG": "/events/:slug",
  "PODCASTS": "/podcasts",
  "PODCASTS_BY_SLUG": "/podcasts/:slug",
  "OPPORTUNITIES": "/opportunities",
  "OPPORTUNITIES_BY_SLUG": "/opportunities/:slug",
  "NEWS": "/news",
  "NEWS_BY_SLUG": "/news/:slug",
  "HOMEPAGE_BANNERS": "/homepage/banners",
  "HOMEPAGE_CRAFTS": "/homepage/crafts",
  "OPPORTUNITY_SUBMISSIONS": "/opportunity-submissions"
};

export const ADMIN_ENDPOINTS = {
  EVENT_BOOKINGS: '/event-bookings',
  REQUEST_OPTIONS: '/requests/options',
  REQUEST_TYPES: '/request-types',
  REQUEST_TYPE_BY_ID: '/request-types/:id',
  REQUESTS: '/requests',
  REQUEST_BY_ID: '/requests/:id',
  REQUEST_REVIEW: '/requests/:id/review',
  USER_ROLE_REQUESTS: '/users/role-requests',
  USER_ROLE_REQUEST_REVIEW: '/users/:id/role-review',
  VENDOR_KYCS: '/vendors/kyc',
  VENDOR_KYC_REVIEW: '/vendors/:id/kyc-review',
  CREATOR_SUBMISSIONS: '/creator-submissions',
  CREATOR_SUBMISSION_REVIEW: '/creator-submissions/:id/review',
  REGISTER: '/register',
  KYC: '/kyc',

  "LOGIN": "/login",
  "ME": "/me",
  "LOGOUT": "/logout",
  "ART_CATEGORY": "/art_category",
  "ART_CATEGORY_CREATE": "/art_category/create",
  "ART_CATEGORY_BY_ID_EDIT": "/art_category/:id/edit",
  "ART_CATEGORY_BY_ID_STATUS": "/art_category/:id/status",
  "ARTIST_PROFILES": "/artist_profiles",
  "ARTIST_PROFILES_CREATE": "/artist_profiles/create",
  "ARTIST_PROFILES_BY_ID_EDIT": "/artist_profiles/:id/edit",
  "ARTIST_PROFILES_BY_ID_STATUS": "/artist_profiles/:id/status",
  "ARTIST_STORIES": "/artist_stories",
  "ARTIST_STORIES_CREATE": "/artist_stories/create",
  "ARTIST_STORIES_BY_ID_EDIT": "/artist_stories/:id/edit",
  "ARTIST_STORIES_BY_ID_STATUS": "/artist_stories/:id/status",
  "ART_PRODUCTS": "/art_products",
  "ART_PRODUCTS_CREATE": "/art_products/create",
  "ART_PRODUCTS_BY_ID_EDIT": "/art_products/:id/edit",
  "ART_PRODUCTS_BY_ID_STATUS": "/art_products/:id/status",
  "COMMERCE_ORDERS": "/commerce/orders",
  "COMMERCE_ITEMS_BY_ID_FULFILL": "/commerce/items/:id/fulfill",
  "COMMERCE_INVENTORY": "/commerce/inventory",
  "COMMERCE_INVENTORY_BY_TYPE_BY_ID": "/commerce/inventory/:type/:id",
  "COMMERCE_REPORTS": "/commerce/reports",
  "COMMERCE_HISTORY": "/commerce/history",
  "COMMERCE_PAYMENTS": "/commerce/payments",
  "COMMERCE_PREVIEW": "/commerce/preview",
  "COMMERCE_PAYMENTS_BY_REFERENCE_VERIFY": "/commerce/payments/:reference/verify",
  "COMMERCE_SETTINGS": "/commerce/settings",
  "COMMERCE_PAYOUTS": "/commerce/payouts",
  "COMMERCE_RECONCILE": "/commerce/reconcile",
  "COMMERCE_PAYMENTS_BY_REFERENCE_LINK": "/commerce/payments/:reference/link",
  "CRAFT_CATEGORIES": "/craft_categories",
  "CRAFT_CATEGORIES_CREATE": "/craft_categories/create",
  "CRAFT_CATEGORIES_BY_ID_EDIT": "/craft_categories/:id/edit",
  "CRAFT_CATEGORIES_BY_ID_STATUS": "/craft_categories/:id/status",
  "CRAFT_PRODUCTS": "/craft_products",
  "CRAFT_PRODUCTS_CREATE": "/craft_products/create",
  "CRAFT_PRODUCTS_BY_ID_EDIT": "/craft_products/:id/edit",
  "CRAFT_PRODUCTS_BY_ID_STATUS": "/craft_products/:id/status",
  "ROOT": "/",
  "SITE_EVENTS": "/site/events",
  "SITE_EVENTS_EDIT_NEW": "/site/events/edit/new",
  "SITE_EVENTS_EDIT_BY_ID": "/site/events/edit/:id",
  "SITE_EVENTS_BY_ID_TOGGLE": "/site/events/:id/toggle",
  "SITE_EVENTS_BY_ID_DELETE": "/site/events/:id/delete",
  "CONTENT_BANNERS": "/content/banners",
  "CONTENT_BANNERS_EDIT_NEW": "/content/banners/edit/new",
  "CONTENT_BANNERS_EDIT_BY_ID": "/content/banners/edit/:id",
  "CONTENT_BANNERS_BY_ID_TOGGLE": "/content/banners/:id/toggle",
  "CONTENT_BANNERS_BY_ID_DELETE": "/content/banners/:id/delete",
  "CONTENT_CRAFTS": "/content/crafts",
  "CONTENT_CRAFTS_EDIT_NEW": "/content/crafts/edit/new",
  "CONTENT_CRAFTS_EDIT_BY_ID": "/content/crafts/edit/:id",
  "CONTENT_CRAFTS_BY_ID_TOGGLE": "/content/crafts/:id/toggle",
  "CONTENT_CRAFTS_BY_ID_DELETE": "/content/crafts/:id/delete",
  "SITE_INBOX_ENQUIRIES": "/site/inbox/enquiries",
  "SITE_INBOX_ENQUIRIES_BY_ID_REVIEW": "/site/inbox/enquiries/:id/review",
  "SITE_INBOX_FEEDBACK": "/site/inbox/feedback",
  "SITE_INBOX_FEEDBACK_BY_ID_REVIEW": "/site/inbox/feedback/:id/review",
  "SITE_INBOX_SUBMISSIONS": "/site/inbox/submissions",
  "SITE_INBOX_SUBMISSIONS_BY_ID_REVIEW": "/site/inbox/submissions/:id/review",
  "SITE_INBOX_APPLICATIONS": "/site/inbox/applications",
  "SITE_INBOX_APPLICATIONS_BY_ID_REVIEW": "/site/inbox/applications/:id/review",
  "SITE_APPLICATIONS_BY_ID_SAMPLE": "/site/applications/:id/sample",
  "MEDIA": "/media",
  "MEDIA_BY_NAME_DELETE": "/media/:name/delete",
  "MYTESTROUTE": "/mytestroute",
  "SITE_NEWS": "/site/news",
  "SITE_NEWS_EDIT_NEW": "/site/news/edit/new",
  "SITE_NEWS_EDIT_BY_ID": "/site/news/edit/:id",
  "SITE_NEWS_BY_ID_TOGGLE": "/site/news/:id/toggle",
  "SITE_NEWS_BY_ID_DELETE": "/site/news/:id/delete",
  "SITE_OPPORTUNITIES": "/site/opportunities",
  "SITE_OPPORTUNITIES_EDIT_NEW": "/site/opportunities/edit/new",
  "SITE_OPPORTUNITIES_EDIT_BY_ID": "/site/opportunities/edit/:id",
  "SITE_OPPORTUNITIES_BY_ID_TOGGLE": "/site/opportunities/:id/toggle",
  "SITE_OPPORTUNITIES_BY_ID_DELETE": "/site/opportunities/:id/delete",
  "SITE_OPPORTUNITIES_BY_ID_APPLICATIONS_EXPORT": "/site/opportunities/:id/applications.xlsx",
  "PAGES": "/pages",
  "PAGES_BY_PAGE": "/pages/:page",
  "PAGES_BY_PAGE_SECTIONS_BY_KEY": "/pages/:page/sections/:key",
  "PAGES_BY_PAGE_IMAGE": "/pages/:page/image",
  "ABOUT_TEAM": "/pages/about/team",
  "SITE_SECTIONS": "/site/sections",
  "SITE_SECTIONS_BY_KEY": "/site/sections/:key",
  "SITE_PODCASTS": "/site/podcasts",
  "SITE_PODCASTS_EDIT_NEW": "/site/podcasts/edit/new",
  "SITE_PODCASTS_EDIT_BY_ID": "/site/podcasts/edit/:id",
  "SITE_PODCASTS_BY_ID_TOGGLE": "/site/podcasts/:id/toggle",
  "SITE_PODCASTS_BY_ID_DELETE": "/site/podcasts/:id/delete",
  "USERS": "/users",
  "USERS_BY_ID_STATUS": "/users/:id/status"
};

export const CALLBACK_ENDPOINTS = {
  "WEBHOOKS_BY_GATEWAY": "/webhooks/:gateway",
  "BY_REFERENCE": "/:reference"
};

// URL parameters are encoded before they reach fetch/Express route matching.
export function endpoint(template, params = {}) {
  if (typeof template !== 'string') throw new Error('Unknown API endpoint');
  return template.replace(/:([A-Za-z][A-Za-z0-9_]*)/g, (_, key) => {
    if (params[key] === undefined || params[key] === null || params[key] === '') throw new Error('Missing API parameter: ' + key);
    return encodeURIComponent(String(params[key]));
  });
}

// Stable UI resource IDs select actual endpoint constants; no duplicate URL strings.
export const ADMIN_RESOURCES = {
  catalog: {
    art_category: { list: ADMIN_ENDPOINTS.ART_CATEGORY, create: ADMIN_ENDPOINTS.ART_CATEGORY_CREATE, edit: ADMIN_ENDPOINTS.ART_CATEGORY_BY_ID_EDIT, status: ADMIN_ENDPOINTS.ART_CATEGORY_BY_ID_STATUS },
    art_products: { list: ADMIN_ENDPOINTS.ART_PRODUCTS, create: ADMIN_ENDPOINTS.ART_PRODUCTS_CREATE, edit: ADMIN_ENDPOINTS.ART_PRODUCTS_BY_ID_EDIT, status: ADMIN_ENDPOINTS.ART_PRODUCTS_BY_ID_STATUS },
    craft_categories: { list: ADMIN_ENDPOINTS.CRAFT_CATEGORIES, create: ADMIN_ENDPOINTS.CRAFT_CATEGORIES_CREATE, edit: ADMIN_ENDPOINTS.CRAFT_CATEGORIES_BY_ID_EDIT, status: ADMIN_ENDPOINTS.CRAFT_CATEGORIES_BY_ID_STATUS },
    craft_products: { list: ADMIN_ENDPOINTS.CRAFT_PRODUCTS, create: ADMIN_ENDPOINTS.CRAFT_PRODUCTS_CREATE, edit: ADMIN_ENDPOINTS.CRAFT_PRODUCTS_BY_ID_EDIT, status: ADMIN_ENDPOINTS.CRAFT_PRODUCTS_BY_ID_STATUS },
    artist_profiles: { list: ADMIN_ENDPOINTS.ARTIST_PROFILES, create: ADMIN_ENDPOINTS.ARTIST_PROFILES_CREATE, edit: ADMIN_ENDPOINTS.ARTIST_PROFILES_BY_ID_EDIT, status: ADMIN_ENDPOINTS.ARTIST_PROFILES_BY_ID_STATUS },
    artist_stories: { list: ADMIN_ENDPOINTS.ARTIST_STORIES, create: ADMIN_ENDPOINTS.ARTIST_STORIES_CREATE, edit: ADMIN_ENDPOINTS.ARTIST_STORIES_BY_ID_EDIT, status: ADMIN_ENDPOINTS.ARTIST_STORIES_BY_ID_STATUS },
  },
  content: {
    banners: { list: ADMIN_ENDPOINTS.CONTENT_BANNERS, edit: ADMIN_ENDPOINTS.CONTENT_BANNERS_EDIT_BY_ID, create: ADMIN_ENDPOINTS.CONTENT_BANNERS_EDIT_NEW, toggle: ADMIN_ENDPOINTS.CONTENT_BANNERS_BY_ID_TOGGLE, delete: ADMIN_ENDPOINTS.CONTENT_BANNERS_BY_ID_DELETE },
    crafts: { list: ADMIN_ENDPOINTS.CONTENT_CRAFTS, edit: ADMIN_ENDPOINTS.CONTENT_CRAFTS_EDIT_BY_ID, create: ADMIN_ENDPOINTS.CONTENT_CRAFTS_EDIT_NEW, toggle: ADMIN_ENDPOINTS.CONTENT_CRAFTS_BY_ID_TOGGLE, delete: ADMIN_ENDPOINTS.CONTENT_CRAFTS_BY_ID_DELETE },
  },
  site: {
    events: { list: ADMIN_ENDPOINTS.SITE_EVENTS, edit: ADMIN_ENDPOINTS.SITE_EVENTS_EDIT_BY_ID, create: ADMIN_ENDPOINTS.SITE_EVENTS_EDIT_NEW, toggle: ADMIN_ENDPOINTS.SITE_EVENTS_BY_ID_TOGGLE, delete: ADMIN_ENDPOINTS.SITE_EVENTS_BY_ID_DELETE },
    podcasts: { list: ADMIN_ENDPOINTS.SITE_PODCASTS, edit: ADMIN_ENDPOINTS.SITE_PODCASTS_EDIT_BY_ID, create: ADMIN_ENDPOINTS.SITE_PODCASTS_EDIT_NEW, toggle: ADMIN_ENDPOINTS.SITE_PODCASTS_BY_ID_TOGGLE, delete: ADMIN_ENDPOINTS.SITE_PODCASTS_BY_ID_DELETE },
    opportunities: { list: ADMIN_ENDPOINTS.SITE_OPPORTUNITIES, edit: ADMIN_ENDPOINTS.SITE_OPPORTUNITIES_EDIT_BY_ID, create: ADMIN_ENDPOINTS.SITE_OPPORTUNITIES_EDIT_NEW, toggle: ADMIN_ENDPOINTS.SITE_OPPORTUNITIES_BY_ID_TOGGLE, delete: ADMIN_ENDPOINTS.SITE_OPPORTUNITIES_BY_ID_DELETE },
    news: { list: ADMIN_ENDPOINTS.SITE_NEWS, edit: ADMIN_ENDPOINTS.SITE_NEWS_EDIT_BY_ID, create: ADMIN_ENDPOINTS.SITE_NEWS_EDIT_NEW, toggle: ADMIN_ENDPOINTS.SITE_NEWS_BY_ID_TOGGLE, delete: ADMIN_ENDPOINTS.SITE_NEWS_BY_ID_DELETE },
  },
  inbox: {
    enquiries: { list: ADMIN_ENDPOINTS.SITE_INBOX_ENQUIRIES, review: ADMIN_ENDPOINTS.SITE_INBOX_ENQUIRIES_BY_ID_REVIEW },
    feedback: { list: ADMIN_ENDPOINTS.SITE_INBOX_FEEDBACK, review: ADMIN_ENDPOINTS.SITE_INBOX_FEEDBACK_BY_ID_REVIEW },
    submissions: { list: ADMIN_ENDPOINTS.SITE_INBOX_SUBMISSIONS, review: ADMIN_ENDPOINTS.SITE_INBOX_SUBMISSIONS_BY_ID_REVIEW },
    applications: { list: ADMIN_ENDPOINTS.SITE_INBOX_APPLICATIONS, review: ADMIN_ENDPOINTS.SITE_INBOX_APPLICATIONS_BY_ID_REVIEW },
  },
};
export function resourceEndpoint(group, resource, action = 'list', params = {}) {
  const route = Object.hasOwn(ADMIN_RESOURCES, group) && Object.hasOwn(ADMIN_RESOURCES[group], resource) ? ADMIN_RESOURCES[group][resource][action] : null;
  if (!route) throw new Error('Unknown admin resource/action');
  return endpoint(route, params);
}

export const apiPaths = {
  public: APP_CONFIG.apiPrefix,
  admin: APP_CONFIG.apiPrefix + '/admin',
  paymentCallback: APP_CONFIG.apiPrefix + '/payments/callback',
};

export function createApiConfig(value = apiPaths.public) {
  const base = String(value || apiPaths.public).trim().replace(/\/+$/, '');
  if (!base || base.startsWith('//') || /[?#\\]/.test(base)) throw new Error('Invalid API base URL');
  if (!base.startsWith('/')) {
    const parsed = new URL(base);
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error('API base must use http(s) without credentials');
  }
  return { publicBaseUrl: base, adminBaseUrl: base + '/admin' };
}
export function defaultApiBase(settings = APP_CONFIG) {
  if (settings.apiMode === 'direct') return settings.backendOrigin.replace(/\/+$/, '') + settings.apiPrefix;
  if (settings.apiMode !== 'same-origin') throw new Error('Choose same-origin or direct API mode');
  return settings.apiPrefix;
}
const browserBase = import.meta.env?.VITE_API_BASE_URL || defaultApiBase();
export const apiConfig = createApiConfig(browserBase);
export const publicApiUrl = path => apiConfig.publicBaseUrl + path;
export const adminApiUrl = path => apiConfig.adminBaseUrl + path;
