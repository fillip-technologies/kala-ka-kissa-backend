# Customer requests — frontend handover / company implementation note

Added 14 December 2026. Backend source: `kala-ka-kissa-backend`. Existing routes -> default controller factory -> default model factory -> Prisma/MySQL pattern is retained. No existing endpoint URL, login role or order/payment contract was replaced.

## Business rules

1. Existing buyer signup stays immediately APPROVED; the buyer can purchase normally.
2. A logged-in customer can submit a selling, artist/craft-artist booking, second-hand sale, brand collaboration or admin-defined request.
3. **Every new submission is a separate PENDING row.** Previous approval never approves the next item, booking or collaboration. No blanket seller/vendor access is granted.
4. Superadmin (existing Admin ID 1) approves/rejects each pending row. Vendors cannot list/review these private customer requests. A customer can read only their own rows and cancel only a pending row.
5. A final request cannot be edited/re-approved. New details/resubmission means a new POST with a new Idempotency-Key; original decision/history stays intact.
6. Request types are dynamic. Admin can create/rename/disable them. Their permanent code cannot change; behavior kind cannot change after use. Each request keeps a type/category/artist-name snapshot.
7. Concurrent decisions: exactly one PENDING/version transition succeeds; another gets 409. Reviews store status, public note, actor and timestamp. Rejection note needs at least 10 characters.

**Scope:** this module is the per-submission approval workflow. An approved SELL/SECOND_HAND request is an approval record, not an automatically published ArtProduct/CraftProduct. It does not create an Admin/vendor account, bypass catalog ownership, reserve artist calendar slots, charge booking fees, or move money. Existing product publishing, checkout, vendor commissions and payment verification remain their existing flows. Operations can complete listing/booking arrangements after review. A future customer-owned marketplace catalog/payment module must map seller ownership and settlements explicitly; do not publish customer stock under an unrelated vendor ID. Frontend should display “request approved”, not “product live” or “booking paid”.

## Where the new code is

| File | Purpose |
| --- | --- |
| `shared/apiEndpoints.js` | Existing shared contract; new PUBLIC_ENDPOINTS / ADMIN_ENDPOINTS constants |
| `routes/userRequestRoutes.js` | Customer session, rate limit, upload + own-request endpoints |
| `routes/requestAdminRoutes.js` | Superadmin-only type management and review |
| `controllers/requestTypeController.js` | Type list/create/edit JSON responses |
| `controllers/userRequestController.js` | Submit/upload/list/detail/cancel/review handlers |
| `models/requestTypeModel.js` | Type persistence; locks before used-kind edits |
| `models/userRequestModel.js` | Owner scoping, validation/lookups, snapshots, idempotency, transactional review |
| `utils/requestValidation.js` | Explicit fields, kind-specific payloads, IST date/category filters |
| `config/requestFields.js` | Allowed behavior/status names and default type descriptions |
| `database/migrations/20261214070000_user_requests/migration.sql` | Two new tables and four default types; no old data reset |
| `react/pages/RequestManagement.jsx` | Backend admin Requests / Request types tabs |

Admin sidebar: **User Management -> Customer Requests & Types**. Built backend admin: `/admin/requests`. This screen belongs to the backend admin build. The current separate frontend repository has its own `src/admin` copy; that copy is not modified by this backend change. To expose the new screen there, the frontend developer must port the sidebar/route/page (or route `/admin` to the backend-built admin).

## Endpoints and authorization

Base locally: `http://localhost:3000/api`. Frontend dev proxy can use same-origin `/api`. Use existing HTTP-only login cookies (`credentials: 'include'`); a customer cookie is not an admin cookie. Existing write-origin guard applies. Browser JSON writes need Content-Type: application/json; FormData must let the browser set its own boundary.

| Method | Public/customer path | Access |
| --- | --- | --- |
| GET | `/api/request-types` | Public: active types only |
| GET | `/api/requests/options` | Logged-in approved User: active category/artist options |
| POST | `/api/requests/images` | Logged-in User: artwork image upload |
| POST | `/api/requests` | Logged-in User: new submission / same-key retry |
| GET | `/api/requests` | Logged-in User: own history |
| GET | `/api/requests/:id` | Owner only |
| POST | `/api/requests/:id/cancel` | Owner, PENDING + matching version only |

| Method | Admin path | Access |
| --- | --- | --- |
| GET | `/api/admin/request-types` | Superadmin: active and disabled types + available kinds |
| POST | `/api/admin/request-types` | Superadmin: create type |
| PUT | `/api/admin/request-types/:id` | Superadmin: edit type |
| GET | `/api/admin/requests/options` | Superadmin: category/artist filter options |
| GET | `/api/admin/requests` | Superadmin: filtered queue/history |
| GET | `/api/admin/requests/:id` | Superadmin: private detail/history |
| POST | `/api/admin/requests/:id/review` | Superadmin: individual approve/reject |

