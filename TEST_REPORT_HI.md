> Standalone setup (7 Dec 2026): backend/admin now runs from `D:\kala-ka-kissa-backend` with its own package/dependencies. Older `src/components/admin/...` examples mean paths relative to this backend root. Start with [README.md](./README.md) and [shared endpoint guide](./API_CONFIG_HI.md). Public frontend runs separately.

# Deep test result — 4 December 2026

Yeh measured local run ka snapshot hai. Fresh reports ke liye guide ke npm commands run karein. Node.js 26.14.0, local disposable MySQL databases aur fixture payment responses use hue. Frontend design/business production code is test expansion mein change nahi hua.

Latest complete unit run: **512 passed, 0 failed, 0 skipped**. Seven-stage business sequence: **7/7 PASS**. JavaScript syntax/style: `eslint src/components/admin/tests` PASS.

## Coverage

| Scope | Source files | Lines | Branches | Functions |
| --- | ---: | ---: | ---: | ---: |
| Controllers | 27 | 98.45% | 91.61% | 100.00% |
| Real models | 26 | 100.00% | 96.28% | 100.00% |
| Gateway adapters/HTTP/registry | 9 | 99.73% | 86.70% | 100.00% |
| Payment service | 1 | 99.44% | 95.08% | 100.00% |
| Middleware | 7 | 98.24% | 92.00% | 100.00% |
| Utilities | 17 | 99.59% | 93.87% | 100.00% |
| **Weighted backend total** | **87** | **99.21%** | **92.96%** | **100.00%** |

Controller baseline: **86.42% lines / 56.76% branches / 98.98% functions**. Current controller coverage: **98.45% / 91.61% / 100%**. Controller command enforces minimum 95% lines, 90% branches and 100% functions. Broader backend total includes additional source scopes, so compare controller baseline with controller row.

100% functions means measured functions executed; it does not prove every possible input or 100% correctness. Actual models are measured separately from controller model mocks to avoid synthetic module coverage overwriting real source coverage. Missing/duplicate source inventory fails the broader coverage run. Config/routes/seeds/CLI/migrations/frontend/dependencies are outside these 87 source files.

## Seven-stage sequence

| Stage | Result | Seconds |
| --- | --- | ---: |
| 01 · All unit/contract tests (no MySQL) | PASS | 5.02 |
| 02 · Customer → vendor → admin HTTP journey (disposable MySQL) | PASS | 12.17 |
| 03 · Content/catalog/uploads/approvals API regression (disposable MySQL) | PASS | 9.09 |
| 04 · Concurrent stock and delayed payment recovery (disposable MySQL) | PASS | 7.41 |
| 05 · Full journey · network fast | PASS | 16.41 |
| 06 · Full journey · network medium | PASS | 24.93 |
| 07 · Full journey · network slow | PASS | 44.36 |

The sequence unit stage ran 510 tests; two final safe-user/currency-format checks were added afterward and the entire unit/coverage suites reran with 512 passing tests. The integration code was unchanged after its successful sequence.

## Network journeys

| Link profile | Business steps | HTTP requests | Injected lost responses | Result |
| --- | ---: | ---: | ---: | --- |
| fast | 24/24 | 88 | 2 | PASS |
| medium | 24/24 | 88 | 2 | PASS |
| slow | 24/24 | 88 | 2 | PASS |

Har profile mein fresh superadmin/vendors/customers/artist, registration, login, approval, artist ownership, product/inventory, pincode/quote, order, pending/captured verification, history, delivery, reports/payout, unpaid cancellation aur logout execute hue. Order/payment-initiation commit ke baad response drop aur retry par single reservation/provider order/sale assert hue. Two recorded transport failures per profile are these deliberate faults, not unhandled failures.

Network tests real local HTTP ko latency/byte-rate delays dete hain; actual public internet/browser rendering benchmark nahi. Seven provider adapters fixture responses se check hue; no live merchant payment/bank payout/courier booking was made. Vendor registration existing CLI se test hoti hai; public vendor signup endpoint add nahi hua.

## Deeper cases checked

- Invalid/missing/boundary fields, malformed nested JSON/URLs/dates, Unicode password length, duplicate email/SKU and required consent.
- Expired/forged/revoked sessions, origin checks, safe response fields, cross-buyer/vendor access and own artist/single-profile rule.
- All 26 real model factories, scoped reads/writes, missing records, database/storage outages, upload signatures and private attachments.
- Four GST/commission cases, integer-paise conservation across price/rate matrices, saved financial snapshots and setting visibility.
- Last-unit concurrency, multi-vendor carts, partial reservation rollback and forced ledger-error transaction rollback with real MySQL.
- Idempotency, pending/failed/retried/captured payments, wrong amount/currency/order/payment bindings, bad signatures, incomplete provider result, credential rotation, timeout and reconciliation recovery.
- Duplicate/concurrent captured callbacks, expired/cancelled payment review, unavailable late stock, no double sale/stock deduction.
- Current/history/payment visibility, fulfillment, payout balance concurrency, CSV escaping and exact India-midnight/custom-date reports.

## Re-run commands

```powershell
npm run test:unit
npm run test:coverage
npm run test:coverage:all
npm run test:sequence
# Optional: rerun only one network profile
npm run test:network -- slow
```

Read [TESTING_GUIDE_HI.md](./TESTING_GUIDE_HI.md) for prerequisites, all module commands, 24-step table, network rates, mock reading order and troubleshooting. Machine-readable evidence lives in `outputs/tests/coverage/summary.json`, `outputs/tests/coverage-all/summary.json`, `outputs/tests/sequence-latest.json` and `outputs/tests/roles-network-<profile>-latest.json`. The output directory is ignored; keep dated artifacts for a shared build.

Coverage measured at `2026-12-04T10:16:33.278Z`; sequence finished at `2026-12-04T10:16:12.576Z` (UTC timestamps).
