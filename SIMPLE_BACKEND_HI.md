> Standalone setup (7 Dec 2026): backend/admin now runs from `D:\kala-ka-kissa-backend` with its own package/dependencies. Older `src/components/admin/...` examples mean paths relative to this backend root. Start with [README.md](./README.md) and [shared endpoint guide](./API_CONFIG_HI.md). Public frontend runs separately.

# Company backend: code kaise padhein aur badlein

Routes, controllers aur models ko fresh replace kiya gaya hai. Saare 23 controllers aur 21 models ek hi `function name() { return { async method() {} }; }` format mein hain. Controller mein request/validation/response aur model mein database query hai. Fixed admin record forms ke inputs apni JSX files mein hain.

Is rewrite mein existing MySQL tables, data, uploads, public design aur API paths preserve hue hain. Nayi migration apply nahi hui. Previous source ka backup `C:/Users/Admin/Desktop/kala-ka-kissa-main/outputs/backend-before-fresh-2026-12-03T23-39-07-431Z` mein hai. Backup app ke runtime ka hissa nahi hai.

## 1. Sabse pehle in teen files ko padhein

1. `routes/myRoutes.js`
2. `controllers/myController.js`
3. `models/myModel.js`

Superadmin login ke baad `/admin/my-page` kholein. Uski view `react/pages/MyPage.jsx` hai. Yeh existing User table ko read/search karta hai; password aur token version expose nahi karta.

### Route: kaunsa URL, kaunsa function?

```js
import { Router } from 'express';
import { requireSuperadmin } from '../utils/ownership.js';
import myController from '../controllers/myController.js';

const router = Router();
const controller = myController();

router.get('/mytestroute', requireSuperadmin, controller.index);

export default router;
```

Final API URL `GET /api/admin/mytestroute` hai. Prefix `server.js` lagata hai. `routes/admin.js` login check ke baad module routes mount karta hai. Route mein function pass hota hai: `controller.index`; usse wahin call `controller.index()` nahi karna.

### Controller: request -> validation -> model -> JSON

```js
export default function myController() {
  const model = myModel();

  return {
    async index(req, res, next) {
      try {
        const search = text(req.query.q || '', 'search', 0, 191);
        const page = integer(req.query.page || 1, 'page', 1, 100000);

        const [data, total] = await Promise.all([
          model.listUsers(search, page),
          model.countUsers(search),
        ]);

        return res.status(200).json({
          success: true, count: data.length, total, page, data,
        });
      } catch (error) {
        return next(error);
      }
    },
  };
}
```

Imports actual file ke upar hain. `req.query` URL values, `req.params` route ID, aur `req.body` submitted form values hain. `res.json()` response bhejta hai. `next(error)` common JSON error handler tak failure pahunchata hai. Isliye controllers mein SQL errors/raw private data return nahi hote. Har handler ka apna try/catch hai; routes par async wrapper nahi lagana padta.

### Model: MySQL query aur uske filters

```js
export default function myModel() {
  return {
    async listUsers(search, page) {
      return db.user.findMany({
        where: {
          OR: [
            { name: { contains: search } },
            { email: { contains: search } },
          ],
        },
        select: { id: true, name: true, email: true, role: true, status: true },
        orderBy: { id: 'desc' },
        skip: (page - 1) * 10,
        take: 10,
      });
    },
    // countUsers() is also implemented in the actual file.
  };
}
```

`db` shared Prisma client hai: `config/db.js`. Prisma MySQL se connect hota hai; credentials backend-only root `.env` mein hain. `where` filter, `select` returned columns aur `skip/take` pagination hain. `Promise.all` independent read queries ko saath chalata hai. Page size limited hai.

## 2. Naya field kahan likhna hai?

Example: Craft Product mein `material_note` optional textarea.

1. `database/schema.prisma` ke CraftProduct model mein `material_note String? @db.Text` add karein.
2. Development DB backup ke baad API stop karke named migration aur Prisma generate karein:

```powershell
npm run db:migrate -- --name add_material_note
npm run db:generate
```

3. `react/pages/CraftProductForm.jsx` mein seedha label/input:

```jsx
<label htmlFor="material_note" className="form-label">Material note</label>
<textarea
  id="material_note"
  name="material_note"
  className="form-control"
  defaultValue={row?.material_note ?? ''}
/>
```

4. `craftProductController.js` ke **store aur update dono** data objects mein:

```js
material_note: check.text(req.body.material_note, 'Material note', true, 15000),
```

5. `config/catalogFields.js` mein metadata names aligned rakhein. Config UI/save generate nahi karti.
6. Public website par field dikhana ho to `utils/catalogPresentation.js` ke craftData response aur public JSX mein field add karein.
7. Create aur edit dono check karein. Migration reset prompt accept na karein. Production par reviewed SQL migration `npm run db:deploy` se apply hoti hai.

`name="material_note"` form ki key hai; `req.body.material_note` controller ki key hai; Prisma field bhi wahi hai. Sirf label badalna ho to JSX label badlein; migration nahi chahiye.

## 3. Poora naya admin module kaise banayein?

Sabse aasan complete CRUD reference **Art Category** hai:

- `routes/artCategoryRoutes.js`
- `controllers/artCategoryController.js`
- `models/artCategoryModel.js`
- `react/pages/ArtCategoryForm.jsx`

Naye module ke liye:

