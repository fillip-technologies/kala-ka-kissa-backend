> Standalone setup (7 Dec 2026): backend/admin now runs from `D:\kala-ka-kissa-backend` with its own package/dependencies. Older `src/components/admin/...` examples mean paths relative to this backend root. Start with [README.md](./README.md) and [shared endpoint guide](./API_CONFIG_HI.md). Public frontend runs separately.

**Current source format:** routes/controllers/models were freshly replaced. Read [SIMPLE_BACKEND_HI.md](./SIMPLE_BACKEND_HI.md) first; it is the authoritative guide for current method names, error handling and new modules. [API_ENDPOINTS.md](./API_ENDPOINTS.md) lists all current routes. Earlier feature/import notes below remain useful.

Commerce update (4 Dec 2026): checkout, inventory, dynamic GST/commission, payments verification aur vendor reporting ke current setup/limits ke liye [Commerce guide](./COMMERCE_GUIDE_HI.md) padhein. Gateway live merchant validation abhi credentials ke saath karni hai.

# Kala Ka Kissa: code kaise kaam karta hai

Backend ka naya seedha format pehle [SIMPLE_BACKEND_HI.md](./SIMPLE_BACKEND_HI.md) mein padhein. Usmein aapka myRoutes/myController example aur har module ki current files hain.

Yeh guide naye developer ke liye hai. Project root se commands chalayein. Public website ka design JSX/CSS mein hai; editable content MySQL mein hai. Existing database, `.env` aur images ko reset/delete karne ki zarurat nahi hai.

## 1. Sabse pehle yeh files padhein

| File | Kya karta hai |
| --- | --- |
| `src/main.jsx` | `/admin` par admin entry aur baaki URLs par public entry load karta hai. |
| `src/publicEntry.jsx` | Public React, Router, Auth, Cart aur data providers start karta hai. |
| `src/App.jsx` | Public page URL ko React component se jodta hai. |
| `src/context/PublicDataProvider.jsx` | Public APIs se content load karta hai. Failure par Retry dikhata hai. |
| `src/context/usePublicData.js` | `usePublicData()` se lists; `useSection()` se page copy/images milte hain. |
| `src/services/publicData.js` | API response ko existing cards/filters/detail pages ki shape mein banata hai. |
| `src/components/admin/server.js` | Express, cookies, origin check, uploads aur route registries start karta hai. |
| `routes/admin.js` | Admin API routes; login check ke baad controllers chalte hain. |
| `routes/api.js` | Public API routes register karta hai. |
| `config/db.js` | Ek shared Prisma client banata hai. |
| `database/schema.prisma` | Database tables/columns/relations ka definition. |

Admin folder ke andar paths jaise `controllers/pageController.js` isi `src/components/admin` folder ke relative hain.

### Admin input ka code seedha kahan milega?

Catalog, website records aur homepage records ke 12 create/edit forms ab alag JSX files mein hain. Shared `Field.jsx`, `CatalogForm`, `SiteForm` aur `ContentForm` renderer hata diye gaye hain. Har form mein pehle data load, phir submit function, phir seedhe `<label>`, `<input>`, `<select>` aur `<textarea>` milenge. Create/edit ek hi module ki same file use karte hain.

| Admin page | Input/view file (`react/pages/` ke andar) | Form API (`/api/admin` prefix) |
| --- | --- | --- |
| Art Categories | `ArtCategoryForm.jsx` | `/art_category/create` ya `/art_category/:id/edit` |
| Paintings | `ArtProductForm.jsx` | `/art_products/create` ya `/art_products/:id/edit` |
| Craft Categories | `CraftCategoryForm.jsx` | `/craft_categories/create` ya `/craft_categories/:id/edit` |
| Craft Products | `CraftProductForm.jsx` | `/craft_products/create` ya `/craft_products/:id/edit` |
| Artist Profiles | `ArtistProfileForm.jsx` | `/artist_profiles/create` ya `/artist_profiles/:id/edit` |
| Artist Stories | `ArtistStoryForm.jsx` | `/artist_stories/create` ya `/artist_stories/:id/edit` |
| Exhibitions & Events | `EventForm.jsx` | `/site/events/edit/:id` |
| Street Podcasts | `PodcastForm.jsx` | `/site/podcasts/edit/:id` |
| Artist Opportunities | `OpportunityForm.jsx` | `/site/opportunities/edit/:id` |
| Art News | `NewsForm.jsx` | `/site/news/edit/:id` |
| Homepage Banners | `HomeBannerForm.jsx` | `/content/banners/edit/:id` |
| Homepage Crafts | `HomeCraftForm.jsx` | `/content/crafts/edit/:id` |

