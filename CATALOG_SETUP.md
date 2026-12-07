> Standalone setup (7 Dec 2026): backend/admin now runs from `D:\kala-ka-kissa-backend` with its own package/dependencies. Older `src/components/admin/...` examples mean paths relative to this backend root. Start with [README.md](./README.md) and [shared endpoint guide](./API_CONFIG_HI.md). Public frontend runs separately.

**Current source format:** routes/controllers/models were freshly replaced. Read [SIMPLE_BACKEND_HI.md](./SIMPLE_BACKEND_HI.md) first; it is the authoritative guide for current method names, error handling and new modules. [API_ENDPOINTS.md](./API_ENDPOINTS.md) lists all current routes. Earlier feature/import notes below remain useful.

# Catalog backend setup

Start with [SIMPLE_BACKEND_HI.md](./SIMPLE_BACKEND_HI.md) for the current beginner format: page-wise Routes, Controller, Model and React view files. The old generic catalog CRUD and EJS form instructions have been replaced.

Catalog modules now have explicit endpoints in artCategoryRoutes, artProductRoutes, craftCategoryRoutes, craftProductRoutes, artistProfileRoutes and artistStoryRoutes. Each route initializes its own controller with the supplied myController-style pattern. Each controller validates explicit fields and calls the matching Model file. Native form inputs live in their own React *Form.jsx files.

Existing browser/API URLs and MySQL tables are preserved. Artist accounts retain their own locked artist selection and one-profile limit; superadmin sees all profiles. Authentication, relation ownership, upload validation and profile creation locks remain enforced on the backend.

Read [DEVELOPER_HANDBOOK_HI.md](./DEVELOPER_HANDBOOK_HI.md) for all page editors, media and original-image/catalog imports. Read [DYNAMIC_BACKEND_GUIDE.md](./DYNAMIC_BACKEND_GUIDE.md) for setup and the API endpoint tables.

Run commands from the project root. Back up the existing database, .env and uploads. This refactor does not need a new migration or database reset. For future table/column changes use a named development migration; apply reviewed production migrations with db:deploy.

Verification: npm run test:admin, npm run test:api and npm run build. API tests create and remove only synthetic fixtures in local MySQL.