Constants: `PUBLIC_ENDPOINTS.REQUEST_TYPES`, `REQUEST_OPTIONS`, `REQUEST_IMAGES`, `REQUESTS`, `REQUEST_BY_ID`, `REQUEST_CANCEL`; admin equivalents plus `REQUEST_TYPE_BY_ID` and `REQUEST_REVIEW`. Build parameterized URLs with existing `endpoint(template, { id })`.

**Integration warning:** current frontend `src/admin/shared/apiEndpoints.js` is a separate physical copy; it will not receive backend additions automatically. Import/package the backend shared contract (`@kala/api-contract`) or deliberately sync its new constants as part of frontend implementation. Do not assume editing the backend automatically changes a copied browser file. No existing frontend copy was overwritten by this work.

## Suggested frontend sequence

1. Existing signup/login. Buyer signup payload uses `role: "buyer"` and `agree: true`; signup approval and request approval are separate concepts.
2. GET request-types; display returned type names/descriptions. Select type by its returned ID/code; do not hardcode database IDs. Default codes: `sell-artwork`, `book-artist`, `second-hand`, `brand-collaboration`.
3. GET requests/options. Response: `{ categories: { painting: [{id,category_name}], craft: [...] }, artists: [{id,artist_name,work_type}] }`. The artist chooser includes active artists and craft artists; use profile ID as artistId.
4. For artwork images, POST requests/images with FormData field **images**, 1–6 JPEG/PNG/WebP files, maximum 5 MB each. MIME/filename alone does not bypass file-signature validation. Response: `{ images: ["/uploads/<uuid>.png"] }`. These are public artwork files: do not upload identity documents/private agreements. Abandoned successful uploads are runtime media, not auto-deleted by request cancellation.
5. Submit JSON with one of the payloads below. Generate `Idempotency-Key: crypto.randomUUID()` once per submission attempt. Retry the SAME payload/key after a lost response. A deliberately new request gets a new key. The key is optional for compatibility, but strongly recommended.
6. Show returned row.reference/status/version. Build own history + detail; show review notes and cancellation only while PENDING. Preserve version from the latest row for review/cancel calls.
7. Admin uses the queue filters and approves/rejects with that row's current version. A 409 means refresh before deciding again.

## Payloads

Common required fields: `typeId`, `title` (3–191 chars), `message` (10–5000), `consent: true`, `categoryKind` (`painting`, `craft`, `other`). Never send/trust userId, status, reviews, version or actorId on create; owner/status are server-controlled. `categoryId` is mandatory for SELL/SECOND_HAND and must match an active category of that kind; `other` must have no categoryId. Non-selling kinds may optionally provide a category.

### Sell one painting/craft

```json
{
  "typeId": 1,
  "title": "My original landscape painting",
  "message": "Please review this original work for sale.",
  "consent": true,
  "categoryKind": "painting",
  "categoryId": 3,
  "price": "4000.00",
  "quantity": 1,
  "condition": "NEW",
  "material": "Acrylic on canvas",
  "size": "20 x 30 inches",
  "images": ["/uploads/11111111-1111-4111-8111-111111111111.jpg"]
}
```

Price is the entered proposal price, 0.01–999999.99, max two decimals. Quantity 1–1000 (default 1). condition is NEW or HANDMADE. Optional material/size max 191 chars. Image URLs must be UUID upload URLs returned by the artwork uploader; arbitrary/private/executable URLs rejected. Artist selection is not accepted for sell/second-hand requests.

### Second-hand painting/craft

Use the same sale fields with the second-hand typeId, condition **USED_GOOD / USED_FAIR / RESTORED**, and required `ownershipNote` (10–2000 chars):

```json
{
  "typeId": 3,
  "title": "Pre-owned handmade vase",
  "message": "I would like to sell my pre-owned craft item.",
  "consent": true,
  "categoryKind": "craft",
  "categoryId": 2,
  "price": "2500.00",
  "quantity": 1,
  "condition": "USED_GOOD",
  "ownershipNote": "Purchased from the maker at an exhibition in 2021.",
  "images": ["/uploads/11111111-1111-4111-8111-111111111111.jpg"]
}
```

### Book artist / craft artist

```json
{
  "typeId": 2,
  "title": "Craft workshop booking",
  "message": "Please arrange a two-hour pottery workshop.",
  "consent": true,
  "categoryKind": "craft",
  "categoryId": 2,
  "artistId": 5,
  "scheduledDate": "2027-01-20",
  "location": "Delhi community hall",
  "duration": "2 hours"
}
```

Date is YYYY-MM-DD, today or future in India time. At approval the backend checks date and artist active status again. This is an approval request; no booking charge or conflict-free calendar-slot reservation is implied.

### Brand collaboration / admin-defined type

```json
{
  "typeId": 4,
  "title": "Brand exhibition collaboration",
  "message": "We would like to discuss a new creative collaboration.",
  "consent": true,
  "categoryKind": "other",
  "brandName": "Example Brand",
  "proposal": "A joint campaign showcasing local craft artists.",
  "website": "https://brand.example.com"
}
```

