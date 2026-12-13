# Vero Vin — forms, checkout and payment handoff

This repository is a static GitHub Pages website. Never add a payment secret key, Supabase secret/service-role key, or card data to these public files.

## Current configuration

- Report price shown on the site: **A$79.00 AUD**.
- assets/js/payment-config.js currently contains the Whop destination https://whop.com/verovinreports/car-history-reports.
- stripePaymentLink is currently empty. Stripe-hosted card and express checkout are therefore **not configured**.
- The live Whop destination, its published product/plan, currency, price, payout setup, receipts, refunds and supported payment methods must be verified in the Whop dashboard before treating checkout as production-ready.
- The current configured Whop URL has not been live-tested from this environment. Use the exact active checkout/purchase link copied from Whop, rather than assuming a product page is the checkout.

## Current customer form flow

1. The homepage vehicle request validates the required fields, generates an order reference, saves a pending-order copy in browser session storage, sends the submission through Web3Forms, and writes a row to public.vr_customer_entries in Supabase.
2. If both services accept the homepage submission, the customer goes to request-received.html. That page displays the reference and automatically redirects to the configured Whop destination after a few seconds.
3. The contact form sends a Web3Forms notification and saves a contact row in Supabase. It then shows a link for the customer to continue to the Whop destination.
4. If the customer uses checkout.html directly, its billing form sends a Web3Forms notification and writes a checkout row in Supabase. It opens the Stripe Payment Link when stripePaymentLink has a valid HTTPS Stripe URL; otherwise it falls back to the configured Whop destination.
5. Customer entries are visible from the separate employee pages q7m4k9.html (Hammad) and p3x8v2.html (Anas), after the respective Supabase Auth account and vr_staff_profiles row are verified.

## Important limitations to verify before launch

- The current Google Pay, Apple Pay and Link buttons on checkout.html only launch Stripe checkout when a Stripe Payment Link is configured. With the current blank stripePaymentLink, those buttons tell the customer to continue through the billing form instead; they do not select a wallet payment method.
- The coupon input does not validate a discount itself. The current checkout only passes a code to Stripe when a valid Stripe Payment Link is configured. It is not a confirmed discount on the Whop fallback.
- The current Whop redirect does not pass the order reference or customer email as verified checkout metadata. Reconcile payments manually against Whop's transaction details unless a supported provider integration is set up and tested.
- payment-success.html is a customer information page, not proof of payment. A customer can open a static return page directly. Do not mark an order paid or fulfil a report from the return-page visit alone.
- There is no Supabase Edge Function or payment-provider webhook deployed in the current project. The site does not automatically verify a Whop or Stripe payment event or automatically mark a request as paid.
- Public forms can write new rows with the Supabase publishable key under Row Level Security; only active authenticated employee profiles are allowed to read customer entries. Before high-volume launch, consider server-side anti-abuse/rate limiting and monitoring for spam entries.
- Web3Forms sends email to the recipient configured for the access key in the Web3Forms account. The public access key in the static site is intended for browser use; verify the destination inbox and send a real test submission before launch.
- A submitted vehicle report request is not itself a live PPSR search or proof that a report has been generated. Ensure the real vehicle-data source, coverage, permissions and fulfilment process are in place before accepting report orders.

## Official setup references

- Stripe Payment Links: https://stripe.com/payments/payment-links
- Stripe wallets: https://docs.stripe.com/payments/wallets
- Supabase API keys: https://supabase.com/docs/guides/getting-started/api-keys
- Web3Forms access key and troubleshooting: https://docs.web3forms.com/getting-started/installation
- Whop purchase URL / checkout plan examples: https://docs.whop.com/api-reference/plans/create-plan