Site/homepage create URLs mein `:id` ki value `new` hai. GET form data laata hai; POST same API par save karta hai. `react/AdminApp.jsx` mein har form component ka explicit import/route hai.

Example: Craft Product ka Product name label badalna ho to `CraftProductForm.jsx` mein `name="product_name"` search karein:

```jsx
<label htmlFor="product_name" className="form-label">Product name *</label>
<input
  id="product_name"
  name="product_name"
  type="text"
  className="form-control"
  defaultValue={row?.product_name ?? ''}
  required
/>
```

- Label screen par dikhne wala text hai; ise isi file mein badlein.
- `name` backend ka field name hai; `FormData` isi naam se value bhejta hai.
- `defaultValue` edit page par saved value dikhata hai. `row` create par null hai.
- `new FormData(event.currentTarget)` poore form ke named inputs/images leta hai.
- `api(endpoint, 'POST', form)` save request bhejta hai. `api.js` `/api/admin` prefix aur login cookie handle karta hai.
- Naya database field ho to JSX input ke saath Prisma migration aur corresponding `*Controller.js` ka explicit data/validation update karein. Catalog/site field metadata config mein names aligned rakhein. Config ab input UI ya database save generate nahi karti.

Sirf network/loading/message helpers aur list views common hain. Website Pages ka `PageContent.jsx` arbitrary section JSON ko edit karta hai; uska recursive content editor alag purpose ka hai. Uske text/image definitions `database/defaults/pages.json` aur saved `SiteSection` rows mein hain. Us editor ko in fixed record forms se mix na karein.

## 2. Request ka poora flow

Example: website par Shop Crafts khola.

1. React Router `/crafts` ke liye `src/pages/crafts/CraftsPage.jsx` render karta hai.
2. PublicDataProvider pehle `/api/crafts` aur `/api/site` se data laata hai.
3. `routes/catalogRoutes.js` craft request ko `controllers/catalogController.js` mein bhejta hai.
4. Controller published products/category/artist checks lagata hai aur `models/craftProductModel.js` se rows padhta hai.
5. Model Prisma ko query deta hai; Prisma MySQL se rows laata hai.
6. Controller database columns (`product_name`, `Material`, `image_one`) ko public props (`title`, `material`, `image`) mein badalta hai.
7. React ke existing CraftCard/CraftDetail wahi props render karte hain. Layout/CSS change nahi hota.

```text
Browser -> React -> fetch('/api/...') -> route -> controller -> model -> Prisma -> MySQL
Browser <- React <- JSON response  <- route <- controller <- model <- Prisma <- MySQL
```

Route ka kaam URL/method/middleware chunna hai. Controller validation aur response handle karta hai. Model database access karta hai. React sirf public data/form state handle karta hai.

## 3. Artist aur superadmin rule

Admin login wale accounts `Admin` table mein hain. Existing convention: ID 1 = superadmin; baaki = vendor/artist accounts. `vender_id` purane schema ka column name hai; spelling ko casually change na karein.

