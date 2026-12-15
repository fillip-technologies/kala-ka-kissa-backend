> Standalone setup (7 Dec 2026): backend/admin now runs from `D:\kala-ka-kissa-backend` with its own package/dependencies. Older `src/components/admin/...` examples mean paths relative to this backend root. Start with [README.md](./README.md) and [shared endpoint guide](./API_CONFIG_HI.md). Public frontend runs separately.

**New customer requests (14 Dec 2026):** selling, second-hand, artist booking, collaboration, dynamic types and per-submission reviews. [Frontend/API handover](./USER_REQUESTS_API_GUIDE.md). Backend admin sidebar: Customer Requests & Types.

# Frontend se backend API integration

API address ek jagah se change karne ke liye [central API configuration guide](./API_CONFIG_HI.md) padhein. Public/admin clients aur download links same config use karte hain.

Yeh document current source mein actual frontend calls explain karta hai. Backend ke saare available endpoints ki list [API_ENDPOINTS.md](./API_ENDPOINTS.md) mein hai. Available API aur frontend se called API ko alag samjhein.

## 1. Do API helpers

| Frontend | Helper | Prefix |
| --- | --- | --- |
| Public website | [src/services/api.js](../../services/api.js) | `/api` |
| Admin panel | [admin/react/api.js](./react/api.js) | `/api/admin` |

Public helper:

```js
api('/paintings');
// Actual request: GET /api/paintings
```

Admin helper:

```js
api('/craft_products/create', 'POST', form);
// Actual request: POST /api/admin/craft_products/create
```

Prefix helper lagata hai. Helper ko `api('/api/paintings')` dene par prefix do baar lag jayega.

Development mein Vite `/api` requests ko Express `localhost:3000` par proxy karta hai. Browser website/admin UI `localhost:5173` par kholta hai. Production mein Express built frontend serve kar sakta hai. Configuration: [vite.config.js](../../../vite.config.js), [server.js](./server.js).

## 2. Public website: main content reads

Yeh 11 GET calls [PublicDataProvider.jsx](../../context/PublicDataProvider.jsx) ke `resources` object mein hain. Provider data load karta hai, [buildPublicData](../../services/publicData.js) frontend ki required shape banata hai, aur components [usePublicData / useSection](../../context/usePublicData.js) se data lete hain.

| Frontend content | Actual endpoint | Backend route | Controller |
| --- | --- | --- | --- |
| Page text/images, navbar/footer content | `GET /api/site` | `publicRoutes.js` | `pageController.publicIndex` |
| Homepage banners | `GET /api/homepage/banners` | `publicRoutes.js` | `homeBannerController.publicIndex` |
| Homepage craft strip | `GET /api/homepage/crafts` | `publicRoutes.js` | `homeCraftController.publicIndex` |
| Shop Paintings | `GET /api/paintings` | `catalogRoutes.js` | `catalogController.paintings` |
| Shop Crafts | `GET /api/crafts` | `catalogRoutes.js` | `catalogController.crafts` |
| Artist Profiles | `GET /api/artists` | `catalogRoutes.js` | `catalogController.artists` |
| Stories of Artists | `GET /api/stories` | `catalogRoutes.js` | `catalogController.stories` |
| Exhibitions & Events | `GET /api/events` | `publicRoutes.js` | `eventController.publicIndex` |
| Street Podcasts | `GET /api/podcasts` | `publicRoutes.js` | `podcastController.publicIndex` |
| Artist Opportunities | `GET /api/opportunities` | `publicRoutes.js` | `opportunityController.publicIndex` |
| Art News | `GET /api/news` | `publicRoutes.js` | `newsController.publicIndex` |

Route/controller paths `src/components/admin/routes/` aur `controllers/` ke relative hain. Har controller matching model se read karta hai. Public lists published records return karti hain; admin list mein draft/inactive records bhi ho sakte hain.

### Shop Crafts ka actual flow

```text
PublicDataProvider resources.crafts = '/crafts'
    -> services/api.js: fetch('/api' + url)
    -> server.js: /api prefix
    -> routes/api.js
    -> routes/catalogRoutes.js
    -> catalogController.crafts()
    -> craftProductModel.listPublished()
    -> Prisma: CraftProduct + category + artist
    -> MySQL
    -> public JSON formatting
    -> PublicDataContext
    -> Crafts components
```

Har public page ke andar direct fetch likhi hui nahi milegi; main collections provider ek jagah load karta hai. Collection response ka format `{ data: [...] }` hai. `/api/site` ka data section keys/content ka object hai.

### Detail pages ka important difference

