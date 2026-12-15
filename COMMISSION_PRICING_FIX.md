# Commission calculation and listing preview — 14 December 2026

The application settings had `commissionPercent: 0`, GST-exclusive entry, and GST scope `commission`. Consequently a Rs1000 product with 5% GST and Rs100 delivery quoted Rs1150. The arithmetic utility already supported the requested product-plus-commission GST case; it was not the active configuration.

Current local settings now use commission **10%**, GST-exclusive entry and `taxScope: product_and_commission`. Product GST remains **5%**, default delivery **Rs100**, and existing gateway settings and vendor overrides are preserved. Settings were saved through `commerceSettingsModel.save`, including its SETTINGS_CHANGED audit entry. Admin can still edit all rates under `/admin/commerce/settings`; 10% is not hardcoded into the pricing utility or browser.

```text
Entered product price       1000.00
+ Commission 10%             100.00
= GST taxable subtotal      1100.00
+ Product GST 5%              55.00
= Product selling price     1155.00
+ Delivery                   100.00
= Customer total            1255.00
```

The existing `priceBreakdown` utility is shared by public catalog prices, checkout and previews. Delivery is added once at checkout. Existing placed orders retain their snapshots. The four historical comparison cases and existing payout calculations remain supported.

## New preview API

`POST /api/pricing/preview` requires the existing customer cookie. Body: `{ "price": "1000" }`. Returns amounts in integer paise, including entered price, selling price, default shipping and customerTotal. Commission/GST details follow the existing admin visibility settings. Customer requests cannot choose another vendor's pricing via a forged vendorId. Customer listing previews use the platform-managed seller ID 1, matching the current customer artwork publication implementation.

Vendor previews continue to use `POST /api/admin/commerce/preview`, including the authenticated vendor's overrides. Superadmin can view the complete calculation. Preview delivery is an estimate for one item; checkout uses the actual cart and pincode.

## Code

- Backend `controllers/pricingController.js`, `routes/pricingRoutes.js`, `utils/pricingPreview.js`; endpoint constants and generated inventory/documentation updated.
- Existing admin preview now includes active selling/default-delivery totals.
- Frontend `src/components/common/SellingPricePreview.jsx`: debounced server preview; output only, no generic input builder.
- Automatic preview added to vendor painting/craft create/edit forms, customer sale/second-hand submission and approved listing editing. Booking and collaboration forms have no product pricing preview.
- Admin GST preview prominently displays the active calculation above the historical comparison cases. Commerce settings explains which options implement base + commission, then GST.

## Verification

- `npm run test:unit`: 576 passed, 0 failed/skipped.
- Added pricing arithmetic, decimal rounding, editable rates, zero commission, preview privacy, forged vendor selection and error-path tests.
- Live authenticated preview and a Rs1000 painting checkout quote both returned Rs1255 at pincode 800023. Anonymous customer preview returned 401. No live order or payment was created for this check.
- Frontend build and targeted lint passed.
- Browser verification output: frontend `outputs/commission-browser-verification.json` (created after browser checks).

Backup before changes: `outputs/private/commission-fix-20261214-145924/`, containing backend/frontend source archives and private commerce settings snapshot. Do not commit this directory or its settings backup.
