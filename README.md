# RoboShop · Robotics Club Shop

RoboShop uses the dedicated Supabase project for live authentication, products, orders, expenses and shop settings.

## Pages
- `index.html`: parent shop.
- `index.html?view=tic`: Teacher-in-Charge dashboard.
- `index.html?view=exco`: EXCO dashboard.
- `index.html?view=admin`: Owner/Admin dashboard and staff account manager.
- `owner-setup.html`: one-time activation of the initial Owner/Admin account.

## Staff access
- Owner/Admin creates individual TIC and EXCO accounts with separate emails and temporary passwords.
- Owner/Admin can change staff email addresses, reset passwords, disable/enable accounts and delete accounts.
- Staff roles are stored in trusted Supabase `app_metadata`; role controls are enforced server-side and by database RLS.
- The Edge Function `staff-admin` uses the server-only Supabase secret and never exposes it to the browser.
- Passwords are not stored in application tables or source code.

## Important
- The one-time Owner setup code expires after 24 hours and can be used once.
- Use a unique password of at least 12 characters. Share temporary passwords privately.
- Have the school's authorised adult oversee real orders, bank details, payment confirmations and financial records.
- A payment reference is not proof of payment; the TIC must verify receipt with the school.
