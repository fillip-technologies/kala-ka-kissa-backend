> Standalone setup (7 Dec 2026): backend/admin now runs from `D:\kala-ka-kissa-backend` with its own package/dependencies. Older `src/components/admin/...` examples mean paths relative to this backend root. Start with [README.md](./README.md) and [shared endpoint guide](./API_CONFIG_HI.md). Public frontend runs separately.

**Current source format:** routes/controllers/models were freshly replaced. Read [SIMPLE_BACKEND_HI.md](./SIMPLE_BACKEND_HI.md) first; it is the authoritative guide for current method names, error handling and new modules. [API_ENDPOINTS.md](./API_ENDPOINTS.md) lists all current routes. Earlier feature/import notes below remain useful.

Commerce update (4 Dec 2026): checkout, inventory, dynamic GST/commission, payments verification aur vendor reporting ke current setup/limits ke liye [Commerce guide](./COMMERCE_GUIDE_HI.md) padhein. Gateway live merchant validation abhi credentials ke saath karni hai.

[Beginner backend guide: myRoutes / myController / myModel / MyPage](./SIMPLE_BACKEND_HI.md)

# Dynamic backend: beginner guide

The existing public CSS, typography, layouts and animations are preserved. Website content now comes from MySQL through Express/Prisma and the existing React admin. No new backend project or database is required.

The latest update adds 14 page-wise admin editors (`/admin/pages/:page`), `/admin/media`, locked own-artist selection and one profile per artist account. See [the developer handbook](DEVELOPER_HANDBOOK_HI.md) for current behavior and new-module examples. The advanced section JSON editor is optional; normal page editors use text/image fields.

Original hosted images and the verified original catalog are imported. Source URLs, file hashes and page mappings are in `database/defaults/original-image-audit.json`; import/re-run behavior is documented in the handbook. Existing vendor data/custom uploads are preserved.

## 1. Setup and database

Run commands from the project root and keep your existing `.env` and uploads.

```powershell
# Stop npm run dev before Prisma generation on Windows: the API locks its DLL.
npm run db:deploy
npm run db:generate
npm run db:seed
npm run dev
```

Website: http://localhost:5173/ ; admin: http://localhost:5173/admin/login ; backend: http://localhost:3000/api . Production: `npm run build`, then `npm start`.

The existing `.env` supplies DATABASE_URL, JWT_SECRET, APP_ORIGIN and admin credentials. Never put database credentials into public frontend variables. Refresh the website after an admin content edit: the public provider loads a new snapshot on a full page load. Vite/nodemon reload source changes while developing.

New migrations:

- `20261203120000_dynamic_public_site`: adds the content/inbox tables, painting `featured` and story `youtubeId`.
- `20261203130000_align_catalog_defaults`: aligns two database defaults without changing saved row values.

The original migrations were not rewritten. This local database already contained extended profile columns but lacked ArtistStory; its old catalog migration therefore failed on duplicate `portrait`. A private backup was saved under `outputs/private/`, missing schema repaired, and that migration marked applied after verification. Existing records were preserved. Source before this work is in `outputs/before-dynamic-backend.zip`.

Only if another older installation has the **same partial migration**:

```powershell
node src/components/admin/database/repair-local-catalog.js
npx prisma migrate resolve --applied 20261202110000_catalog_modules
npm run db:deploy
```

The recovery script backs up all tables before adding missing schema. Do not run a database reset. Database backups contain private records and password hashes; keep them local and outside public hosting/Git.

## 2. Understand the code

```text
React -> services/api.js -> Express route -> controller -> model -> Prisma -> MySQL
MySQL -> JSON response -> the same React card/section markup
```

For example, GET `/api/paintings` reads ArtProduct, joins its category/artist, checks publication and vendor ownership, then returns the public shape the existing cards expect.

| File | Purpose |
| --- | --- |
| `database/schema.prisma` | Tables, fields, relations and defaults. Generate the client and add a migration when changing schema. |
| `models/pageModel.js` | Website section reads/saves. Private inboxes use enquiry/submission/application models. |
| `config/siteFields.js` | Field metadata; page JSX inputs and controller validation are explicit. |
| `utils/siteValidation.js` | Simple validators for text, dates, links, lists, consent and IDs. |
| `controllers/enquiryController.js`, `submissionController.js`, `applicationController.js` | Public forms and the corresponding private review inboxes. |
| `controllers/pageController.js` | Website section reads, page editing and image upload. |
| `controllers/*Controller.js` | Page-wise CRUD, publication and explicit input validation for the 12 record modules. |
| `routes/publicRoutes.js` | URL mapping, superadmin checks, uploads and form rate limiting. |
| `controllers/catalogController.js` | Existing catalog columns translated into frontend props. |
| `react/pages/SiteContent.jsx` | Shared record lists, section editor and inbox. |
| `react/pages/*Form.jsx` | Each record page's own native JSX inputs and submit handler. |
| `database/defaults/site.json` | Seed snapshot of original frontend text/sample content. |
| `database/seed-public.js` | Seeds empty new modules/missing sections; preserves existing edits. |
| `src/context/PublicDataProvider.jsx` | Loads content before mounting animations; shows Retry on failure. |
| `src/services/publicData.js` | Current filters, counts, price tags, hero frames and related records. |
| `src/context/usePublicData.js` | `usePublicData()` reads collections; `useSection()` reads editable copy. |