brandName/proposal required for COLLABORATION; website optional http/https. Optional artistId links an active artist. OTHER behavior needs only the common fields. Admin-defined types choose one of SELL, BOOK_ARTIST, SECOND_HAND, COLLABORATION, OTHER; the chosen kind selects these validations.

## Response shapes

Creation returns 201 (same-key retry 200):

```json
{
  "message": "Request submitted for individual review",
  "existing": false,
  "row": {
    "id": 18,
    "reference": "KKK-REQ-<uuid>",
    "userId": 7,
    "typeId": 1,
    "typeSnapshot": { "code": "sell-artwork", "name": "Sell painting / craft", "kind": "SELL" },
    "status": "PENDING",
    "version": 0,
    "reviews": []
  }
}
```

Row also contains title/message/categoryKind/categoryId/artistId/payload/createdAt/updatedAt. Payload contains only validated kind-specific fields + categoryName/artistName snapshots. Internal requestHash/clientKey never returned. Admin rows additionally include safe customer `user: { id, name, email, role }`; no password/session data.

GET list: `{ rows, total, page, limit: 10 }`, newest ID first. GET detail: `{ row }`. Own detail returns 404 for another customer's ID, not their private data.

### Admin review

```http
POST /api/admin/requests/18/review
Content-Type: application/json
```

```json
{ "status": "APPROVED", "version": 0, "note": "Approved this submitted artwork." }
```

For REJECTED, note must be at least 10 chars. Customer sees this note; don't put internal/private admin remarks in it. Response `{ message, row }`, row version becomes 1 and reviews gets `{status,note,actorKind:"admin",actorId:1,at}`. Repeated/old-version/final-state decisions get 409.

Cancellation: `POST /api/requests/18/cancel` with `{ "version": 0 }`. Only the owner and only PENDING; status CANCELLED and an owner audit entry is stored.

### Admin request type

POST `/api/admin/request-types`; PUT `/api/admin/request-types/:id` uses the same body:

```json
{ "code": "exhibition-partner", "name": "Exhibition partnership", "kind": "COLLABORATION", "description": "Propose a new partnership.", "active": true }
```

code: lowercase letters/numbers/hyphens, max 80; name 2–120; description max 1000; active must be JSON boolean. Disable accepts no new submissions but preserves existing rows/reviews. Code/kind mutation restrictions return 409. Duplicate code returns 409. No destructive delete endpoint.

## Filters / dates / pagination

Both own/admin GET request lists accept:

```text
?typeId=3&status=PENDING&categoryKind=craft&categoryId=2&page=1
?from=2026-12-01&to=2026-12-14
?period=today
?period=week
?period=15days
?period=month
```

No date filter = all history. Custom from+to are both required, inclusive India calendar days, max 366 days. categoryId requires categoryKind painting/craft; category IDs alone are ambiguous. Invalid filters return 422. User-sent userId/vendorId do not override the authenticated owner. Final-state history remains queryable.

## Status/error handling

| Status | Meaning |
| --- | --- |
| 200 / 201 | Read/decision success / new record or upload |
| 400 / 413 | Bad image signature / upload limits |
| 401 | Login missing/expired/revoked |
| 403 | Wrong origin or vendor attempting superadmin-only request management |
| 404 | Unknown type/request or another owner's private request |
| 409 | Duplicate code/key mismatch, disabled type, changed version/final decision, unavailable artist/past booking at approval |
| 422 | Missing/invalid fields, categories, dates, review note or version |
| 429 | Too many submissions/uploads (30 per IP / 15 min shared upload+submit limiter) |

## Install / test / deploy / Git note

```powershell
npm ci
npm run db:generate
npm run db:deploy
npm run test:unit
npm run test:requests
npm run test:sequence
npm run test:coverage
npm run build
npm run docs:api
npm run dev
```

Run from backend root. Stop the API before db:generate on Windows to avoid Prisma DLL locking. Migration creates RequestType/UserRequest and seeds the four defaults; no old migration rewrite/reset and no existing role/data update. Local applied migration preserved existing user/admin/order/painting/craft counts.

`test:requests` uses a NEW owned disposable MySQL DB and 12 HTTP scenario groups: real signup/login, dynamic types, raster upload, duplicate concurrent submission, cross-user/vendor protection, conflicting reviews, repeated fresh sales, second-hand, booking availability, collaboration, disabled types/cancellation and date/category filters. Sequence now has 8 stages. All payment provider checks remain fixtures, no real money movement.

For code review/Git: commit source, additive migration, shared constants/inventory, API docs, admin page and tests. Do not commit .env, node_modules, outputs, uploaded/private files or database backups. Suggested commit title: `Add per-submission customer requests and admin approvals`. No Git push was performed by this implementation.

Public frontend to build next: request-type chooser, kind-specific forms/upload, own history/detail/cancel, status/review-note display. Admin management UI is already in the backend admin build. Keep existing buying/order flow unchanged and use fresh keys for each new submission.
