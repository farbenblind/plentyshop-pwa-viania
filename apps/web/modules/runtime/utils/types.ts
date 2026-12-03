export type MatomoWindow = Window & { _mtm?: Record<string, unknown>[] };

/** Brevo tracker command queue (window.Brevo): commands are pushed as arrays. */
export type BrevoQueue = unknown[][];

export type BrevoWindow = Window & { Brevo?: BrevoQueue };
