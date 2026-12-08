/* Public payment destination config.
 * These are payment URLs only. Never put Stripe secret keys or card data here.
 * The Stripe link must charge exactly A$99.00 once and enable card, Google Pay,
 * Link and promotion codes as appropriate in the Stripe Dashboard.
 */
window.VERO_VIN_PAYMENTS = Object.freeze({
  stripePaymentLink: "",
  paypalPaymentLink: "",
  currency: "AUD",
  amountAUD: "99.00",
  reportName: "Vero Vin Vehicle History Report"
});
