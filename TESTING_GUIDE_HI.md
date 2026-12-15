> Standalone setup (7 Dec 2026): backend/admin now runs from `D:\kala-ka-kissa-backend` with its own package/dependencies. Older `src/components/admin/...` examples mean paths relative to this backend root. Start with [README.md](./README.md) and [shared endpoint guide](./API_CONFIG_HI.md). Public frontend runs separately.

# Testing guide — customer, vendor aur superadmin

Project root: `C:\Users\Admin\Desktop\kala-ka-kissa-main`.

Is suite mein **27 controllers, 26 real models**, authentication/upload middleware, pricing/validation/gateway contract tests aur real HTTP/MySQL journeys hain. Test code `src/components/admin/tests/` mein hai. Production controllers, models, routes aur database schema is testing work mein change nahi hue hain.

## 1. Sabse pehle kya run karna hai?

PowerShell mein project root par aayein:

```powershell
Set-Location 'C:\Users\Admin\Desktop\kala-ka-kissa-main'
node --version
npm install
```

Yeh commands **Node.js 26.14.0** par verify hue hain. Controller mocks Node ke built-in test runner ka experimental module-mocking feature use karte hain; runner required flag khud add karta hai. `ExperimentalWarning: Module mocking...` warning expected hai; fail count aur exit code dekhein. Older Node versions ko is suite ke liye verified na samjhein. New test framework/dependency install nahi ki gayi. [Node test/mocking documentation](https://nodejs.org/api/test.html#mockmodulespecifier-options).

### A. Sirf unit tests — MySQL/server/gateway ke bina

```powershell
npm run test:unit
```

`npm test` aur `npm run test:admin` bhi isi complete unit suite ke aliases hain. Current verified result: **512 passed, 0 failed, 0 skipped**. Counts naye tests ke saath badh sakte hain.

### B. Customer → vendor → admin ka full sequence

Local MySQL running ho aur root `.env` mein valid local `DATABASE_URL` ho. Database user ko test database **CREATE/DROP** permission chahiye. Prisma client generated hona chahiye:

```powershell
npm run db:generate
npm run test:sequence
```

**`npm run dev` start karna required nahi hai.** Integration suite apna temporary HTTP server aur naya database banati hai. Running development server ke saath bhi alag port/database par chal sakti hai.

Sequence fail hote hi aage ke stages ruk jaate hain. Console ke saath result `outputs/tests/sequence-latest.json` mein save hota hai.

## 2. Unit aur integration mein difference

| Test type | Kya check hota hai | Kya use hota hai |
| --- | --- | --- |
| Unit | Controller validation, real model methods/state transitions, payment service, middleware, response mappers aur utilities | Controllers ke model mocks; model tests mein actual model code + mocked Prisma boundary; external IO controlled |
| Gateway contract | Provider response parsing, signatures, checkout URL rules, crypto | Fixed fixture responses; real merchant network nahi |
| HTTP integration | Actual registered routes, validation middleware, cookies, passwords, ownership, DB persistence | Local temporary HTTP listener + MySQL database |
| Browser/manual | Actual screen, navigation, form interaction aur provider-hosted checkout | Neeche diya manual checklist + configured sandbox merchant account |

Unit PASS ka matlab actual MySQL transaction ya live payment automatically verified nahi hai. Isliye sequence mein separate HTTP/database stages hain. Browser interaction tests automate nahi kiye gaye; manual checklist alag hai.

## 3. Har module alag kaise run karein?

```powershell
npm run test:unit -- auth
npm run test:unit -- catalog
npm run test:unit -- content
npm run test:unit -- inbox
npm run test:unit -- orders
npm run test:unit -- payments
npm run test:unit -- commerce
npm run test:unit -- models
npm run test:unit -- security
npm run test:unit -- authValidation
npm run test:unit -- paymentService
npm run test:unit -- gatewayTransport
npm run test:unit -- network
npm run test:unit -- uploads
npm run test:unit -- uploadMiddleware
npm run test:unit -- validators
npm run test:unit -- presentation
npm run test:unit -- modelFilesystem
```

`--` ke baad module name npm se runner ko pass hota hai. Module commands independently run ho sakti hain; pehle registration/create chala kar state banane ki zaroorat nahi. Unit fixtures har process mein fresh hoti hain.

| Module | Controllers covered | Main checks |
| --- | --- | --- |
| `auth` | `authController`, `adminAuthController`, `userController` | Buyer/artist registration status, password hash, invalid login, approval/rejection, safe profile, HTTP-only cookie, logout |
| `catalog` | `artCategoryController`, `craftCategoryController`, `artProductController`, `craftProductController`, `artistProfileController`, `artistStoryController`, `catalogController` | CRUD/status, vendor scoping, one profile, own artist preselection, duplicate SKU, retained images, public prices/available stock |
| `content` | `eventController`, `podcastController`, `opportunityController`, `newsController`, `homeBannerController`, `homeCraftController`, `pageController`, `mediaController`, `dashboardController`, `myController` | Create/edit/delete/publication, required images, date/slug/link validation, page-section ownership, media, counts, search |
| `inbox` | `enquiryController`, `submissionController`, `applicationController` | Consent, reference privacy, pending submission, review, closed/external opportunity, private sample, inbox pagination |
| `orders` | `orderController`, `deliveryController` | Server quote input, forged price ignored, Idempotency-Key, buyer-owned list/detail/cancel, stock conflict, pincode result |
| `payments` | `paymentController` | Own payment verification, vendor permission, provider verification on callback, server JSON/browser redirect, webhook lookup, timeout forwarding |
| `commerce` | `commerceAdminController` | IST filters, stock/status validation, GST preview switches, public gateway secrecy, CSV formula escaping, settings/payout actor |

Remaining core tests (all included in `test:unit`) cover ownership helpers, validators, original image hashes, page/public data, India dates, all four supplied GST cases, secret encryption and **all seven gateway adapters**.

`tests/test-plan.js` maps every controller to its unit file. `controllerInventory.test.js` detects a new controller without an assigned test group. This is a coverage-inventory guard, not a claim that every possible input/branch is covered.

## 4. Full sequence ke seven stages

| Stage | Console heading | Kya verify hota hai |
| --- | --- | --- |
| 01 | All unit/contract tests | All controller groups + existing utility/gateway tests; no MySQL |
| 02 | Customer → vendor → admin HTTP journey | Neeche ke 24 numbered business steps; real login/cookies/vendor CLI/order/payment/report flow |
| 03 | Content/catalog/uploads/approvals API regression | Categories, painting/craft/story, events, podcasts, news, homepage, enquiries, submissions, applications, images aur permissions |
| 04 | Concurrent stock and delayed payment recovery | Last-unit race, multi-vendor snapshots, rate changes, forced SQL rollback, repeated captured callbacks, partial-cart reservation rollback, expired payment after stock exhaustion, concurrent payout balance, exact IST midnight |
| 05 | Fast network journey | Fresh accounts + all 24 business steps; throttled API link; lost order/payment response then retry |
| 06 | Medium network journey | Naya database/accounts; same 24 steps; slower upload/download/latency |
| 07 | Slow network journey | Naya database/accounts; same 24 steps; slow link par duplicate prevention/history/payment verification |

Alag integration stage run karne ke commands:

```powershell
npm run test:flow
npm run test:api
npm run test:commerce
```

`test:api` ka wrapper naya database migrate karke fixture superadmin seed karta hai. Internal `site-api.integration.js` ko direct run na karein; woh app database ke against execution refuse karta hai.

## 5. Customer/vendor/admin — actual 24-step order

`npm run test:flow` is table ko order mein execute karta hai. Ek flow ke steps ko randomly skip nahi karna: later steps earlier login/category/product/order par depend hain. Independent checks ke liye module unit commands use karein.

| Step | Role / operation | Expected result |
| --- | --- | --- |
| 01 | Fixture superadmin login + `/api/admin/me` | Valid admin cookie; logged-out `/me` = 401 |
| 02 | Vendor CLI with short password | Process exits 1; account create nahi hota |
| 03 | Vendor CLI create A/B; repeat A | Two hashed vendor accounts; repeat duplicate nahi banata |
| 04 | Vendor wrong/right password | Wrong = 401, valid vendor session; settings = 403 |
| 05 | Buyer registration A/B; duplicate email | Buyer APPROVED immediately; duplicate = 409 |
| 06 | Buyer login + safe `/api/auth/me` | Wrong = 401; valid cookie; password response mein nahi |
| 07 | Artist signup → login blocked → superadmin approval | PENDING login = 403; vendor cannot approve; approved login works |
| 08 | Vendor artist profile with multipart images | One profile saved; second create screen = 409 |
| 09 | Artist dropdown | Vendor own artist locked; superadmin all; other vendor empty |
| 10 | Vendor category + painting create | Own record saved; forged artist = 403; foreign edit = 404 |
| 11 | Admin GST/commission/delivery/test gateway config | Credentials response mein nahi; ₹4,000 entered price → ₹4,472 product selling |
| 12 | Vendor inventory and foreign access | Own available stock; forged vendor filter empty; foreign adjustment = 404 |
| 13 | Pincode + quote | Allowed pincode true; other false; final quote ₹4,522 incl. ₹50 shipping |
| 14 | Buyer order + duplicate Idempotency-Key | Same order ID; stock reserve sirf once; anonymous create = 401 |
| 15 | Customer/vendor history | Own order visible; other buyer = 404; other vendor empty; stock below reserved = 409 |
| 16 | Payment create + pending verification | Payment PENDING; physical stock deduct nahi hota |
| 17 | Other buyer/vendor verifies payment | 404; no unauthorized verification |
| 18 | Captured payment verified twice | SUCCESS; one stock sale, one SALE ledger entry |
| 19 | Payment history | UPI/reference visible; vendor ₹4,472 own allocation, admin ₹4,522 full payment; no encrypted secrets |
| 20 | Vendor ship → deliver | Own item advances; foreign vendor = 404; customer sees DELIVERED |
| 21 | Date-wise reports | Today/week/15days/month/custom: commission ₹400, fee GST ₹72, vendor payable ₹4,000 |
| 22 | Admin payout record twice | One deduction; outstanding ₹3,000; vendor audit history contains payout |
| 23 | Buyer unpaid cancellation | Reservation released; paid order cannot use unpaid cancel (409) |
| 24 | Origin protection, user rejection, logout | Untrusted origin = 403; rejected user session = 401; logged-out role `/me` = 401 |

**Vendor registration ka current meaning:** vendor account `Admin` table mein existing `database/create_vendor.js` CLI se banta hai. Public `/api/vendor/signup` route available nahi hai. Public “Artist” registration `User` table ka account hai; approval usse automatically vendor-panel account nahi banata. Tests existing behavior ko verify karte hain; missing public vendor signup ko implemented claim nahi karte.

Payout step accounting record-only hai. Actual bank transfer nahi hota. Payment fixture provider sirf test process mein replace hota hai; production service mein fake success endpoint nahi add kiya gaya.

## 6. Database aur files ka safety behavior

- Unit runner intentionally unusable database URL child process ko deta hai; missing mock bhi app database tak nahi pahunch sakta. New controller tests ka DB proxy unexpected access immediately block karta hai. Gateway calls fixtures hain.
- Integration helpers root `.env` se **local MySQL connection details** read karte hain; original database ke tables migrate/reset nahi karte.
- Role/content databases ka name `kkk_test_roles_<timestamp>_<random>` / `kkk_test_content_<timestamp>_<random>` hota hai. Commerce regression ka existing disposable prefix `kkk_commerce_test_<timestamp>` hai.
- Migrations fresh test database par deploy hoti hain. Fixture secrets/accounts same process/child environment mein hote hain; `.env` rewrite nahi hoti.
- Completion/failure ke `finally` block mein own DB cleanup hota hai. Role-flow uploads sirf fixture DB mein recorded UUID paths se delete hote hain. Existing uploads preserve hote hain.
- Force-kill, power loss ya MySQL shutdown hone par cleanup complete na ho sake to console/report ka **exact generated test database name** inspect karein. App database ko cleanup target na banayein.
- Credentials, cookies aur actual `.env` ko shared test evidence mein paste na karein. Normal summary JSON files mein passwords/API keys/session cookies nahi likhe jaate.

## 7. Coverage aur report kaise dekhein?

```powershell
npm run test:coverage
npm run test:coverage:all
Get-Content outputs/tests/coverage/summary.json
Get-Content outputs/tests/sequence-latest.json
Get-Content outputs/tests/roles-latest.json
```

| Report | Meaning |
| --- | --- |
| `outputs/tests/unit-latest.json` | Complete unit run status/time |
| `outputs/tests/unit-auth-latest.json` (etc.) | Individual module result |
| `outputs/tests/roles-latest.json` | 24 numbered steps, PASS/FAIL |
| `outputs/tests/sequence-latest.json` | Seven pipeline stages; stops after first failure |
| `outputs/tests/coverage-latest.json` | Coverage run status + aggregate metrics |
| `outputs/tests/coverage/summary.json` | Actual controller-level and aggregate line/function/branch numbers |
| `outputs/tests/coverage/lcov.info` | Controller LCOV input for coverage viewer/CI |
| `outputs/tests/coverage-all-latest.json` | Broader backend coverage run PASS/FAIL |
| `outputs/tests/coverage-all/summary.json` | 87 real source files: per-file, per-scope aur weighted aggregate metrics |
| `outputs/tests/coverage-all/*.info` | Separate controller/model/gateway/service/middleware/utility LCOV files |
| `outputs/tests/roles-network-fast-latest.json` (medium/slow bhi) | Har network profile ke 24 steps, actual byte counts, injected response losses aur timing |
| `outputs/tests/network-latest.json` | Standalone all-profile network pipeline summary |

Controller-only baseline **86.42% lines / 56.76% branches / 98.98% functions** thi. Updated measured controller coverage **98.45% / 91.61% / 100%** hai. `test:coverage` minimum **95% lines, 90% branches, 100% functions** enforce karta hai; threshold miss hone par command fail hoti hai.

`test:coverage:all` broader backend ko separate scopes mein measure karta hai. **Real models ko mocked module se replace karke coverage claim nahi hoti**: model scope actual model modules + Prisma boundary mocks use karta hai. Har source file inventory mein honi chahiye; missing file ya overlapping denominator par runner fail hota hai. Config, routes, seed/CLI, migrations, test files, React aur dependencies is measured coverage scope mein nahi hain; routes/CLI/migrations real integration stages mein execute hote hain.

26 models ki measured coverage **100% lines / 96.28% branches / 100% functions** hai. Percent execution coverage hai, correctness/accuracy guarantee nahi. Defensive/unreachable guards aur untested branches LCOV mein visible rehte hain. 100% lines ko 100% possible conditions na samjhein. No coverage-ignore comments ya production logic deletion se number badhaya gaya hai.

Coverage commands separate hain; seven-stage sequence business behavior check karta hai. `tests/run-tests.js` failure par nonzero exit code preserve karta hai. Latest JSON mein timestamp dekhein. Output `outputs/` ignored folder mein hai; dated CI artifacts mein preserve kar sakte hain. Readable result snapshot: [TEST_REPORT_HI.md](./TEST_REPORT_HI.md).

## 8. Test code beginner ko kaise samajhna hai?

Start with `tests/unit/orders.test.js`:

1. `mockModel('orderModel', orders)` real DB model ki jagah controlled test object deta hai.
2. Production `orderController()` unchanged import hota hai.
3. `invoke(controller.placeOrder, {...})` fake req/res deta hai aur `next(error)` capture karta hai.
4. `assert.equal(result.status, 201)` successful response verify karta hai.
5. `orders.place.mock.calls[0].arguments` verify karta hai ki authenticated buyer ID, normalized cart aur correct key model tak gaye.

Example mein client `user_id:99` bhejne par expected saved owner authenticated ID `7` hai. Agar developer accidentally `req.body.user_id` use karega to test fail hoga. Isi tarah invalid SKU/status/consent/foreign owner ke tests unwanted writes ko catch karte hain.

Unit tests mein response mocks sirf test setup hain; production frontend input builder nahi hain. Production screen fields native JSX mein hi hain. Test file ke `test('controllerName: behavior...', async () => {...})` title mein scenario directly likha hai.

## 9. Naya controller add karne ka test sequence

1. Relevant `tests/unit/<module>.test.js` mein controller ke success case likhein.
2. Invalid input, missing row, foreign owner aur model failure ke relevant cases add karein. Real logic ko test karein, sirf “function exists” ko nahi.
3. `tests/test-plan.js` mein controller name add karein. New group ho to matching `<group>.test.js` banayein; runner group list automatically read karta hai.
4. Database/business flow change ho to `flows/roles.integration.js` ya separate disposable-DB regression mein actual HTTP/DB assertion add karein.
5. `npm run test:unit -- <group>` → `npm run test:coverage` → `npm run test:coverage:all` → `npm run test:sequence` run karein.
6. PR mein commands, pass/fail, permission/financial behavior aur actual coverage scope mention karein. Live merchant test hua ho tabhi live validation claim karein.

## 10. Manual browser checklist — automate hue tests se alag

1. `npm run dev` start karke buyer, vendor A, vendor B aur superadmin ko separate browser profiles/incognito sessions mein check karein. Same browser profile mein vendor A/B same cookie overwrite karenge.
2. Buyer signup → login → painting/craft add → cart quantity → address/pincode → final quote → place order → own order detail/history.
3. Vendor A login → artist own selected → single profile rule → product price/stock → current order → shipping/tracking → delivery → payment history/report.
4. Vendor B par Vendor A records na dikhein. Copied order/edit URL bhi deny/empty hona chahiye.
5. Superadmin → rates/GST preview visibility → gateway sandbox setup → all vendor orders/payments → date filters → CSV → payout **record**/outstanding.
6. Actual sandbox merchant hosted checkout mein success, failure, close-window aur late return test karein. Callback HTTPS routing aur provider dashboard result ko local payment/order history se compare karein.
7. Payment verify repeat karne par sale/stock double deduct na ho. Captured-but-review order dispatchable na ho. Browser success text alone par paid status na bane.

Live merchant credentials, HTTPS callback host, courier booking aur real bank transfer tests is automated suite mein nahi hain. No live payment is made by `test:sequence`.

## 11. Common errors

| Error / symptom | Kya karein |
| --- | --- |
| Unknown module | Runner ke printed allowed group names check karein; filename `tests/unit/<group>.test.js` se group milta hai |
| `mock.module` / experimental flag error | Documented Node version aur npm runner use karein; controller test ko flag ke bina direct run na karein |
| `ECONNREFUSED ...3306` | Local MySQL start karein; port/DATABASE_URL check karein. Unit tests phir bhi alag run kar sakte hain |
| `CREATE/DROP DATABASE denied` | Local test DB user ko required permission dilaayein; production DB credentials use karke workaround na karein |
| Prisma client/schema mismatch | `npm install`, `npm run db:generate`; test wrapper migrations apne DB mein apply karega |
| Direct legacy API test refused | `npm run test:api` use karein |
| `EACCES` localhost in managed tooling | Environment ko local MySQL/listener access chahiye; restricted runner permissions check karein |
| FAIL assertion / nonzero exit | Printed controller/step name se start karein; expected/actual compare karein; success mark karke test skip na karein |
| Rate limit 429 during manual retries | Login limiter window wait karein; automated fresh listener separate limiter state rakhta hai |
| Test report old lag raha hai | JSON `startedAt` / `finishedAt` / `completedAt` dekhein; failed setup se pehle ka latest report current success proof nahi hai |

Business flow detail: [COMMERCE_GUIDE_HI.md](./COMMERCE_GUIDE_HI.md). URL inventory: [API_ENDPOINTS.md](./API_ENDPOINTS.md).


## 12. Slow / medium / fast internet test

```powershell
npm run test:network
npm run test:network -- fast
npm run test:network -- medium
npm run test:network -- slow
```

| Profile | One-way added latency | Upload cap | Download cap |
| --- | --- | --- | --- |
| Fast | 5 ms | 2,500,000 bytes/s = 20 Mbps | 6,250,000 bytes/s = 50 Mbps |
| Medium | 50 ms | 125,000 bytes/s = 1 Mbps | 500,000 bytes/s = 4 Mbps |
| Slow | 150 ms | 16,000 bytes/s = 0.128 Mbps | 64,000 bytes/s = 0.512 Mbps |

Latency request aur response dono directions mein add hoti hai; minimum added round trip 10/100/300 ms hai. Helper real HTTP requests ke upload/download bytes par delays lagata hai, including multipart files. Har profile naya database, CLI se vendors, public API se dummy customers/artist, login, approval, product, order, payment, history, reports aur logout **24/24 sequence mein** chalata hai. CLI process khud network throttle nahi hota; customer/vendor/admin HTTP calls throttle hote hain.

Order POST aur payment-initiation POST mein server commit ke **baad** response deliberately drop hota hai. Client same Idempotency-Key se retry karta hai; expected same order/payment, one reservation, one provider order, one sale. Profile report mein exactly 2 injected lost responses required hain. 24 se kam steps execute hone par report PASS nahi ban sakti.

`unit/network.test.js` mein virtual-clock timing/byte accounting, offline rejection aur abort-before/during-delay bhi test hain. `gatewayTransport` provider timeout, oversized/invalid response aur HTTP errors check karta hai. `paymentService` malformed amount/currency/provider binding, invalid signature, incomplete checkout, secret rotation aur reconciliation failure check karta hai.

Yeh repeatable **client-to-API link simulation** hai, actual ISP/public internet/browser rendering speed benchmark nahi. All seven gateways ke adapters fixture responses use karte hain; live merchant account/sandbox hosted-checkout validation manual checklist ka hissa hai.

## 13. Deep model tests ka reading order

1. `helpers/controllerTest.js`: unexpected DB access blocked; controlled model/Prisma mocks.
2. `unit/models.test.js`: actual 26 model factories; fixture/reset; success, missing data, owner isolation, validation, state transitions, idempotency aur financial calculations.
3. `unit/paymentService.test.js`: actual service + controlled provider/model boundary. Paid status browser text se accept nahi hota.
4. `commerce.integration.js`: actual MySQL transaction/row locks; deliberately failed ledger write ke baad stock/payment/order rollback; same callback concurrent repeat; no oversell/double payout.
5. `flows/roles.integration.js`: actual Express routes, middleware, password hashing, cookies aur persisted history; registrations se logout tak ordered assertions.
6. `helpers/networkProfiles.js`: network link emulator; `unit/network.test.js` us emulator ki deterministic checks.
7. `coverage-backend.js`: source scopes isolated kyun hain aur LCOV summary ka denominator kaise banta hai.

Model-unit mocks actual database rollback ya SQL correctness ka proof nahi hain; uske liye stage 04 real MySQL regression zaroor run karein. Naya model add karne par uski actual exported methods ke unit tests aur relevant business flow add karein; source-inventory coverage command missing module ko report karega.


## Customer request approvals (14 Dec 2026)

Run `npm run test:requests` for the new disposable-DB HTTP flow, `npm run test:unit -- userRequests` for controller tests and `npm run test:unit -- userRequestModels` for model tests. `test:sequence` now has stage 08 for these requests. API/field rules and admin UI: [USER_REQUESTS_API_GUIDE.md](./USER_REQUESTS_API_GUIDE.md). Older counts in this guide are historical snapshots; read current generated reports for latest counts.