- Vendor apna ek Artist Profile bana sakta hai. Inactive profile bhi count hota hai; deactivate karke naya duplicate nahi banega.
- Profile list mein Create button hide hota hai; direct create URL/POST bhi reject hota hai.
- Product/story form mein vendor ka own profile automatically selected aur locked hota hai.
- Hidden input browser se modify karne par backend foreign artist ID reject karta hai. Missing artist ID ko backend own profile se fill karta hai.
- Profile nahi hai to pehle profile banane ka message milta hai.
- Superadmin ki Artist Profiles list mein sab accounts ke profiles aate hain. Uske dropdown mein sab profiles dikhte hain; inactive profiles marked/disabled rehte hain jab tak woh current saved value na hon.
- Superadmin vendor profile edit kare to `vender_id` change nahi hota.
- Superadmin apne platform products/stories ko kisi bhi active artist se link kar sakta hai. Vendor records ke artist links apne account tak restricted hain.

Implementation padhein:

1. `utils/artistAccess.js`: scope, own profile, forged ID check.
2. `controllers/craftProductController.js`, `artProductController.js`, `artistProfileController.js`, `artistStoryController.js`: explicit form loading, field validation and MySQL saves.
3. `models/artistProfileModel.js` ka `createAccountProfile()`: transaction ke andar account row par `SELECT ... FOR UPDATE` lock leta hai, phir profile count check aur create karta hai. Do concurrent requests ek saath duplicate create nahi kar sakti.
4. `react/pages/ArtProductForm.jsx`, `CraftProductForm.jsx`, `ArtistStoryForm.jsx`: har file mein locked dropdown + hidden own ID seedha JSX mein hai.
5. `react/pages/CatalogList.jsx`: backend `canCreate` flag padhta hai.

Is rule ke liye nayi migration nahi chahiye: existing Admin/ArtistProfile tables use hote hain. Agar older data mein same vendor ke multiple profiles pehle se hain to code unhe delete nahi karta; superadmin review ka clear error deta hai.

Public `/signup` ke accounts `User` table mein hain. Yeh admin/vendor credentials se alag login flow hai; public signup approval apne aap Admin/vendor account nahi banata.

## 4. Page-wise admin editing

Superadmin sidebar ke **WEBSITE PAGES** mein:

| Editor | URL |
| --- | --- |
| Home Page | `/admin/pages/home` |
| About Us | `/admin/pages/about` |
| Shop Paintings | `/admin/pages/paintings` |
| Shop Crafts | `/admin/pages/crafts` |
| Artist Profiles | `/admin/pages/artists` |
| Stories of Artists | `/admin/pages/stories` |
| Exhibitions & Events | `/admin/pages/events` |
| Street Podcasts | `/admin/pages/podcasts` |
| Artist Opportunities | `/admin/pages/opportunities` |
| Submit an Opportunity | `/admin/pages/submit-opportunity` |
| Enquire | `/admin/pages/enquire` |
| Login | `/admin/pages/login` |
| Signup | `/admin/pages/signup` |
| Navbar & Footer | `/admin/pages/navigation` |
| Media Library | `/admin/media` |

Har editor mein section expand karein, text/image edit karein aur **Save this section** dabayein. Uploaded image ka URL field mein aayega; section save karne par website us image ko use karegi. Public page refresh karein.

Record lists alag hain: paintings/crafts/artists/stories aur events/podcasts/opportunities/news apne CRUD pages par manage hote hain. Page editor ke **Manage this page's records** links unhi existing pages tak le jaate hain.

Media Library mein local project ke JPG/JPEG/PNG/WebP aur public uploads milte hain. URL copy karke kisi image field mein use kar sakte hain. Private application samples is list mein nahi aate.

`utils/pageDefinitions.js` defaults aur pure merge functions rakhta hai. `models/pageModel.js` MySQL sections read karke merge karta hai. Saved content ki priority zyada hai. Naya section seed na hua ho tab bhi original local default available hai; first save `SiteSection.upsert()` se DB row banata hai. Existing saved section overwrite nahi hota.

## 5. Sirf naya content page kaise add karein

Example: Terms page. Isme new table ki zarurat nahi.

1. `database/defaults/pages.json` ke `sections` mein add karein:

```json
{
  "key": "page-terms-main",
  "label": "Terms content",
  "content": {"title": "Terms", "body": "Your approved terms text"}
}
```

