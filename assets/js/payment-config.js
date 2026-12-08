/* Public checkout configuration only.
 * Paste links created in your own merchant dashboards here.
 * NEVER put Stripe secret keys, PayPal client secrets, or card details in this file.
 */
window.VERO_VIN_PAYMENTS = Object.freeze({
  stripePaymentLink: "", // Example: https://buy.stripe.com/your_live_payment_link
  paypalPaymentLink: "", // Your PayPal Business payment link
  currency: "AUD",
  reportName: "Vero Vin Vehicle History Report"
});
