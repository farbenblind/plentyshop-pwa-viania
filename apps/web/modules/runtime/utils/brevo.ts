/**
 * Brevo tracker client key (Brevo > Automation > Settings > Tracking code, the `client_key` value).
 * This key is public by design (it can only send tracking events), so it may live in the repo.
 * Never put the secret REST API key (xkeysib-…) here.
 * Leave empty to disable Brevo tracking.
 */
export const BREVO_CLIENT_KEY = '76vlbiulc50nd6hhzg5v11b6';

/** Name of the Brevo entry in the cookie bar (also an i18n key). */
export const BREVO_COOKIE_NAME = 'CookieBar.marketing.cookies.brevo.name';

/** Cookie bar group the Brevo entry is registered in. */
export const BREVO_COOKIE_GROUP = 'CookieBar.marketing.label';

/** Brevo tracker loader script. */
export const BREVO_SDK_URL = 'https://cdn.brevo.com/js/sdk-loader.js';