2. Usi file ke `pages` mein:

```json
{"key":"terms","label":"Terms","sections":["page-terms-main"]}
```

3. `config/pageRegistry.js` mein websitePages ke tuple list mein:

```js
['terms', 'Terms', '/terms']
```

4. `src/pages/TermsPage.jsx` banayein:

```jsx
import { useSection } from '../context/usePublicData.js';

export default function TermsPage() {
  const { content } = useSection('page-terms-main');
  return (
    <main className="max-w-4xl mx-auto px-6 pt-36 pb-24">
      <h1 className="font-master-heading text-4xl">{content.title}</h1>
      <p className="mt-6 whitespace-pre-line">{content.body}</p>
    </main>
  );
}
```

5. `src/App.jsx` mein import aur route add karein:

```jsx
import TermsPage from './pages/TermsPage.jsx';
// Existing <Routes> ke andar:
<Route path="/terms" element={<TermsPage />} />
```

Naya admin editor `/admin/pages/terms` registry se automatically mil jayega. Existing `pages.js` route/controller/model reuse hote hain; har static content page ke liye duplicate controller nahi banana padta. Navbar/footer mein public link add karna ho to unke page editor mein add karein.

## 6. Naya database module kaise add karein

Ab har module ki alag route/controller/model/view files hain. Config add karke generic CRUD generate karne wala purana tareeka hata diya hai.

[SIMPLE_BACKEND_HI.md](./SIMPLE_BACKEND_HI.md) ke sections 2–6 padhein: module file table, field add karne ka example, migration aur naya module register karne ke steps. Chhote CRUD ke liye Art Category ki four files sabse aasan reference hain; aapka supplied working example myRoutes/myController/myModel/MyPage mein hai.

Prisma mein naya model/column add karne par development database backup ke baad named migration aur generate karein:

```powershell
npm run db:migrate -- --name your_change_name
npm run db:generate
```

Generate ke waqt API stop rakhein. Production par reviewed migration `npm run db:deploy` se apply hoti hai. Existing database reset na karein.

## 7. Alag route/controller/model file kab banana hai

Har module ki route/controller/model files ab ek hi factory format mein hain. Media Library ek actual, complete example hai:

- `models/mediaModel.js`: image files read karta hai.
- `controllers/mediaController.js`: list/upload request validate karke JSON bhejta hai.
- `routes/mediaRoutes.js`: GET/POST `/media`, permission aur upload middleware.
- `routes/admin.js`: `router.use(mediaRoutes)` authentication ke baad, adminError se pehle.
- `react/pages/MediaLibrary.jsx`: API data aur upload form.
- `react/AdminApp.jsx`: `<Route path="media" element={<MediaLibrary/>}/>`.
- `react/components/Layout.jsx`: sidebar link.

Database-backed custom model mein filesystem ki jagah Prisma use hoga. Example model function:

```js
import { db } from '../config/db.js';
export default function workshopModel() {
  return {
    async listPublished() {
      return db.workshop.findMany({where:{active:true},orderBy:{id:'desc'}});
    },
  };
}
```

Controller:

```js
import workshopModel from '../models/workshopModel.js';
export default function workshopController() {
  const model = workshopModel();
  return {
    async index(req, res, next) {
      try {
        return res.json({data: await model.listPublished()});
      } catch (error) {
        return next(error);
      }
    },
  };
}
```

Public route:

```js
import { Router } from 'express';
import workshopController from '../controllers/workshopController.js';
const router = Router();
const controller = workshopController();
router.get('/workshops', controller.index);
export default router;
```

Is router ko `routes/api.js` mein register karein. **Ek hi API URL ko do route files mein register na karein.** Admin mutations par existing authentication, requireSuperadmin/ownership aur validation lagana zaruri hai.

## 8. Naye field/image kaise add karein

Database field ho: Prisma -> migration -> generate -> page JSX input -> explicit controller validation/data -> public response/rendering. Field metadata ko bhi names ke saath aligned rakhein. Sirf editable heading ho: defaults section -> `useSection()` -> admin save; migration ki zarurat nahi.

