# Vero Vin — Whop-only checkout, forms and private staff access

This repository is a static GitHub Pages website. The current requested payment provider is **Whop**. Stripe is intentionally disabled. Never add payment secret keys, Supabase secret/service-role keys, or card data to public website files.

## Current payment configuration

- The site displays a report price of **A$79.00 AUD**.
- `assets/js/payment-config.js` keeps the legacy Whop link for older pages and configures the new embedded Whop Elements checkout on `payment.html` with plan ID `plan_7KaeNPLB9pOEy` (provided for this change).
- **Before live sales, verify this plan in the Australia Whop dashboard**: it must be the Australian vehicle report product, priced and billed in AUD at the intended amount. The plan ID was also used in the separate Global-site context, and GitHub access cannot confirm its Whop owner, price or currency. The embedded plan itself controls what is charged.
- `stripePaymentLink` is empty, and the checkout code now keeps Stripe disabled even if a URL is later pasted into that setting. Do not activate Stripe unless the owner explicitly asks to change providers.
- Verify in Whop that the exact URL is an active purchase/checkout link for the correct product/plan, at the correct currency and price, with the expected receipt, refund and payout settings. The link has not been live-tested from this environment.
- Customers complete payment through Whop Elements embedded on `payment.html`. Card, Apple Pay and Google Pay availability depends on the Whop plan/account, supported device/browser and domain registration. Register the production site domain for Apple Pay/Google Pay in Whop as required, and test on real supported devices. The method badges on the page are informational only; the embedded checkout is the source of actual available methods.

## Customer form flow

1. The homepage vehicle form validates the required fields, creates an order reference, sends the request through Web3Forms and attempts to save a row to `public.vr_customer_entries` in Supabase.
2. If both services accept the request, the homepage routes the customer to `payment.html`. It shows a 10-second request-preparation progress animation, then mounts the embedded Whop Elements checkout and attaches the order reference as payment metadata. This progress is not a real vehicle-data search or report-generation process.
3. The contact form sends a Web3Forms notification, attempts to save a `contact` row in Supabase and displays a link to Whop.
4. The checkout billing form sends a Web3Forms notification, attempts to save a `checkout` row in Supabase, then opens Whop. It does not collect card details on the Vero Vin page.
5. If the Supabase save or Web3Forms submission fails, the customer-facing form displays an error rather than claiming the combined request was accepted.

## Private staff panels

- Hammad: `q7m4k9.html`
- Anas: `p3x8v2.html`
- On the About page, click the “Make your own call” card **14 consecutive times**, keeping gaps between clicks at five seconds or less. If there are two gaps longer than five seconds during the sequence, access locks until the page is reloaded.
- The trigger opens a full-screen employee selector. Each employee panel verifies the authenticated Supabase account against that employee's profile before showing customer entries.
- These filenames are obscure, not secret security controls. Supabase Auth and the row-level policies are the actual controls for customer data.

## Important limitations before accepting live orders

- A form request is not proof of payment, a live PPSR search, or a completed vehicle history report.
- There is no deployed Supabase Edge Function or payment-provider webhook in the current project. The website does not automatically verify a Whop payment event or mark customer entries as paid. Check the transaction in Whop and reconcile the order reference before fulfilment.
- The Whop redirect currently does not send the request reference or email as verified provider metadata. Use manual reconciliation unless a tested provider integration is added.
- Promotional-code input has been removed from checkout because discount validation is not configured for the Whop flow.
- Web3Forms sends notification email to the recipient configured for its access key. Confirm the destination inbox in the Web3Forms dashboard and send a real test form before launch.
- Public forms may create records using the publishable key under Row Level Security. Only active, authenticated employee profiles may read customer entries. For production, consider rate limiting, CAPTCHA/bot controls and monitoring for spam.
- A proper report-fulfilment process and the correct vehicle-data source/provider permissions must exist before the site can promise any particular PPSR result or report delivery.

## Reference links

- Whop documentation: https://docs.whop.com/
- Supabase API keys: https://supabase.com/docs/guides/getting-started/api-keys
- Supabase row-level security: https://supabase.com/docs/guides/database/postgres/row-level-security
- Web3Forms installation and troubleshooting: https://docs.web3forms.com/getting-started/installation
