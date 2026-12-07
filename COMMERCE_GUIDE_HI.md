> Standalone setup (7 Dec 2026): backend/admin now runs from `D:\kala-ka-kissa-backend` with its own package/dependencies. Older `src/components/admin/...` examples mean paths relative to this backend root. Start with [README.md](./README.md) and [shared endpoint guide](./API_CONFIG_HI.md). Public frontend runs separately.

# Order, inventory, payments aur accounting — beginner guide

Testing: [Step-by-step testing guide](./TESTING_GUIDE_HI.md) — `npm run test:unit` (all controllers), `npm run test:flow` (24-step roles journey), `npm run test:sequence` (complete ordered suite).

Yeh existing React + Express + Prisma + MySQL project ka commerce module hai. Public website ka existing design rakha gaya hai; cart/checkout/order screens aur admin commerce workspace add hua hai. Inputs apne JSX page mein directly likhe hain. Payment protocols mein signatures, encryption aur transactions zaroori hain; unko alag named files mein rakha hai.

## 1. Pehle yeh files padhein

| Kya samajhna hai | File |
| --- | --- |
| Customer cart, address aur Place order button | `src/pages/Commerce.jsx` |
| Frontend payment window/form | `src/services/paymentCheckout.js` |
| Order API URLs | `routes/orderRoutes.js` |
| Order request validation aur response | `controllers/orderController.js` |
| Quote, stock reservation, order save/cancel | `models/orderModel.js` |
| Payment controller | `controllers/paymentController.js` |
| Create/verify/reconcile payment flow | `payments/service.js` |
| Gateway-specific HTTP calls/signatures | `payments/razorpay.js`, `cashfree.js`, `paytm.js`, `payu.js`, `instamojo.js`, `ccavenue.js`, `billdesk.js` |
| Payment save aur stock ko sale banana | `models/paymentModel.js` |
| Pincode API | `routes/deliveryRoutes.js`, `controllers/deliveryController.js`, `models/deliveryModel.js` |
| Reports, fulfillment, inventory, ledger | `controllers/commerceAdminController.js`, `models/commerceAdminModel.js` |
| Global/vendor commission, GST, keys | `models/commerceSettingsModel.js` |
| Four price calculations | `utils/commercePricing.js` |
| Date filters in India time | `utils/commerceDates.js` |
| Database table definitions | `database/schema.prisma` |

Backend table structure Prisma schema mein hai. JavaScript model query/transaction chalata hai. Controller HTTP request aur response handle karta hai. React JSX screen/view hai; alag EJS view ki zaroorat nahi hai.

## 2. Senior developer ko kaise explain karein

“Customer cart se product IDs aur quantities aate hain. Server MySQL se current prices, commission, GST, stock aur pincode shipping padhta hai. Quote confirm hone par transaction products lock karke order aur item snapshots save karti hai aur stock reserve karti hai. Payment gateway se actual status, order reference, amount aur currency verify hone ke baad hi order paid hota hai aur physical stock deduct hota hai. Vendor APIs login account se scope hoti hain. Reports saved order prices se bante hain; later rate changes purane order ko nahi badalte.”

```text
Commerce.jsx → POST /api/checkout/quote
             → orderController.quote → orderModel.quote → MySQL

Place order  → POST /api/orders + Idempotency-Key
             → orderController.placeOrder → orderModel.place
             → Order + OrderItem + stock reservation + CommerceEntry

Pay          → POST /api/orders/:id/payment
             → paymentController.create → payments/service.startPayment
             → gateway.create → PaymentAttempt → hosted checkout

Verify       → paymentController.verify → payments/service.verifyPayment
             → gateway.verify (server-to-server request)
             → paymentModel.recordVerified
             → SUCCESS + stock sale, or FAILED/PENDING/ERROR/review
```

Browser cart amounts, payment success messages aur submitted vendor ID par bharosa nahi kiya jaata. Backend product prices dobara padhta hai. Customer ki ownership `kkk_user` aur vendor ki ownership `kkk_admin` HTTP-only cookie se milti hai.

## 3. First setup

