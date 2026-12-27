const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

// Loaded after the page, and only when switched on, so it never slows down the score.
if (dsn) {
  void Promise.all([import("@sentry/nextjs"), import("@/lib/error-reports")]).then(([Sentry, { COLLECT_NOTHING, scrubReport }]) =>
    Sentry.init({ dsn, dataCollection: COLLECT_NOTHING, tracesSampleRate: 0, beforeSend: scrubReport, beforeBreadcrumb: () => null }),
  );
}