1. Prisma table define karein aur named development migration banayein.
2. Alag `yourModel.js` mein explicit `db.yourTable` queries likhein. Model ko req/res mat dein.
3. Alag `yourController.js` mein `index/create/store/edit/update/status` methods likhein. Har method apne inputs validate kare aur named model method call kare.
4. `yourRoutes.js` mein `const controller = yourController()` aur explicit GET/POST routes likhein.
5. `routes/admin.js` mein new router import karke `protect('admin')` ke baad, `adminError` se pehle mount karein.
6. Native inputs wali apni `YourForm.jsx` aur zarurat ho to list JSX banayein. Existing common tables optional hain; fixed form inputs apne page mein hi rahein.
7. `react/AdminApp.jsx` mein explicit list/create/edit browser routes add karein.
8. `react/components/Layout.jsx` mein sahi role block ke andar sidebar link add karein. Admin router ka basename `/admin` hai; menu link mein prefix dobara na lagayein.
9. Public endpoint chahiye to published-only handler aur route ko `routes/api.js` mein register karein. Admin write routes ko public mount na karein.

Static editable Terms/About jaise content page ke liye nayi database table nahi chahiye. `utils/pageDefinitions.js`, `database/defaults/pages.json`, `config/pageRegistry.js`, `pageModel.js`, `pageController.js` aur public React route dekhein.

## 4. Har module ka file map

Routes `routes/`, controllers `controllers/`, models `models/` aur admin inputs `react/pages/` mein hain.

| Module | Route | Controller | Model | Admin view |
| --- | --- | --- | --- | --- |
| Art Category | artCategoryRoutes | artCategoryController | artCategoryModel | ArtCategoryForm.jsx |
| Painting | artProductRoutes | artProductController | artProductModel | ArtProductForm.jsx |
| Craft Category | craftCategoryRoutes | craftCategoryController | craftCategoryModel | CraftCategoryForm.jsx |
| Craft Product | craftProductRoutes | craftProductController | craftProductModel | CraftProductForm.jsx |
| Artist Profile | artistProfileRoutes | artistProfileController | artistProfileModel | ArtistProfileForm.jsx |
| Artist Story | artistStoryRoutes | artistStoryController | artistStoryModel | ArtistStoryForm.jsx |
| Event | eventRoutes | eventController | eventModel | EventForm.jsx |
| Podcast | podcastRoutes | podcastController | podcastModel | PodcastForm.jsx |
| Opportunity | opportunityRoutes | opportunityController | opportunityModel | OpportunityForm.jsx |
| News | newsRoutes | newsController | newsModel | NewsForm.jsx |
| Homepage Banner | homeBannerRoutes | homeBannerController | homeBannerModel | HomeBannerForm.jsx |
| Homepage Craft | homeCraftRoutes | homeCraftController | homeCraftModel | HomeCraftForm.jsx |
| Admin login | adminAuthRoutes | adminAuthController | adminModel | Login.jsx |
| Public signup/login | authRoutes | authController | userModel | public Login/Signup |
| Users | userRoutes | userController | userModel | Users.jsx |
| Dashboard | dashboardRoutes | dashboardController | dashboardModel | Dashboard.jsx |
| Website page editor | pageRoutes | pageController | pageModel | PageContent.jsx |
| Media | mediaRoutes | mediaController | mediaModel | MediaLibrary.jsx |
| Enquiry | enquiryRoutes + inboxRoutes | enquiryController | enquiryModel | public Enquire + SiteInbox |
| Opportunity submission | submissionRoutes + inboxRoutes | submissionController | submissionModel | public Submit + SiteInbox |
| Application | applicationRoutes + inboxRoutes | applicationController | applicationModel | public Opportunity + SiteInbox |
| Sample | myRoutes | myController | myModel | MyPage.jsx |
| Public catalog | catalogRoutes | catalogController | Four catalog models | public listing/detail views |

JavaScript file names ke end mein `.js` hai. `routes/publicRoutes.js` events/podcasts/opportunities/news/homepage/site ke public GET handlers register karta hai. Saare endpoints [API_ENDPOINTS.md](./API_ENDPOINTS.md) mein route file ke saath listed hain.

## 5. Important rules code mein kahan hain?

- Vendor-owned model queries mein authenticated `accountId` filter hai. Owner browser form se nahi liya jaata.
- Profile create ki transaction aur MySQL row lock `artistProfileModel.js` mein hain. Vendor ka ek profile inactive hone par bhi duplicate create nahi hota.
- Own-artist dropdown aur submitted Artist ID checks product/story controllers ke create/edit/store/update methods mein seedhe dikhte hain. Superadmin all artists dekhta hai.
- Section defaults/shape ke pure functions `utils/pageDefinitions.js`/`sectionValidation.js` mein hain. Page database reads/saves `pageModel.js` mein hain.
- Submission approval/publication `submissionModel.review()` ki transaction mein hai. Contact fields public listing mein copy nahi hote.
- Uploaded work samples public uploads se alag hain; download admin/superadmin route se hota hai.
- `utils/catalogValidation.js` aur `siteValidation.js` ek value ko check karte hain. Image helpers file validation/storage karte hain. Yeh page/SQL table choose karne wale generic CRUD engines nahi hain.
- `models/index.js`, old query-option wrappers, `loadForm/saveRecord` dispatchers aur `catalogRelations` active backend se hata diye gaye hain.

## 6. Test aur handover

```powershell
npm run test:admin
npm run test:api
npm run build
npx prisma validate
```

API tests local MySQL mein apne uniquely named fixtures banate aur clean karte hain. Tests ko production DB par na chalayein. Commerce update mein dedicated orderController/orderModel/orderRoutes aur payment/delivery/admin-commerce modules add hue hain. MySQL migration deployed hai; database reset nahi hua. Flow aur new page example [COMMERCE_GUIDE_HI.md](./COMMERCE_GUIDE_HI.md) mein hai.
