# Kala Ka Kissa — independent backend + admin panel

**Dashboard update (16 Dec 2026):** [Datewise dashboard guide](./DASHBOARD_GUIDE.md) — activity, pending work, serial references, vendor scope and verification commands.

**Current checkout (16 Dec 2026):** the maintained website and admin React source are in the sibling `../kala-ka-kissa` folder. Run this API with `npm run dev`, then run `npm run dev` in that frontend folder and open **http://localhost:5173/admin/**. The optional `npx vite` admin entry on port 5174 reuses that same source and requires the sibling checkout. Port 3000 serves the API only. Some older standalone setup instructions below refer to the former layout.

Blank-page fixes and current verification: [PAGE_CHECK_REPORT.md](./PAGE_CHECK_REPORT.md). Run `npm run test:pages` for the disposable-database browser regression (local MySQL, sibling frontend dependencies and Chrome required).

**New customer requests (14 Dec 2026):** selling, second-hand, artist booking, collaboration, dynamic types and per-submission reviews. [Frontend/API handover](./USER_REQUESTS_API_GUIDE.md). Backend admin sidebar: Customer Requests & Types.

Backend/admin ab standalone project hai. Public website separate `D:\kala-ka-kissa-main` mein hai. This folder has its own `package.json`, `package-lock.json`, `node_modules`, `.env`, Prisma schema/migrations, Express API, React admin UI and tests. Public website source is not required to run backend unit tests or build admin.

## Start here

Verified Node.js 26.14.0 + npm; local MySQL required for API/integration tests.

```powershell
Set-Location 'D:\kala-ka-kissa-backend'
npm ci
npm run db:generate
npm run dev
```

`npm run dev` runs only the backend API. Existing local `.env` is already preserved. On a fresh checkout only, copy `.env.example` to `.env` and set local MySQL credentials, JWT_SECRET and COMMERCE_SECRET_KEY. Create an empty local database before first migration. Fresh DB setup:

```powershell
npm run db:deploy
npm run db:seed
```

Existing company database: backup/review migrations before deploying; no reset required for the folder separation. Existing database data and encryption key are preserved. Seed is for initial content/superadmin setup; blank ADMIN_PASSWORD generates a password in the terminal. Do not publish secrets in reports.

| App | Default URL | Command |
| --- | --- | --- |
| API | http://localhost:3000/api | npm run dev |
| Admin with hot reload (needs API running) | http://localhost:5174/admin/login | npx vite |
| Built admin served by Express | http://localhost:3000/admin/login | npm run build, then npm start |
| Separate public website | http://localhost:5173 | npm run dev in frontend folder |

## ONE file for API endpoint paths and addresses

**Edit `shared/apiEndpoints.js`.** It contains:

```js
export const APP_CONFIG = {
  apiPrefix: '/api',
  apiMode: 'same-origin',
  backendOrigin: 'http://localhost:3000',
  websiteOrigin: 'http://localhost:5173',
  adminOrigin: 'http://localhost:5174',
};

// Examples from the full exported dictionaries:
PUBLIC_ENDPOINTS.AUTH_LOGIN       // '/auth/login'
PUBLIC_ENDPOINTS.ORDERS           // '/orders'
ADMIN_ENDPOINTS.LOGIN             // '/login'
ADMIN_ENDPOINTS.COMMERCE_ORDERS   // '/commerce/orders'
```

To rename login, edit only the AUTH_LOGIN value in that file. Actual Express router and public frontend both import it. HTTP methods/permissions remain explicit in route files. Parameterized paths use `endpoint(PUBLIC_ENDPOINTS.ORDERS_BY_ID, { id: 7 })`; URL parameters are encoded. Generic admin lists select constants through resourceEndpoint rather than duplicating URL strings.

152 registered HTTP methods use 124 unique path constants. API address changes belong in APP_CONFIG; environment values are optional deployment overrides. Leave local VITE_API_BASE_URL/API_PROXY_TARGET empty to use the central defaults. [Complete explanation](./API_CONFIG_HI.md).

## How the separate frontend shares this file

`shared/` is a small dependency-free npm package named `@kala/api-contract`. Frontend `package.json` uses:

```json
"@kala/api-contract": "file:../kala-ka-kissa-backend/shared"
```

In the supplied sibling-folder setup, npm links that package to this exact shared folder. There is no second copy of endpoint constants in frontend source. Backend imports its local shared file; frontend imports `@kala/api-contract`. Run npm install in frontend after first checkout or package-path changes. Changing constants in development requires servers to reload/restart; production requires new frontend/admin builds and deployment.

For separate machines/repos/CI, version this contract package and distribute it as a tarball or company npm package. `npm run contract:pack` creates a package under outputs; frontend can install that exact artifact instead of the sibling file dependency. Deploy both consumers using the same contract version. A browser cannot read a source file on another server at runtime.

## Folder map / request flow