The code uses plain functions, async/await and named field definitions. Route files select controllers; controllers validate and respond; models expose database access. Frontend components never access Prisma or secrets.

## 3. Every homepage section

Open **Website Sections & Navbar** in admin to edit structured content. Keep JSON field names/types. `text01` corresponds to `copy('text01', 'Original text')` in the named component; its fallback explains the field. Content renders as escaped text, never injected HTML.

| Section | Admin/data source |
| --- | --- |
| Hero | Homepage Banners: first active banner in sort order supplies image, tagline, title, accent, subtitle. No active banner hides it. |
| Marquee strips | `home-marquee-strips`: English/Hindi arrays. Logo and animation remain presentation code. |
| Story statement | `home-story-statement`: words and spacing. |
| Six Kisse craft strip | Homepage Crafts supplies cards; `home-four-kisse` supplies copy. Count comes from active cards. |
| Bazaar | Existing Art Products/Craft Products plus `home-bazaar` copy. Featured paintings are preferred; otherwise latest published paintings. Crafts must be in stock. |
| Artist Spotlight | Published Artist Profiles plus their latest published story and `home-artist-spotlight` copy. |
| Street Podcasts | Street Podcasts admin plus `home-street-podcasts` copy/subscribe URL. A valid YouTube ID enables playback. |
| Exhibitions & Events | Events admin plus `home-exhibitions-events` copy. Dates/images feed calendar, countdown and cards. |
| Artist Opportunities | Opportunities admin plus `home-artist-opportunities` copy. Home shows open calls. |
| Submit Your Work | `home-submit-work`: panel copy, images, links and steps. Artist CTA uses the existing enquiry flow; organiser CTA opens the real submission form. Old `/submit` links redirect to enquiry. |
| Art News | Art News admin plus `home-art-news` copy. Database articles feed ticker/cards/detail pages. |
| Navbar | `navigation`: About, Explore, Discover, Opportunities, Enquire. Desktop/mobile/drawer share it. Login uses existing auth state. |
| Footer | `footer`: columns, social URLs, wordmark, copy and credits. Configure real social URLs here. |

Empty artist/podcast/event collections hide their media section; empty shop/story collections never fall back to demo records. `painting-frames` keeps decorative frame positions while current paintings supply the content. `craft-edits` controls curated collections using `categories`/`maxPrice`; counts and starting prices come from current products.

Original sample events, podcasts, opportunities and news were moved into the database to preserve initial content. They are **project sample content**, not verified real listings. Replace them in admin. Existing catalog/users/passwords/uploads were preserved.

## 4. Public endpoints

All list/detail reads return `{ "data": ... }`: arrays for lists, one object for details. Public responses exclude vendor ownership fields, passwords, submission contact details and private applications.

| Method | URL | Frontend use |
| --- | --- | --- |
| GET | `/api/site` | Home copy, navigation, footer/config |
| GET | `/api/homepage/banners` | Hero |
| GET | `/api/homepage/crafts` | Craft strip |
| GET | `/api/paintings`, `/api/paintings/:id` | Painting shop/detail and Bazaar |
| GET | `/api/crafts`, `/api/crafts/:id` | Craft shop/detail and Bazaar |
| GET | `/api/artists`, `/api/artists/:id` | Directory/detail/spotlight |
| GET | `/api/stories`, `/api/stories/:id` | Stories/articles/spotlight |
| GET | `/api/events`, `/api/events/:slug` | Calendar/cards/detail |
| GET | `/api/podcasts`, `/api/podcasts/:slug` | Episode listing/player |
| GET | `/api/opportunities`, `/api/opportunities/:slug` | Calls/detail/home stack |
| GET | `/api/news`, `/api/news/:slug` | News ticker/list/article |
| POST | `/api/enquiries` | Enquire form, JSON |
| POST | `/api/opportunity-submissions` | Opportunity submission, multipart |
| POST | `/api/opportunities/:slug/applications` | Application, multipart |
| POST | `/api/auth/signup` | Signup; existing admin approval required |
| POST | `/api/auth/login` | Login, HTTP-only user cookie |
| GET | `/api/auth/me` | Current approved user |
| POST | `/api/auth/logout` | Logout |