Frontend copy example:

```jsx
const { copy } = useSection('page-about-about-hero');
<h1>{copy('text01', 'Original fallback text')}</h1>
```

Image example:

```jsx
const { content } = useSection('page-about-about-hero');
<img src={content.images.aboutHeroImg} alt="About Kala Ka Kissa"/>
```

`defaults/pages.json` mein template keys/types safe rakhein. Save API same structure validate karta hai. CSS classes/SVG icons/animation settings page editor mein hidden hain; design code mein hi rehta hai.

## 9. Common mistakes

- `src` mein database credentials na rakhein. `.env` backend-only hai.
- Vendor ID/artist ID par browser input ko authority na maanein; account cookie se nikalein.
- `<select>` mein `value` aur `defaultValue` saath na dein. Controlled value ho to onChange state update karein; locked select disabled hai aur hidden own ID bhejta hai.
- Body parse se pehle upload handling samjhein: JSON aur FormData alag requests hain. Browser ko multipart boundary set karne dein.
- API `/api/admin/...` hai; browser `/admin/...` hai. Dono ko mix na karein.
- Har controller handler ka apna try/catch hai; `next(error)` JSON error handler ko failure deta hai. Naye route par extra async wrapper lagane ki zarurat nahi.
- Existing `.env`, uploads aur DB ko release ZIP se overwrite/reset na karein.
- Sample content ko verified hosted/real activity na batayein.

## 10. Verify kaise karein

```powershell
npm run test:admin
npm run test:api
npm run build
npx prisma validate
```

Unit tests DB connection ke bina scopes, selected artist, lock-before-create logic, page definitions aur local image paths test karte hain. API integration tests local MySQL aur temporary HTTP listener ke saath actual routes/concurrency check karte hain; synthetic fixtures clean hote hain. Production DB par tests na chalayein.

Current image provenance: original hosted site ka access retry par mil gaya. Deployed bundle `/assets/index-B2rWjZ8P.js` aur homepage se 13 public image URLs mile; sab images download/signature-check karke `public/original/` mein import hui hain. Original default image paths page definitions aur existing database content mein update hue; custom uploaded URLs preserve hue. Source URLs, SHA-256, downloaded sizes, routes aur page mappings `database/defaults/original-image-audit.json` mein hain. Local project ke extra raster images bhi Media Library mein available hain.

Image sync dobara karna ho to `node src/components/admin/database/import-original-images.js` use karein. Script allowlisted original host se sirf listed raster images fetch karta hai, remote JS execute nahi karta, changed image links ka backup `outputs/private/` mein banata hai aur DB links transaction mein update karta hai. Hosted bytes local source images se different ho sakte hain; audit unhe identical claim nahi karta.

Original catalog bhi import hua hai: 12 listed profiles + 3 basic maker credits, 12 paintings, 14 crafts, 11 stories. Names/titles deployed bundle ke literals se compare hue; source data `database/defaults/original-catalog.json` mein hai. Yeh original website ka supplied/demo catalog hai; imported content ko independently verified real-world activity na samjhein.

Import command: `node src/components/admin/database/import-original-catalog.js`. Imported records superadmin/platform (ID 1) ke hain; vendor ki single-profile limit par asar nahi padta. Script existing vendor records ya imported records ke later edits overwrite nahi karta. Private `internal-original-catalog` mapping SiteSection mein IDs track karti hai aur public `/api/site`/page editor se excluded hai. Is mapping ko manually edit na karein. Repeat import zero duplicates create karta hai. Pre-import catalog backup `outputs/private/` mein hai.

`additional_information.presentation` imported image crops, zoom aur gallery/room views preserve karta hai. `utils/presentation.js` in display values ko normalize karta hai. Original rich story body JSON initially render hota hai; normal story textarea save karne par rich body clear hota hai taaki edited text hi website par aaye. Status-only update body ko change nahi karta.