```text
Frontend api(PUBLIC_ENDPOINTS.ORDERS)
 -> shared path + API prefix
 -> server.js -> routes/orderRoutes.js
 -> controllers/orderController.js
 -> models/orderModel.js -> Prisma -> MySQL -> JSON
```

| Folder | Responsibility |
| --- | --- |
| shared/apiEndpoints.js | Single endpoint/address contract; no secrets |
| routes/ | Explicit method, path constant, permission/upload middleware |
| controllers/ | Validation, model calls and JSON/error response |
| models/ | MySQL reads/writes, ownership, transactions, stock/payment rules |
| database/ | schema.prisma, migrations, seeds, vendor CLI |
| react/ | Independent React admin entry, pages, forms and sidebar |
| config/ | Prisma client, field definitions; apiConfig.js re-exports shared contract |
| middleware/, utils/ | Auth, origins, uploads, validators, pricing/dates |
| payments/ | Gateway adapters, independent verification and reconciliation |
| public/, uploads/, private-uploads/ | Defaults/public images and runtime/private attachments |
| tests/ | Unit + disposable local HTTP/MySQL flows and coverage |

Public buyer signup auto-approves. Public artist/organiser needs approval. Admin ID 1 is superadmin; other Admin rows are vendor accounts. Vendor has one own Artist Profile. Public User signup does not automatically create a vendor-panel account. Vendor CLI after seeding superadmin:

```powershell
# Set VENDOR_USERNAME, VENDOR_EMAIL, VENDOR_PASSWORD locally first.
node database/create_vendor.js
```

## Test / verify

```powershell
npm run test:unit
npm run test:sequence
npm run test:coverage
npm run test:coverage:all
npm run build
npm run test:startup
```

Unit tests need no running app DB/server; runner uses an unusable DB URL and controlled IO. Sequence creates and cleans its own local MySQL databases; database user needs CREATE/DROP rights. It includes registered buyer/vendor/admin journeys, content/uploads, real transaction rollback/concurrency, and full 24-step journeys under fast/medium/slow link simulation. test:startup is read-only and additionally needs the sibling frontend installed to test both dev proxies.

Gateway responses are fixtures in automated tests. Live merchant credentials/HTTPS callback validation are separate. Payout is an accounting record, not a bank transfer. 100% measured function coverage is not a correctness guarantee. `✔ rejects malformed` is a passing negative-test case; inspect fail count and exit code.

New shared contract checks verify actual router registration for all 152 methods, URL parameters, invalid resources and changing one login constant. Frontend own tests run from its folder with npm test.

## Company API handover

```text
Local base: http://localhost:3000/api
POST /api/auth/signup
POST /api/auth/login
GET  /api/paintings
POST /api/checkout/quote
POST /api/orders
GET  /api/orders
POST /api/orders/:id/payment
POST /api/payments/:reference/verify
POST /api/admin/login
```

Full generated list: [API_ENDPOINTS.md](./API_ENDPOINTS.md). Refresh after contract edits: `npm run docs:api`. Authentication uses HTTP-only cookies; clients include credentials; origins must be allowlisted. Do not give the actual .env as API documentation.

## Production / artwise.com

Use the same domain with reverse-proxy routing: `/api`, `/uploads`, `/admin-assets`, `/vendor`, `/admin` go to this Node service; other paths serve the separate frontend dist with SPA fallback. Public and admin builds are now independent. Same-origin apiMode keeps `/api`; frontend does not hardcode the domain. HTTPS: COOKIE_SECURE=true; production origins and PAYMENT_CALLBACK_ORIGIN must match the public HTTPS hosts. MySQL and JWT/encryption secrets stay in backend .env. Preserve COMMERCE_SECRET_KEY for existing encrypted data.

For direct browser API requests to an API subdomain, choose apiMode='direct' and set backendOrigin in the same shared file. Configure CORS/cookies/assets and provider webhooks accordingly. Environment overrides take precedence; restart Node and rebuild/deploy browser bundles after changes. Frontend VITE_ variables are public, so never store payment/database secrets there.

## Reading order

1. This README: independent setup and commands.
2. [API_CONFIG_HI.md](./API_CONFIG_HI.md): edit one endpoint/address file.
3. [API_ENDPOINTS.md](./API_ENDPOINTS.md): generated method/URL table.
4. [COMMERCE_GUIDE_HI.md](./COMMERCE_GUIDE_HI.md): accounting, GST, inventory and payments.
5. [TESTING_GUIDE_HI.md](./TESTING_GUIDE_HI.md): detailed scenarios; old src/components/admin examples now mean this backend root.
6. [SIMPLE_BACKEND_HI.md](./SIMPLE_BACKEND_HI.md): beginner controller/model/page examples.

Original admin directory was archived under the frontend project's outputs/private/backend-split-* backup, including its nested Git metadata. This new folder was not automatically pushed to GitHub. Runtime uploads, private samples, .env, node_modules and outputs are ignored. Keep runtime data and database backups separate from source control.
