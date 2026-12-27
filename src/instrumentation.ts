import type { Instrumentation } from "next";

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

export async function register() {
  if (!dsn) return;
  const [Sentry, { COLLECT_NOTHING, scrubReport }] = await Promise.all([import("@sentry/nextjs"), import("@/lib/error-reports")]);
  Sentry.init({ dsn, dataCollection: COLLECT_NOTHING, tracesSampleRate: 0, beforeSend: scrubReport, beforeBreadcrumb: () => null });
}

export const onRequestError: Instrumentation.onRequestError = async (...args) => {
  if (!dsn) return;
  const Sentry = await import("@sentry/nextjs");
  Sentry.captureRequestError(...args);
};
