import type { Order } from '@plentymarkets/shop-api';
import { orderGetters } from '@plentymarkets/shop-api';
import { BREVO_COOKIE_NAME, BREVO_SDK_URL } from '../utils/brevo';
import type { BrevoQueue, BrevoWindow } from '../utils/types';

const SENT_STORAGE_KEY = 'brevoTrackedOrders';

const readSent = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(SENT_STORAGE_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
};

const markSent = (orderId: string) => {
  try {
    localStorage.setItem(SENT_STORAGE_KEY, JSON.stringify([...readSent(), orderId].slice(-20)));
  } catch {
    // storage blocked: worst case a reload sends the event again
  }
};

/** Loads Brevo's tracker once. Commands pushed before it has loaded are queued by Brevo. */
const loadBrevo = (clientKey: string): BrevoQueue => {
  const brevoWindow = window as BrevoWindow;
  if (!brevoWindow.Brevo) {
    brevoWindow.Brevo = [['init', { client_key: clientKey }]];
    const script = document.createElement('script');
    script.src = BREVO_SDK_URL;
    script.async = true;
    document.head.appendChild(script);
  }
  return brevoWindow.Brevo;
};

const buildOrderEvent = (order: Order) => {
  const totals = orderGetters.getTotals(order);
  const orderId = orderGetters.getId(order);
  return {
    id: `order:${orderId}`,
    data: {
      order_id: orderId,
      total: orderGetters.getTotal(totals),
      shipping: orderGetters.getShippingAmount(totals),
      currency: orderGetters.getCurrency(order),
      url: window.location.origin,
      items: orderGetters.getItems(order).map((item) => ({
        id: orderGetters.getItemVariationId(item),
        name: orderGetters.getItemName(item),
        quantity: orderGetters.getItemQty(item),
        price: orderGetters.getItemPrice(item),
      })),
    },
  };
};

/**
 * Sends an "order_completed" event to Brevo from the confirmation page, but only after the
 * visitor accepted Brevo in the cookie bar (the tracker isn't loaded before that). Also fires
 * if consent is given while the confirmation page is open. Each order is sent only once.
 *
 * Without a client key the server never registers the cookie, so consent stays false
 * and nothing is loaded or sent.
 */
export default defineNuxtPlugin({
  parallel: true,
  setup() {
    const clientKey = useRuntimeConfig().public.brevoClientKey as string;
    if (!clientKey) return;

    const route = useRoute();
    const { consent } = useCookieConsent(BREVO_COOKIE_NAME);
    const { data: order } = useCustomerOrder('soft-login');

    const track = () => {
      if (!consent.value || !order.value || !route.path.includes(paths.confirmation)) return;

      const orderId = orderGetters.getId(order.value);
      const email = orderGetters.getOrderEmail(order.value);
      if (!orderId || !email || readSent().includes(orderId)) return;

      loadBrevo(clientKey).push(['track', 'order_completed', { email }, buildOrderEvent(order.value)]);
      markSent(orderId);
    };

    watch([consent, order, () => route.fullPath], track, { immediate: true });
  },
});
