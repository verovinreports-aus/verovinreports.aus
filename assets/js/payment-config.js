/* Public payment destination config only.
 * Paste the Payment Link created in Vero Vin's Stripe Dashboard below.
 * Never paste secret keys, card data, or API credentials into this public file.
 */
window.VERO_VIN_PAYMENTS = Object.freeze({
  stripePaymentLink: "",
  currency: "AUD",
  amountAUD: "79.00",
  reportName: "Vero Vin PPSR Certified History Check"
});
