> Standalone setup (7 Dec 2026): backend/admin now runs from `D:\kala-ka-kissa-backend` with its own package/dependencies. Older `src/components/admin/...` examples mean paths relative to this backend root. Start with [README.md](./README.md) and [shared endpoint guide](./API_CONFIG_HI.md). Public frontend runs separately.

**New customer requests (14 Dec 2026):** selling, second-hand, artist booking, collaboration, dynamic types and per-submission reviews. [Frontend/API handover](./USER_REQUESTS_API_GUIDE.md). Backend admin sidebar: Customer Requests & Types.

# Kala Ka Kissa: documentation yahan se padhein

Testing: [Step-by-step testing guide](./TESTING_GUIDE_HI.md) — `npm run test:unit` (all controllers), `npm run test:flow` (24-step roles journey), `npm run test:sequence` (complete ordered suite).

Yeh reading guide current local project ke liye hai. Public website React mein, backend Express/Node.js mein aur database MySQL hai. Prisma backend ko MySQL se connect karta hai.

## 1. Reading order

| Order | Documentation | Kya samajh aayega |
| --- | --- | --- |
| 0 | [Order / payments / inventory guide](./COMMERCE_GUIDE_HI.md) | Checkout, GST cases, stock, gateways, accounting aur setup. |
| 1 | [Frontend API integration](./FRONTEND_API_INTEGRATION_HI.md) | Frontend ki kaunsi feature kis actual API se connected hai; kya pending hai. |
| 2 | [Simple backend guide](./SIMPLE_BACKEND_HI.md) | Route/controller/model ka format, example aur har module ki files. |
| 3 | [API endpoint list](./API_ENDPOINTS.md) | Current backend endpoints, HTTP method aur route file. |
| 4 | [Developer handbook](./DEVELOPER_HANDBOOK_HI.md) | Page editors, original images/catalog, artist rules aur public content. |
| 5 | [Setup README](./README.md) | Local start, source layout aur check commands. |

API_ENDPOINTS.md backend mein available endpoints ki list hai. FRONTEND_API_INTEGRATION_HI.md frontend se actually called endpoints ki mapping hai. Har available backend endpoint direct frontend call nahi hota.

## 2. Project ka flow

```text
React page / form
    -> API helper se HTTP request
    -> Express route
    -> Controller: input validation aur response
    -> Model: database query
    -> Prisma
    -> MySQL
    -> JSON response
    -> React screen
```

| Naam | Zimmedari |
| --- | --- |
| View / JSX | Screen, labels, input fields, buttons aur form submit |
| Route | URL aur HTTP method ko controller method se connect karna |
| Controller | Request padhna, validate karna, model call aur JSON response |
| Model JS file | Database query, filters, ownership aur transaction |
| Prisma schema model | Table, column, relation aur default structure |

`schema.prisma` ka model aur `models/*Model.js` alag hain: pehla table definition hai; doosra us table par query chalata hai.

## 3. Sabse chhota real CRUD example

Art Category ko is order mein padhein:

1. [ArtCategoryForm.jsx](./react/pages/ArtCategoryForm.jsx): input aur submit.
2. [artCategoryRoutes.js](./routes/artCategoryRoutes.js): endpoint mapping.
3. [artCategoryController.js](./controllers/artCategoryController.js): create/edit/list handlers.
4. [artCategoryModel.js](./models/artCategoryModel.js): MySQL operations.

```text
Input name="category_name"
    -> FormData
    -> POST /api/admin/art_category/create
    -> controller.store()
    -> model.createForAccount(accountId, data)
    -> MySQL ArtCategory table
```

Controller ka `store()` naya record save karta hai. `update()` existing record change karta hai. Owner ID login se milti hai; browser form se trust nahi hoti.

## 4. Aapke sample wala example

- [MyPage.jsx](./react/pages/MyPage.jsx)
- [myRoutes.js](./routes/myRoutes.js)
- [myController.js](./controllers/myController.js)
- [myModel.js](./models/myModel.js)

Superadmin login ke baad `/admin/my-page` kholein. Search karne par `GET /api/admin/mytestroute?q=...&page=1` call hoti hai. Yeh existing users ko read karta hai aur safe columns return karta hai.

## 5. Naya page / field / endpoint

[Simple backend guide ke sections 2 aur 3](./SIMPLE_BACKEND_HI.md) follow karein. Database field add karne par schema/migration, JSX input aur controller ke store/update dono data objects update karne hote hain. Sirf display label badalne par migration nahi chahiye.

Admin browser route `react/AdminApp.jsx` mein aur sidebar link `react/components/Layout.jsx` mein add hota hai. Backend API route `routes/admin.js` ya `routes/api.js` se register hota hai.

## 6. Current scope

Content/catalog APIs, authentication, enquiries, opportunity submissions/applications aur admin management integrated hain.

Customer checkout, order placement, stock reservations, payment create/verify, admin/vendor reports aur dynamic GST/commission added hain. Seven gateway adapters ke contract tests hain; real merchant sandbox/production validation credentials ke saath baaki hai. Password reset, automatic bank payouts/refunds aur courier booking implemented nahi hain. Detail: [Commerce guide](./COMMERCE_GUIDE_HI.md).

Public frontend ka design JSX/CSS mein hai. Editable copy/images `/api/site` se aate hain; products aur other collections alag APIs se aati hain. Kuch interface labels code mein hain.

## 7. Senior developer ko explanation

“Frontend React hai. Express routes request ko controller tak bhejte hain. Controller validation karke named model method call karta hai. Model Prisma ke through MySQL query chalata hai. Response JSON mein aata hai aur React render karta hai. Public APIs `/api`, admin APIs `/api/admin` prefix use karti hain. Ownership aur login checks backend par enforce hote hain. Order server-side price snapshot aur stock reservation save karta hai; gateway verification ke baad sale commit hoti hai.”

## 8. Local verification

Project root se:

```powershell
npm run test:admin
npm run test:api
npm run test:commerce
npm run build
npx prisma validate
```

API integration tests local MySQL par apne temporary records/images banate aur remove karte hain. Production DB par tests na chalayein. Local verification aur hosted deployment alag hain.