Catalog identifiers are stable numeric strings. Events/opportunities/news have editable lowercase slugs. Existing listing search/filter/sort controls operate on API collections. Product photo tabs show the actual saved image fields.

Enquiry example (inside frontend code):

```js
import { post } from './services/api.js';
await post('/enquiries', {
  name: 'Example Artist', email: 'artist@example.com', phone: '',
  role: 'Artist', topic: 'Collaboration',
  message: 'I would like to discuss a collaboration.', consent: true
});
// 201 -> { message: 'Enquiry received', reference: 'KKK-ENQ-...' }
```

Opportunity submission FormData fields: `type`, `title`, `disciplines` (JSON string array), `description`, `eligibility`, `reward`, `deadline` (`YYYY-MM-DD`), `mode` (`On-site`, `Online`, `Hybrid`), `location`, `dates`, `organiser`, `contact`, `email`, `phone`, `website`, `consent` (`"true"`), `applyVia` (`kkk`/`external`), `applyLink` (required for external), optional image file `cover`.

Application FormData fields: `name`, `email`, `phone`, `city`, `discipline`, `portfolio` (complete HTTP/HTTPS URL), `note`, `consent` (`"true"`), optional `sample` file. Art forms: `visual`, `music`, `dance`, `theatre`, `film`, `writing`, `craft`. Deadlines close at end of day in India. Unpublished/closed calls reject applications. External calls link to the organiser's form.

Forms are rate limited to 20 per IP per 15 minutes. Images accept JPEG/PNG/WebP by signature, up to 8 MB. Private samples accept PDF/JPEG/PNG/WebP/MP3/WAV, up to 8 MB. They stay in `private-uploads`, outside `/uploads`, and require admin authentication to download. Back up both upload directories.

## 5. New admin endpoints

All paths below have prefix `/api/admin` and require the existing admin cookie plus **superadmin (existing Admin ID 1)**. Vendors retain their catalog ownership restrictions.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/site/:section?page=1` | List, 10 rows/page |
| GET | `/site/:section/edit/new` | Create form definitions |
| GET | `/site/:section/edit/:id` | Edit data/definitions |
| POST | `/site/:section/edit/new` | Create, multipart; `active=true/false`, `sortOrder` |
| POST | `/site/:section/edit/:id` | Update; omitted file preserves image |
| POST | `/site/:section/:id/toggle` | Publish/unpublish |
| POST | `/site/:section/:id/delete` | Delete; related applications protect listings |
| GET | `/site/sections` | Website section editor data |
| POST | `/site/sections/:key` | JSON `{ "content": {...} }` |
| GET | `/site/inbox/:kind?page=1` | Review inbox |
| POST | `/site/inbox/:kind/:id/review` | JSON `{ "status": "APPROVED" }` etc. |
| GET | `/site/applications/:id/sample` | Private attachment download |

`:section`: events/podcasts/opportunities/news. `:kind`: enquiries/submissions/applications. Enquiry statuses: NEW/READ/RESOLVED. Submission/application statuses: PENDING/APPROVED/REJECTED.

Submissions start PENDING and remain private. Approval publishes `submission-<id>` without contact details; repeat approval reuses it. Rejecting/returning to pending unpublishes it. Publication/review are saved in one transaction. Edit richer content in Artist Opportunities after approval.

Errors are JSON `message` values displayed without clearing the form. Invalid fields = 422; login required = 401; forbidden = 403; missing = 404; duplicate/related records = 409; oversized upload = 413. Mutations require an allowed Origin header; the existing origin guard blocks cross-site writes.

## 6. Verification and scope

```powershell
npm run test:admin
npm run test:api
npm run build
npx prisma validate
npx prisma migrate status
```

Unit tests cover ownership, errors, validation, empty data and dynamic counts. Integration tests create uniquely named local fixtures and clean only their own records/files. They check admin/vendor access, draft visibility, CRUD/upload, section/link validation, enquiry persistence, opportunity review/privacy/repeated approval, private samples, deadline rejection, signup approval, cookie login and session revocation. Do not point test configuration at production.

This work supplies database content/admin review. The existing cart stays in browser storage. Checkout/payments, email delivery and password reset are outside these content APIs. No email is sent automatically. The artist Submit Your Work CTA currently uses the existing enquiry form. No hosting deployment was performed.
