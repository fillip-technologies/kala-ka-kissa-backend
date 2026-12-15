# Customer requests — implementation / Git handover note

Date: 14 December 2026. Target: kala-ka-kissa-backend. Public frontend source was not changed.

## Delivered

- Existing buyer signup/purchase retained; buyer can submit per-item selling, booking, second-hand and brand requests.
- Each fresh submission starts PENDING; no blanket seller/vendor elevation or approval inheritance.
- Superadmin-managed types with stable codes/behavior snapshots; safe disable/rename.
- Owner-only history/detail/cancel; superadmin queue, type/date/category/status filters and per-request review/history.
- Backend admin sidebar: Customer Requests & Types; Requests / Request types tabs.
- 14 new endpoints in shared/apiEndpoints.js; 166 method mappings in generated API_ENDPOINTS.md.
- Two additive MySQL tables + four starter types; old migrations and existing rows preserved.
- Customer submissions are approval records. Auto-publication, buyer-to-vendor conversion, calendar-slot reservation and new payment/settlement flows are not performed. See the detailed API guide before building public screens.

## Validation

- Unit suite: **566 PASS, 0 failed, 0 skipped**.
- Full ordered regression: **8/8 stages PASS**, including existing registration/order/payment/inventory flows and fast/medium/slow journeys.
- New disposable-DB request flow: **12/12 groups PASS**, including concurrent same-key requests/reviews, ownership, second-hand, active-artist recheck, dynamic types, filters and upload cleanup.
- New controllers: **100% lines/branches/functions** in measured controller coverage.
- Broad backend coverage: **99.28% lines, 93.55% branches, 100% functions**, across 93 source files. Coverage is execution measurement, not correctness guarantee.
- Admin production build PASS; lint 0 errors, one existing Common.jsx Fast Refresh warning.
- Local migration applied after source/SQL backup; existing account/order/product counts preserved. Backend restarted. GET /api/request-types = 200 (4 active types), GET /admin/requests = 200; anonymous GET /api/requests = 401.

## Files / next developer

Start with [USER_REQUESTS_API_GUIDE.md](./USER_REQUESTS_API_GUIDE.md): methods, constants, exact request/response payloads, auth, image upload, idempotency, status/version transitions, filters, error codes and frontend reading map. [API_ENDPOINTS.md](./API_ENDPOINTS.md) is generated with npm run docs:api.

The current frontend has a separate src/admin/shared/apiEndpoints.js copy and src/admin UI. New backend constants/admin page do not magically update that copy. The frontend developer should import/version the shared contract or port additions deliberately; backend-built admin is available at http://localhost:3000/admin/requests.

Source/SQL recovery backup path is recorded locally in ignored outputs/request-backup-path.txt. Do not commit outputs, credentials, uploaded/private files or node_modules. No Git commit or push was performed. Suggested commit title: Add per-submission customer requests and admin approvals.
