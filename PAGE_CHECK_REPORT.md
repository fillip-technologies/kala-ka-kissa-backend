# Admin blank-page repair and page verification

Verified locally on 16 December 2026 in the sibling `kala-ka-kissa` frontend and this backend checkout.

## Repairs

- Users/KYC used four endpoint names that did not exist in the frontend API contract. Corrected the role-request list, user-status update, role review and vendor KYC review references, including their `id` route parameters.
- The shared admin `useData` hook could dereference a null result when given an undefined endpoint. It now rejects invalid endpoint paths visibly and guards loading/error snapshots.
- Added render-error recovery to both React entry points, startup import-error recovery, and an initial loading message during public content preload.
- Repaired the optional backend Vite admin entry, which referred to the removed `/react/main.jsx`. It now uses the maintained sibling admin source. React/router deduplication prevents invalid-hook errors across the two dependency folders. The development root and `/admin` redirect to `/admin/`.
- Removed unresolved `@kala/api-contract` imports from remaining frontend modules/tests; they use the frontend's existing central endpoint module.
- Updated outdated unit-test mocks for linked vendor registration, creator ownership, workshop settings and request phone/sequence handling.

## Verification results

| Check | Result |
| --- | --- |
| Backend `npm run test:unit` | 590 passed, 0 failed |
| Frontend `npm test` | 11 passed, 0 failed |
| Backend `npm run test:pages` | 7 API/browser regression scenarios passed against an owned disposable MySQL database |
| Backend `npm run test:events` | 9 event booking/payment scenarios passed; gateway responses are test fixtures |
| Frontend `npm run build` | Passed |
| Backend optional admin `npm run build` | Passed |
| Route loading scan | 59 admin and 30 public route loads; no remaining blank/error page in the checked routes |
| Authenticated artist account | Overview, submit, studio, requests, orders, events and details tabs rendered |
| Checkout and previews | Nonempty-cart checkout address form; original painting, pre-loved, craft and paid workshop commission previews rendered |
| Built bundle browser checks | Frontend admin/dashboard/KYC/settings and painting/pre-loved pages rendered; optional admin bundle dashboard/KYC/settings rendered |

The initial pre-loved route sample was captured before its asynchronous content preload completed. A follow-up browser visit confirmed the expected empty-collection page. An initial loading message now covers this preload period.

KYC browser regression covers all three admin tabs, both document images, approval, rejection, approved-account document viewing, user-status sync, and profile-switch approval. Commission regression covers all six rates, service shipping exclusions, and changing the original painting rate through the settings UI before checking the new preview total.

The render-recovery scenario deliberately supplies a malformed API response. Its expected React error is recorded in `outputs/tests/admin-pages-debug.log`; the test passes only when the reload screen appears.

Detailed local evidence:

- `outputs/tests/all-pages-verified.json`
- `outputs/tests/page-smoke-5173-artist-latest.json`
- `outputs/tests/page-interactions-latest.json`
- `outputs/tests/admin-pages-latest.json`
- `outputs/tests/unit-latest.json`
- `outputs/tests/event-bookings-latest.json`
- `outputs/tests/page-smoke-5175-latest.json` and `page-smoke-5176-latest.json` for built bundles

Targeted lint on this repair has no errors. The existing Common.jsx mixed hook/component export still produces one Fast Refresh warning. Full frontend lint also has four existing `set-state-in-effect` findings in AccountDashboardPage, CreatorStudioSection, RequestFormSection and CheckoutPage; those are separate from the repaired blank-page errors. Builds retain existing bundle-size warnings.

## Run the current app

1. In `kala-ka-kissa-backend`, run `npm run dev` for the API on port 3000.
2. In sibling `kala-ka-kissa`, run `npm run dev` for the website and admin on port 5173.
3. Open http://localhost:5173/admin/ and refresh once with Ctrl+F5.

The optional `npx vite` command in the backend runs the same admin source on http://localhost:5174/admin/ and requires the sibling frontend checkout/dependencies. Port 3000 is API-only in this checkout.

Source backups were created before edits at `../backups/blank-pages-20261216-102342/` (`frontend-source.tgz`, `backend-source.tgz`). These source archives exclude dependencies, Git history, uploads and generated output; the backend archive includes its local configuration and must stay private. No application schema migration or live approval/settings update was performed for this repair. Test database writes were isolated and the owned databases were removed after testing.
