import { BREVO_COOKIE_GROUP, BREVO_COOKIE_NAME } from '../utils/brevo';

/**
 * Registers Brevo in the "Marketing" group of the cookie bar.
 * Cookies can only be registered on the server side.
 */
export default defineNuxtPlugin({
  parallel: true,
  setup() {
    // read on the server at run time, so a key set only in the runtime environment also works
    if (!useRuntimeConfig().public.brevoClientKey) return;

    useRegisterCookie().add(
      {
        name: BREVO_COOKIE_NAME,
        Provider: 'CookieBar.marketing.cookies.brevo.provider',
        Status: 'CookieBar.marketing.cookies.brevo.status',
        PrivacyPolicy: 'https://www.brevo.com/legal/privacypolicy/',
        Lifespan: 'Session',
        accepted: false,
      },
      BREVO_COOKIE_GROUP,
    );
  },
});