1. Existing `.env`, database aur uploads preserve karein. Root se `npm install`, `npm run db:deploy`, `npm run db:generate` chalayein. Database reset nahi karna hai.
2. `.env` mein stable private `COMMERCE_SECRET_KEY` rakhein (minimum 32 characters). Local environment mein key generated hai. Is value ko source control/logs mein share na karein. Key badalne se saved credentials aur purane payment snapshots decrypt nahi honge.
3. `npm run dev` start karein. Website `http://localhost:5173`, admin `http://localhost:5173/admin` hai.
4. Superadmin → **Commerce settings** kholein. Commission, product GST, commission GST, inclusive/exclusive aur active GST case save karein. Defaults zero hain; screenshot ke 10%/12%/18% automatic statutory rates nahi hain.
5. Delivery mein serviceable pincodes add karein, ya actual service area ke mutabik all-India enable karein. Default shipping inclusive amount aur shipping GST set karein. Default delivery disabled hai; bina setup checkout serviceable claim nahi karega.
6. Gateway select karein, sandbox credentials save karein aur enable karein. Blank credential fields existing secrets preserve karte hain. Sandbox aur production secrets alag save hote hain. Configured badge successful merchant test ka proof nahi hai.
7. Public callback base URL `.env` mein `PAYMENT_CALLBACK_ORIGIN=https://your-api-host` set karein. Is host par `/api/payments/callback/...` server tak pahunchna chahiye. Localhost ko gateway server call nahi kar sakta; sandbox ke liye apna HTTPS tunnel/configured public environment use karein. Production mein HTTPS, `COOKIE_SECURE=true` aur actual website/admin origins ke `APP_ORIGIN`/`ADMIN_ORIGIN` required hain.
8. Sandbox merchant account se full successful, failed, cancelled aur delayed callback flows test karne ke baad production mode enable karein. Local contract fixtures mein real merchant network/payment test nahi hua hai.

Art lover signup `buyer` role par directly `APPROVED` hota hai. Artist/organiser approval workflow same hai. Migration existing pending buyers ko approve karti hai; rejected buyers ko approve nahi karti.

## 4. Pricing screenshot ka exact meaning

₹4,000 entered price, 10% commission, product GST 12%, commission GST 18%, ₹50 GST-inclusive shipping ka example:

| Case | Product selling | Final customer payment | Vendor payable | Commission | Commission GST |
| --- | ---: | ---: | ---: | ---: | ---: |
| Inclusive / GST commission only | 4,472 | 4,522 | 4,000 | 400 | 72 |
| Inclusive / GST product + commission | 4,448 | 4,498 | 3,976 | 400 | 72 |
| Exclusive / GST commission only | 4,952 | 5,002 | 4,480 | 400 | 72 |
| Exclusive / GST product + commission | 4,928 | 4,978 | 4,456 | 400 | 72 |

`commission = entered price × commission%`. `vendor payable = product selling − commission − commission GST`. Shipping alag courier allocation hai. Example inclusive commission-only case mein commission customer price mein add hoti hai; vendor ke ₹4,000 se doosri baar ₹400 nahi kaata jaata.

All calculations integer **paise** mein hote hain: ₹4,000 = 400000 paise. Quote/preview API money integers paise mein return karti hai. Saved order/payment Decimal values rupee strings, jaise `"4522.00"`, hoti hain. Frontend conversion ko mix na karein. Percent up to two decimal places supported hai; each line/unit par rounding hoti hai.

Four cards comparison hain; order par sirf settings wala active case apply hota hai. Superadmin vendor select karke rates/visibility override kar sakta hai. Product create/edit page mein “Preview selling price, GST & commission” button actual entered price use karta hai. Vendor GST/commission preview visibility backend enforce karta hai. Accounting history mein actual commission/net payable phir bhi available hai, jaisa requested tha.

Yeh supplied screenshot ki configurable valuation calculation hai. Legal GST classification, invoicing compliance, HSN, TCS, TDS aur other deductions implement nahi kiye gaye. Applicable rates aur accounting treatment company accountant se configure karayein.

## 5. Stock kaise kaam karta hai

- `stock` = physical units; `reserved_stock` = unpaid placed orders ke held units; available = physical − reserved.
- Order place par reserved units badhti hain. Physical stock tab tak deduct nahi hota.
- Verified paid order par physical aur reserved units deduct hote hain. `SALE` ledger entry per item sirf ek baar create hoti hai.
- Verified failure, unpaid cancellation ya expiry par reservation release hoti hai.
- Pending gateway/unknown network error ko failed nahi maana jaata. Verify button ya periodic reconciliation actual state poochti hai.
- Expired order ka late captured payment aaye to available stock recheck hota hai. Stock ho to sale recover hoti hai; nahi ho to `PAYMENT_REVIEW`/inventory `REVIEW`, dispatch blocked.
- Cancelled order ka late payment hamesha review mein rehta hai. Verify dobara karna cancelled order ko dispatchable nahi banata.
- Stock form reserved quantity se neeche physical stock save nahi kar sakta. Product edit aur Inventory adjustment dono same product row lock use karte hain.
- Transactions `ReadCommitted` + `SELECT ... FOR UPDATE` use karti hain. Concurrent last-unit checkout ka real MySQL test added hai.
- `Idempotency-Key` same checkout request ke retries ko same order return karwati hai; doosre payload ke saath reused key rejected hoti hai.

