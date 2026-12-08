# Vero Vin — secure payment setup

The checkout page is built for a static GitHub Pages website. It uses **provider-hosted payment links**, so the website never collects card numbers or CVC values itself.

## Before switching payments on

1. Confirm that the current checkout price of A$99.00 matches Vero Vin's real report price. This amount comes from the supplied reference video and must match the amount created in the merchant dashboard before accepting live orders.
2. Use your own merchant accounts, with the legal business identity, payout bank account, email receipts and refund/cancellation terms completed.
3. In Stripe, create a one-time Payment Link for the Vero Vin Vehicle History Report at A$99.00 AUD. Enable card payments, Google Pay and Link where eligible, and enable promotion codes only if Vero Vin intends to accept coupons. Stripe's hosted Checkout shows payment methods according to account settings, customer device and browser.
4. Set the Stripe after-payment redirect to your live site's `payment-success.html` page. If your provider supports a cancel/return URL, use `payment-cancelled.html`.
5. In your PayPal Business account, create a payment link for the same report and configure its return/brand settings as available.
6. Open `assets/js/payment-config.js` and paste the actual Stripe Payment Link and optional PayPal Business link into `stripePaymentLink` and `paypalPaymentLink`. These are public destination URLs; **never paste secret API keys here**. The home form now moves directly to the full billing/order checkout before this link is set, but Place Order will correctly stop rather than pretend a payment has been made.
7. Re-check the configured product name, AUD price, terms, refund policy and report delivery promise in both provider dashboards.

## Test safely before accepting real payments

- Use your payment provider's test/sandbox mode first where supported.
- Confirm mobile checkout works, test a successful payment and a cancelled payment, and verify that the payment appears in the correct merchant dashboard.
- Configure receipts and customer-support contact details.
- Fulfil reports only after checking a completed payment in the provider dashboard. The static return page is not itself proof of payment.

## Important data-provider requirement

Payment integration only collects money. It does **not** create vehicle-history records or query the PPSR. Before selling reports automatically, Vero Vin needs a genuine report-data source/process, the correct permissions or provider agreement, an accurate report product description, and a way to fulfil and support each order.

## Files involved

- `checkout.html` — order summary and payment options.
- `assets/js/payment-config.js` — paste real merchant payment links here.
- `assets/js/main.js` — order reference, report request submission and checkout routing.
- `payment-success.html` and `payment-cancelled.html` — payment-provider return pages.

Official setup references:
- Stripe Checkout: https://stripe.com/au/payments/checkout
- Stripe Payment Links: https://stripe.com/au/checkout/payment-links
- PayPal Payment Links and Buttons: https://developer.paypal.com/payment-links-buttons/overview


## Current flow in this version

- Home form validates vehicle type, VIN/rego, make/model, customer name and email, then opens `checkout.html` immediately.
- Checkout pre-fills the vehicle/customer details and shows billing fields, the A$99.00 AUD order summary, coupon entry, terms acceptance, and the Stripe/PayPal provider choice.
- Place Order will send the billing/order details through Web3Forms and redirect only if the selected payment-provider link is valid and configured.
- Card numbers and CVC are not collected by the Vero Vin static site; the payment page is hosted by the payment provider.
- The static website does not yet write orders into Supabase or verify a Stripe webhook. Before automated fulfilment, connect the correct Supabase project, store orders with server-side access controls, and verify provider webhooks from an Edge Function.
