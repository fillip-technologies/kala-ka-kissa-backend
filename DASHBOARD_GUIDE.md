# Datewise superadmin and vendor dashboards

The admin home at `/admin/` now shows pending work and datewise activity instead of catalog counters followed by the entire fulfillment screen. Full order processing remains under Orders & Sales.

## What appears

- **Needs attention:** orders to process, requests awaiting review, unpaid orders, and (for superadmin) KYC, vendor onboarding, profile switches and content approvals. Counts cover all dates. Order queue links also cover all dates so older pending orders remain accessible.
- **Datewise activity:** orders/event bookings, customer requests, vendor registrations, KYC submissions, profile switches, creator submissions and enquiries. The default is the last seven India calendar days. Today, last 15 days, this month and custom inclusive dates are available.
- **Readable records:** S.No., date groups, IST time, record type, serial reference, requester, title, status, amount where applicable and direct review/detail links. Activity refreshes every 30 seconds and supports manual refresh and pagination.
- **Vendor dashboard:** only the vendor's order items and amounts; requests created by the linked user or assigned to the vendor's artist profiles; that vendor's registration, KYC and linked-user content/profile updates. Global enquiries, other vendors' lines and KYC documents are not returned. Vendors cannot approve KYC or customer requests. Pending-KYC accounts retain the existing verification gate, which now includes their KYC reference and timestamp.

## References and dates

New customer requests already use the transactional reference sequence. Existing UUID references remain stored for audit and retry compatibility. API responses add a stable `displayReference` such as `KKK-REQ-0001`, and admin/customer request screens display it. KYC and vendor references use their stable account IDs, for example `KKK-KYC-0002` and `KKK-VND-0002`.

KYC resubmission now records `submittedAt`; reviews record `reviewedAt` in the existing workflow JSON. Legacy records fall back to their original creation date. No SQL schema change or rewrite of existing order/request identifiers is required.

`GET /api/admin/` combines the existing counts with `periodCounts`, `pending`, `activity`, `range`, `scope` and the vendor's own summary `ownKyc`. Activity pages use a cursor so tied timestamps remain deterministic. Date queries use inclusive IST calendar dates expressed as half-open UTC ranges. Counts and order item selection are scoped on the server; browser-supplied vendor/user IDs cannot expand access.

## Files and checks

Backend: `models/dashboardModel.js`, `controllers/dashboardController.js`, `utils/dashboard.js`, workflow timestamps, request display references, and order queue/detail filters.

Frontend: `src/admin/pages/Dashboard.jsx`, `src/admin/utils/dashboardFormat.js`, dashboard CSS, request serial/date presentation, direct order/KYC/request links and vendor verification summary.

Run in the backend:

```powershell
npm run test:unit
npm run test:dashboard
npm run test:pages
npm run build
```

Run in the sibling frontend:

```powershell
npm test
npm run build
```

`test:dashboard` creates and removes its own local MySQL database and uses an isolated Chrome profile. It checks aggregated counts, India date boundaries, merged pagination, legacy display serials, vendor isolation, older pending-order queues, refresh, direct detail links, and desktop/mobile layouts. Screenshots and results are saved under `outputs/tests/dashboard-*.png` and `outputs/tests/dashboard-latest.json`.

Pre-edit source backups: `../backups/dashboard-20261216-104651/`. The backend archive includes local configuration and should remain private. No application data was changed during verification; integration writes use disposable test databases.