## 6. Database — kam tables

Existing `Order` reuse hua hai. Existing schema ke `UserAddress` aur `SupportTicket` tables is migration se materialize hue; checkout address directly Order JSON snapshot mein save hota hai. Four new commerce tables hain:

| Table | Purpose |
| --- | --- |
| `OrderItem` | Each vendor/product ka immutable financial snapshot aur fulfillment state |
| `PaymentAttempt` | Each gateway attempt, environment, provider IDs, status, method, bank reference, verification time aur encrypted credential snapshot |
| `CommerceEntry` | Stock opening/reserve/release/sale, settings changes, payment verification/errors aur payout history |
| `CommerceSettings` | Single settings row: global/vendor pricing, pincode rules aur encrypted gateway configuration |

Snapshot credentials purane attempt ko usi merchant profile se verify karti hain, even if current config rotate ho. Database encryption key ko preserve karna isliye zaroori hai. Database table mein credentials ciphertext hona backup ko public share karne ki permission nahi hai.

## 7. Admin aur vendor pages

| Browser page | Purpose |
| --- | --- |
| `/admin` | Existing catalog counts + today's latest orders |
| `/admin/commerce/orders` | Newest orders, delivery address, own items, processing/shipped/delivered updates |
| `/admin/commerce/inventory` | Physical, reserved, available stock; reason ke saath adjustments |
| `/admin/commerce/reports` | Orders/collection graphs, entered price, commission, fee GST, payable, recorded payouts/outstanding, CSV |
| `/admin/commerce/payments` | Gateway/environment, method, amount, references, success/fail/pending/error, Verify |
| `/admin/commerce/history` | Accounting, stock aur audit events |
| `/admin/commerce/preview` | Four GST/commission calculations |
| `/admin/commerce/settings` | Superadmin-only rates, vendor visibility, delivery aur gateway setup |

Date filters today, last 7 days, last 15 days, current calendar month aur custom inclusive dates hain. Internally end date ke next midnight tak exclusive UTC range banta hai; business day India timezone mein hai. Maximum custom range 366 days hai. Orders 30 seconds mein refresh hote hain aur newest first rehte hain. History pages paginated hain.

Vendor order/payment responses mein sirf uske item amounts hain. Shared multi-vendor payment ka displayed vendor amount **allocation** hai; full bank collection superadmin ko dikhta hai. Reports ke money totals sirf verified, stock-committed sales hain; order count mein unpaid/failed orders bhi count hote hain. Lifetime outstanding = earned vendor payable − recorded vendor payouts.

**Record payout bank transfer nahi karta.** Superadmin bank mein transfer complete karne ke baad reference/method/amount yahan record karta hai. Duplicate references double deduct nahi hote; outstanding se zyada payout record nahi ho sakta. Automatic split settlement, refunds/returns aur bank payout APIs included nahi hain. Paid order cancellation ko manual refund review message milta hai.

## 8. Public API — actual frontend integration

All URLs below start `/api`; authentication cookie automatically frontend API helper send karta hai.

| Method | Endpoint | Caller / purpose |
| --- | --- | --- |
| GET | `/delivery/pincodes/:pincode` | Checkout delivery check from configured service area |
| POST | `/checkout/quote` | Current cart totals, shipping, availability, quoteHash |
| POST | `/orders` | Place saved order; user login + Idempotency-Key required |
| GET | `/orders?page=1` | Customer's own order list |
| GET | `/orders/:id` | Customer's own saved order/items/payment history |
| POST | `/orders/:id/cancel` | Cancel own unpaid order and release stock |
| GET | `/payment-gateways` | Enabled/configured gateway names + environment only |
| POST | `/orders/:id/payment` | Create or return active attempt: `{gateway:"razorpay"}` |
| POST | `/payments/:reference/verify` | Verify own payment from merchant status API |

Example quote input:

