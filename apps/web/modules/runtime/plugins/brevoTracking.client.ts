import type { AddressData, CategoryTreeItem, Order, Product } from '@plentymarkets/shop-api';
import { categoryTreeGetters, orderGetters } from '@plentymarkets/shop-api';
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

const EMAIL_OPTION_TYPE = 5;

const getAddressEmail = (address?: AddressData | null) =>
  address?.options?.find((option) => option.typeId === EMAIL_OPTION_TYPE)?.value ?? '';

/** Billing address first (that's the buyer), delivery address as fallback. */
const getEmail = (order: Order) =>
  getAddressEmail(order.order?.billingAddress) || orderGetters.getOrderEmail(order);

/** Date part of the order's creation time as JJJJ-MM-TT, in the shop's time zone. */
const getOrderDate = (order: Order) => order.order?.createdAt?.slice(0, 10) ?? '';

const toAbsoluteUrl = (path: string | null) => (path ? new URL(path, window.location.origin).href : '');

/** Contact attributes Brevo stores on the customer. Plenty keeps first name in name2, last name in name3. */
const buildContact = (order: Order, email: string) => {
  const billing = order.order?.billingAddress;
  return {
    email,
    FIRSTNAME: billing?.name2 ?? '',
    LASTNAME: billing?.name3 ?? '',
    LAST_ORDER_DATE: getOrderDate(order),
  };
};

/** Walks the category tree along the URL's folders and returns the deepest category that matches. */
const findCategoryByPath = (tree: CategoryTreeItem[], path: string | null) => {
  const slugs = (path ?? '').split('/').filter(Boolean).slice(0, -1); // last part is the product itself
  let level = tree;
  let found: CategoryTreeItem | null = null;
  for (const slug of slugs) {
    const match = level.find((category) => categoryTreeGetters.getSlug(category) === slug);
    if (!match) break;
    found = match;
    level = match.children ?? [];
  }
  return found;
};

/**
 * The order's product data often has no category, so the default category is looked up in the
 * shop's category tree, with the product URL's folders as a fallback.
 */
const getCategory = (tree: CategoryTreeItem[], product: Product | undefined, path: string | null) => {
  const defaultCategory = product?.defaultCategories?.[0];
  if (defaultCategory?.name) return defaultCategory.name;
  const category =
    (defaultCategory && categoryTreeGetters.findCategoryById(tree, defaultCategory.id)) ||
    findCategoryByPath(tree, path);
  return category ? categoryTreeGetters.getName(category) : '';
};

const buildOrderEvent = (order: Order, tree: CategoryTreeItem[]) => {
  const totals = orderGetters.getTotals(order);
  const orderId = orderGetters.getId(order);
  return {
    id: `order:${orderId}`,
    data: {
      order_id: orderId,
      date: getOrderDate(order),
      total: orderGetters.getTotal(totals),
      shipping: orderGetters.getShippingAmount(totals),
      currency: orderGetters.getCurrency(order),
      url: window.location.origin,
      items: orderGetters.getItems(order).map((item) => {
        const variationId = orderGetters.getItemVariationId(item);
        const product = order.variations?.[variationId] as Product | undefined;
        const path = orderGetters.getOrderVariationPath(order, item);
        return {
          id: String(product?.item?.id ?? ''),
          variant_id: String(variationId),
          name: orderGetters.getItemName(item),
          category: getCategory(tree, product, path),
          price: orderGetters.getItemPrice(item),
          quantity: orderGetters.getItemQty(item),
          url: toAbsoluteUrl(path),
          image: toAbsoluteUrl(orderGetters.getOrderVariationImage(order, item)),
        };
      }),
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
    const { data: categoryTree } = useCategoryTree();

    const track = () => {
      if (!consent.value || !order.value || !route.path.includes(paths.confirmation)) return;

      const orderId = orderGetters.getId(order.value);
      const email = getEmail(order.value);
      if (!orderId || !email || readSent().includes(orderId)) return;

      loadBrevo(clientKey).push([
        'track',
        'order_completed',
        buildContact(order.value, email),
        buildOrderEvent(order.value, categoryTree.value ?? []),
      ]);
      markSent(orderId);
    };

    watch([consent, order, () => route.fullPath], track, { immediate: true });
  },
});