Backend mein `/api/paintings/:slug`, `/api/crafts/:slug`, `/api/artists/:slug`, `/api/stories/:slug` aur event/opportunity/news detail APIs available hain. Current public components detail records ko pehle se loaded collections ke helper methods se dhoondhte hain. In detail endpoints ko frontend direct fetch integration kehkar list nahi kiya gaya hai.

## 3. Public signup, login aur session

Calls [AuthProvider.jsx](../../context/AuthProvider.jsx) mein hain. Routes [authRoutes.js](./routes/authRoutes.js), controller [authController.js](./controllers/authController.js), model [userModel.js](./models/userModel.js).

| Feature | Method | Actual endpoint |
| --- | --- | --- |
| Signup | POST | `/api/auth/signup` |
| Login | POST | `/api/auth/login` |
| Logout | POST | `/api/auth/logout` |
| Current logged-in customer | GET | `/api/auth/me` |

Signup User table mein account banata hai. Buyer / art-lover account immediately APPROVED hota hai; artist aur organiser account PENDING rehta hai aur approval ke baad login milta hai. Login HTTP-only cookie issue karta hai. Frontend current user ko state mein rakhta hai; JWT frontend localStorage mein store nahi hota.

Public User account aur Admin/vendor account alag login flows hain. Public signup apne aap admin/vendor account nahi banata.

## 4. Public forms

| Feature | Endpoint | Frontend file | Backend controller/model |
| --- | --- | --- | --- |
| Enquiry | `POST /api/enquiries` | [EnquiryForm.jsx](../enquire/EnquiryForm.jsx) | enquiryController / enquiryModel |
| Submit an Opportunity | `POST /api/opportunity-submissions` | [SubmitOpportunityForm.jsx](../opportunities/submit-opportunity/SubmitOpportunityForm.jsx) | submissionController / submissionModel |
| Apply to an Opportunity | `POST /api/opportunities/:slug/applications` | [ApplyForm.jsx](../opportunities/artist-opportunities/detail/ApplyForm.jsx) | applicationController / applicationModel |

Enquiry normal JSON request bhejta hai. Submission/application files ke liye FormData use karte hain. FormData ka Content-Type browser ko set karne dein; helper boundary handle karta hai.

Submission review se pehle private/pending rehti hai. Approval listing publish karta hai. Organiser/applicant private contact fields public APIs mein expose nahi hote. Private work samples sirf protected admin download se milte hain.

## 5. Admin frontend integrations

Admin UI ka helper har path ke aage `/api/admin` lagata hai. Login check [AdminApp.jsx](./react/AdminApp.jsx) mein, field forms [react/pages](./react/pages/) mein hain.

Neeche API paths **`/api/admin` prefix ke baad** diye hain:

| Admin feature | API paths / actions | Frontend view |
| --- | --- | --- |
| Login/session/logout | `POST /login`, `GET /me`, `POST /logout` | Login.jsx, AdminApp.jsx |
| Dashboard | `GET /` | Dashboard.jsx |
| Catalog list | `GET /:module?page=1` | CatalogList.jsx |
| Catalog create | `GET /:module/create`, `POST /:module/create` | Module ka apna Form.jsx |
| Catalog edit | `GET /:module/:id/edit`, `POST /:module/:id/edit` | Module ka apna Form.jsx |
| Catalog active/draft | `POST /:module/:id/status` | CatalogList.jsx |
| Events/podcasts/opportunities/news list | `GET /site/:section` | SiteContent.jsx |
| Site record create/edit | `GET/POST /site/:section/edit/new`, `GET/POST /site/:section/edit/:id` | Event/Podcast/Opportunity/NewsForm.jsx |
| Site publish/delete | `POST /site/:section/:id/toggle`, `POST /site/:section/:id/delete` | SiteContent.jsx |
| Homepage banners/craft strip | `GET /content/:section`, `GET/POST /content/:section/edit/:id`, toggle/delete | Content.jsx, HomeBannerForm.jsx, HomeCraftForm.jsx |
| Page editor | `GET /pages/:page`, `POST /pages/:page/sections/:key` | PageContent.jsx |
| Page image upload | `POST /pages/:page/image` | PageContent.jsx |
| Advanced section editor | `GET /site/sections`, `POST /site/sections/:key` | SiteContent.jsx |
| Media list/upload | `GET /media`, `POST /media` | MediaLibrary.jsx |
| User approval | `GET /users`, `POST /users/:id/status` | Users.jsx |
| Enquiry/submission/application inbox | `GET /site/inbox/:kind`, `POST /site/inbox/:kind/:id/review` | SiteContent.jsx |
| Private application sample | `GET /site/applications/:id/sample` | SiteContent.jsx ka download link |
| Developer example | `GET /mytestroute?q=...&page=1` | MyPage.jsx |