```json
{"items":[{"id":"p-12","qty":1},{"id":"c-8","qty":2}],"pincode":"110001"}
```

Place input uses same items plus `address` and latest `quoteHash`. See `utils/orderInput.js` for required full_name/mobile/address_line1/city/state/pincode fields. Frontend creates a UUID `Idempotency-Key` and persists it with exact payload in sessionStorage. Changed quote returns 409; refresh delivery quote before retrying. Cart clears once order saved; payment retry is on `/orders/:id`.

Admin JSON endpoints start `/api/admin/commerce`: `GET orders`, `POST items/:id/fulfill`, `GET inventory`, `POST inventory/:type/:id`, `GET reports`, `GET payments`, `GET history`, `POST preview`. Settings GET/PUT, payout POST, reconcile POST and manual provider-order link POST are superadmin only. Vendor verification checks order ownership on backend. Full URL inventory: [API_ENDPOINTS.md](./API_ENDPOINTS.md).

## 9. Payment recovery aur callbacks

Payment attempt statuses: `CREATING` → `READY` → `PENDING`/`SUCCESS`/`FAILED`; uncertain transport/protocol response → `ERROR`. `ERROR` paid/failed ka proof nahi hai. Active uncertain attempt hone par naya attempt create nahi hota.

1. Customer ya vendor payment history mein **Verify** click karein. Server stored gateway profile se actual transaction fetch karta hai.
2. Periodic worker har minute pending attempts ke bounded batch verify karta hai, phir expired holds release karta hai. Superadmin **Reconcile pending payments** bhi chala sakta hai. Worker API process ke saath run hota hai; production mein process uptime/monitoring configure karein.
3. Gateway amount/currency/order mismatch par order paid mark nahi hota. Error history retain hoti hai. Verified success ko later pending/failed response downgrade nahi kar sakta.
4. Razorpay/Instamojo create-response lost ho aur provider order ID nahi bachi ho to merchant dashboard se matching order/payment-request ID dhoondhein. Superadmin Payments page ka **Link & verify** binding/amount checks chalata hai; ID paste karna alone success nahi banata.
5. Captured payment after stock release rechecks inventory. `PAYMENT_REVIEW` orders dispatch nahi hote. Duplicate successful attempts overpayment review create karte hain; stock twice deduct nahi hota. Refund/merchant settlement resolution outside this module record/process karein; automated refund API nahi hai.

Each hosted-return callback: `GET/POST /api/payments/callback/:reference`. Payload ke claimed status ko trust nahi kiya jaata; backend provider ko query karta hai. Is narrow route par browser origin check exempt hai. Remaining write APIs origin-protected hain.

Razorpay dashboard webhook: `/api/payments/callback/webhooks/razorpay`, `webhookSecret` required. Cashfree dashboard webhook: `/api/payments/callback/webhooks/cashfree`. JSON raw bytes preserve hain; supplied provider signatures validate hote hain. Other gateways per-attempt callback URL create call mein receive karte hain. Replay same verified success repeat-sale nahi karta.

Provider integration references:

