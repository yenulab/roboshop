# RoboShop · Robotics Club Shop

RoboShop is currently in **LOCAL TEST MODE**. This mode intentionally has no email fields, usernames, passwords, or login screens.

## Pages
- `index.html`: parent demo shop, basket and sample order form.
- `sir.html`: open Sir/Owner test dashboard focused first on parent orders, payment confirmations and financial summaries. Sir can also add, edit, show or hide packages, manage fake demo bank details and record demo expenses.
- `exco.html`: open EXCO test dashboard where EXCO can add, edit, show or hide packages, view sample orders and update fulfilment status.

## Test mode behavior
- All three pages use `demo.js`, not the Supabase-connected `app.js`.
- Sample orders, packages, expenses and settings are saved in the current browser's `localStorage`.
- Use the same browser and same browser profile to see a parent demo order appear in the Sir and EXCO demo dashboards, and to see packages added by EXCO or Sir on the parent shop.
- Different devices or browsers will not share the demo data.
- The top-of-page TEST MODE banner must remain visible while this mode is active.
- Bank details shown in demo mode are fake placeholders. Do not enter a real school bank account.
- Do not collect real student or parent details, send money, or use demo orders as real records.
- Use **Reset demo data** on the Sir dashboard to restore the sample products and clear demo orders and expenses.

## Production backend (not currently used by the pages)
A dedicated Supabase project has been created and its database schema installed. The original production-connected client remains in `app.js`, with its public configuration in `config.js`. The three pages currently load `demo.js` instead. Do not switch the pages back to `app.js` until secure Owner/Sir/EXCO accounts and approved school bank details are configured and tested.

## Future production security
- Do not create public unauthenticated access to real parent orders, student contact details, payment references, expense records or school bank details.
- Use secure role-based access with trusted `app_metadata` roles.
- The Owner should be able to configure the Sir account and the single shared EXCO team account.
- Shared EXCO credentials mean individual actions cannot be attributed to a particular EXCO member. Consider this limitation before real use.
- Never expose a Supabase secret/service-role key in browser code.

## Payment workflow (future production)
Parents may choose Pay at School or Bank Transfer. A bank-transfer order must remain pending until an authorised person verifies receipt. A submitted reference is not proof that money arrived. The financial balance should be calculated from confirmed income minus recorded expenses; it is not a live bank balance.
