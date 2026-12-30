# GoZE Supply — V15 working build

Mobile-first, local-first business workspace for recording customers, products, suppliers, sales, quotes, delivery estimates, expenses and activity.

## Included
- Customer, product and supplier records (name, phone, address where applicable).
- Sales with stock deduction, order status changes, cancellation stock restoration and deletion stock restoration.
- Quotes that can be converted into sales.
- Expense tracking and delivery-cost calculator.
- English and Spanish interface dictionaries.
- Local profile, currency and business settings.
- JSON backup/restore and CSV export.
- PWA manifest, icons and service worker.

## Important limitations
- Data is stored in this browser/device using localStorage. There is no cloud sync, online user authentication, multi-device sync, live maps, automatic WhatsApp messaging or payment processing.
- The profile is a local workspace label, not a secure account.
- Delivery pricing is a configurable estimate; it does not fetch live routes or traffic.
- This build has passed JavaScript syntax, archive integrity, manifest JSON and local asset-reference checks. It has not been tested end-to-end on a physical iPhone or against real customer data.

## Deploy
Upload the contents of this folder to the root of the GitHub Pages repository. Keep `index.html`, `app.js`, `styles.css`, `sw.js`, `manifest.webmanifest` and the `assets` folder together.

## Data safety
Use Settings → Download backup before changing devices or clearing Safari website data. Restoring a backup replaces the current local workspace data.
