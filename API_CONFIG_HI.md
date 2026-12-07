# Central endpoint constants — ek file, dono projects

Actual file: **D:\kala-ka-kissa-backend\shared\apiEndpoints.js**.

Frontend imports `@kala/api-contract`; backend routes/admin import this local shared module. Frontend package points to the sibling shared directory, so editing this file is the one source of truth. No API server secrets live here.

## Endpoint rename example

Find the existing property inside PUBLIC_ENDPOINTS and edit only its value:

```js
AUTH_LOGIN: '/auth/login',
// New company path example:
AUTH_LOGIN: '/auth/sign-in',
```

Do not add a duplicate property. Backend authRoutes.js uses PUBLIC_ENDPOINTS.AUTH_LOGIN; frontend AuthProvider.jsx calls post(PUBLIC_ENDPOINTS.AUTH_LOGIN, data). Public prefix /api is added by the server mount/client helper. Both therefore use /api/auth/sign-in after rebuild/restart. Old external clients and tests expecting the old URL need a coordinated API contract update or compatibility route.

ADMIN_ENDPOINTS contains all admin paths; CALLBACK_ENDPOINTS contains callback/webhook subpaths. IDs/slugs use `endpoint(template, { id: value })`. Generic admin tables use resourceEndpoint, which selects the same endpoint constants used in explicit routers. Browser page URLs such as /admin/login are UI routes, separate from API endpoint URLs.

## Host / domain / port

APP_CONFIG at top of the same file:

```js
apiPrefix: '/api',
apiMode: 'same-origin',
backendOrigin: 'http://localhost:3000',
websiteOrigin: 'http://localhost:5173',
adminOrigin: 'http://localhost:5174',
```

- Local backend port change: backendOrigin change; Node default port + both dev proxies follow it.
- Public/admin dev ports derive from websiteOrigin/adminOrigin.
- Production same-domain reverse proxy: keep apiMode='same-origin'. Browser API path /api resolves on its current domain.
- Separate API host: apiMode='direct', backendOrigin='https://api.artwise.com'. Both browser clients derive https://api.artwise.com/api from the same file.
- Root .env overrides (PORT, APP_ORIGIN, ADMIN_ORIGIN, VITE_API_BASE_URL, API_PROXY_TARGET) are optional. Non-empty override wins; keep local defaults empty to control everything from APP_CONFIG.
- PAYMENT_CALLBACK_ORIGIN is a separate public HTTPS provider callback host; real credentials stay in backend .env.

Restart/reload dev servers after changing constants. Production frontend/admin need rebuild/deployment; Node needs restart. Relative image URLs require proxy routing for /uploads, /admin-assets and /vendor; address settings do not rewrite stored database URLs. Different-site cookie rules also need correct deployment configuration.

## Share across company repos

Sibling development: frontend file dependency links ../kala-ka-kissa-backend/shared. `npm run contract:pack` packages shared code for versioned company distribution. Separate CI machines install the same released package version in both projects. Update and deploy both consumers for contract changes; a compiled browser bundle cannot automatically read future server source edits.

## Check / docs

Backend: `npm run test:unit -- endpointContract`, `npm run docs:api`, `npm run build`.
Frontend: `npm test`, `npm run build`.
[Full setup](./README.md), [generated endpoints](./API_ENDPOINTS.md).