- [Razorpay server integration](https://razorpay.com/docs/payments/server-integration/nodejs/integration-steps/): orders + captured status verification.
- [Cashfree checkout](https://www.cashfree.com/docs/payments/online/web/redirect), [order payment status](https://www.cashfree.com/docs/api-reference/payments/latest/payments/get-payments-for-an-order): session checkout, API version `2025-01-01`.
- [Paytm initiate transaction](https://www.paytmpayments.com/docs/api/initiate-transaction-api/), [transaction status](https://www.paytmpayments.com/docs/api/v3/transaction-status-api/): token + merchant checksum.
- [PayU hosted checkout](https://docs.payu.in/docs/prebuilt-checkout-page-integration), [hashing](https://docs.payu.in/docs/hashing-request-and-response): `_payment` + `verify_payment`.
- [Instamojo v1.1 request details](https://docs.instamojo.com/v1.1/reference/get-details-of-request): this adapter uses legacy API-key/auth-token merchant profile, not the newer OAuth profile. Confirm this profile is enabled on your account.
- [CCAvenue integration kit authored by provider](https://bhumiabhilekh.maharashtra.gov.in/SharedDrive/Resources/Books/CCAvenue_Integration%20_Ver_3_1.pdf): hosted encryption + orderStatusTracker. Validate against your current merchant kit and IP/API access configuration.
- [BillDesk authentication/endpoints](https://docs.billdesk.io/reference/authentications-and-endpoints), [Create order](https://docs.billdesk.io/reference/createorder), [retrieve transaction](https://docs.billdesk.io/reference/post-payments-v1_2-transactions-get): symmetric JOSE profile. Signing/encryption key format and merchant API version must match your issued kit.

Credentials alone are not evidence of production readiness. Merchant activation, sandbox access, HTTPS callbacks, provider IP/domain allowlists and your merchant-specific kit still need actual end-to-end validation. No live charge was made during this local implementation.

## 10. Naya admin page / controller / model / endpoint add karna

Example: aapko `vendorNotes` module banana hai. Input ko direct JSX mein likhein.

1. `database/schema.prisma` mein table/field add karein; `npm run db:migrate -- --name vendor_notes` local development par chalayein. Deployment par reviewed migration ke liye `npm run db:deploy` use karein.
2. `models/vendorNotesModel.js` mein `export default function vendorNotesModel()` banayein. Named methods `listForVendor`, `createForVendor` likhein. `where: { vendor_id: accountId }` backend se enforce karein.
3. `controllers/vendorNotesController.js` mein model instantiate karke `async index/store` likhein. Input validation → model call → JSON response; catch mein `next(error)`.
4. `routes/vendorNotesRoutes.js` mein `const controller = vendorNotesController(); router.get('/vendor-notes', controller.index); router.post('/vendor-notes', controller.store);` likhein.
5. `routes/admin.js` mein import + `router.use(vendorNotesRoutes)` **protect('admin') ke baad** register karein. Endpoint `/api/admin/vendor-notes` banega. Public route ho to `routes/api.js` mein register karein aur write par appropriate login/validation lagayein.
6. `react/pages/VendorNotes.jsx` mein native `<label>`, `<input name="note">`, `<form onSubmit>` likhein. `api('/vendor-notes', 'POST', {note})` controller ko call karega.
7. `react/AdminApp.jsx` mein `<Route path="vendor-notes" element={<VendorNotes/>}/>` add karein. Browser URL `/admin/vendor-notes` hoga.
8. `react/components/Layout.jsx` mein sidebar link `['Vendor notes','/vendor-notes']` add karein.
9. Owner/vendor isolation aur actual DB save/read verify karein. Money/stock operations ho to transaction aur idempotency test karein.

Public view route `src/App.jsx` aur public request helper `src/services/api.js` hai. Admin view route `react/AdminApp.jsx` aur helper `react/api.js` hai. Controller se data aata dikhta hai, lekin uska source model ki Prisma/MySQL query hai; model isliye alag rakha hai taaki HTTP aur data rules padhne/test karne mein clear rahen.

## 11. Backup aur verification

Changes se pehle source, env, uploads/private uploads aur MySQL SQL backup:

`outputs/private/commerce-before-2026-12-04T07-17-02-823Z`

`BACKUP_MANIFEST.json` mein SQL hash, 19 tables aur disposable database mein restore/row-count validation recorded hai. Latest original-backup path `outputs/commerce-backup-location.json` mein hai. Is directory ko public hosting/Git par upload na karein. Restore se pehle current source/database ka fresh backup lein, SQL ko pehle separate database mein validate karein aur matching source/env/uploads ko ek unit ki tarah restore karein. Purana pre-commerce database new commerce code ke saath mix na karein.

New migration: `database/migrations/20261204120000_commerce_orders_inventory/migration.sql`. Existing migration history rewrite/reset nahi ki gayi. Local MySQL par migration applied hai.

```powershell
npm run test:admin
npm run test:api
npm run test:commerce
npm run lint
npm run build
npx prisma validate
npx prisma migrate status
```

`test:commerce` local MySQL par **new disposable database** banata hai, migrations deploy karta hai, HTTP/model flows test karke sirf apna database remove karta hai. Existing DB URL se connection details padhta hai; existing project tables/data edit nahi karta. Concurrent last unit, duplicate checkout, forged prices, buyer isolation, captured/pending/mismatch, retry/late/cancelled recovery, vendor scopes, settings secrets, payout balance aur preview switches covered hain. Gateway tests fixture responses aur crypto contracts check karte hain; merchant network/live funds certify nahi karte.

`test:api` previous content/auth/catalog integration suite ko ab alag disposable MySQL database mein run karta hai; temporary rows/files aur test database clean hote hain. Tests ko production DB par na chalayein. Password reset, actual bank payouts, automated refunds/returns aur courier booking existing/new implementation ka part nahi hain.