`:module` explanation ke liye placeholder hai: `art_category`, `art_products`, `craft_categories`, `craft_products`, `artist_profiles`, `artist_stories`. Backend routes actually explicitly written hain.

`:section` site records ke liye `events`, `podcasts`, `opportunities`, `news`; homepage content ke liye `banners`, `crafts`. Homepage create mein `:id` ki value `new` hai. `:kind` inboxes ke liye `enquiries`, `submissions`, `applications` hai.

## 6. Artist access rules

- Artist/vendor ka product/story form uska own Artist Profile preselect karke lock karta hai.
- Backend modified/forged foreign Artist ID reject karta hai.
- Vendor apna ek Artist Profile create kar sakta hai; inactive profile bhi count hota hai.
- Simultaneous duplicate profile creation MySQL row lock/transaction se roki jaati hai.
- Superadmin sabhi artist profiles dekh sakta hai.
- Public product listing mein publication aur related category/artist checks hote hain.

Relevant code: [artistProfileModel.js](./models/artistProfileModel.js), [craftProductController.js](./controllers/craftProductController.js), [artistAccess.js](./utils/artistAccess.js).

## 7. Cart, checkout, payment aur order integration

`src/pages/Commerce.jsx` mein native address inputs aur cart/order views hain. `src/services/paymentCheckout.js` official hosted gateway checkout open karta hai. Backend confirmation separate server-to-server verification hai.

| Frontend | Actual endpoint |
| --- | --- |
| Checkout pincode | GET `/api/delivery/pincodes/:pincode` |
| Final price / availability | POST `/api/checkout/quote` |
| Place order | POST `/api/orders`, authenticated, `Idempotency-Key` header |
| Customer history/detail | GET `/api/orders`, GET `/api/orders/:id` |
| Cancel unpaid order | POST `/api/orders/:id/cancel` |
| Gateway choices | GET `/api/payment-gateways` |
| Payment start/retry | POST `/api/orders/:id/payment` |
| Customer Verify payment | POST `/api/payments/:reference/verify` |
| Admin/vendor orders | GET `/api/admin/commerce/orders` |
| Fulfillment | POST `/api/admin/commerce/items/:id/fulfill` |
| Inventory | GET `/api/admin/commerce/inventory`, POST `/api/admin/commerce/inventory/:type/:id` |
| Reports/CSV | GET `/api/admin/commerce/reports` |
| Payment/audit history | GET `/api/admin/commerce/payments`, GET `/api/admin/commerce/history` |
| Pricing preview | POST `/api/admin/commerce/preview` |
| Admin Verify | POST `/api/admin/commerce/payments/:reference/verify` |
| Superadmin settings | GET/PUT `/api/admin/commerce/settings` |
| Record completed payout | POST `/api/admin/commerce/payouts` |
| Reconciliation | POST `/api/admin/commerce/reconcile` |
| Recover lost provider order ID | POST `/api/admin/commerce/payments/:reference/link` |

Cart remains localStorage; prices/stock in checkout come from MySQL. Order/payment history is stored on the server. Public catalog prices include configured commission/GST. Quantity availability excludes reserved units. Art lover signup is immediately approved; artist/organiser approval remains.

Seven adapters are implemented with fixture tests; no live merchant payment has been certified. Gateway credentials, supported merchant kit profile, HTTPS callback and delivery service area must be configured before real use. Automatic bank payouts/refunds, courier booking and password reset are not included. Setup, financial semantics, exact JSON input and recovery flow: [COMMERCE_GUIDE_HI.md](./COMMERCE_GUIDE_HI.md).

## 8. Browser mein API kaise dekhein?

1. Website kholein.
2. F12 -> Network -> Fetch/XHR select karein.
3. Page refresh karein.
4. `/api/paintings` ya `/api/site` request kholein.
5. Headers mein URL/method, Payload mein submitted values aur Response mein JSON dekhein.
6. Form test karne par uski POST request dekhein.

Logged-out `/api/auth/me` ka 401 login required response ho sakta hai. Error diagnosis mein endpoint, method aur response message teenon dekhein. Secrets/cookies ko screenshots ya shared logs mein expose na karein.

## 9. Nayi integration add karne ka sequence

1. Backend model/query aur controller validation banayein.
2. Module route define karke public ya admin registry mein mount karein.
3. Frontend mein correct helper se request bhejein.
4. Loading, error aur empty states handle karein.
5. Data render karein; form save response verify karein.
6. Permission checks aur actual MySQL save/read test karein.

Poora beginner code pattern aur new field/module steps [SIMPLE_BACKEND_HI.md](./SIMPLE_BACKEND_HI.md) mein hain.
