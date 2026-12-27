import type { BrowserOptions } from "@sentry/nextjs";

/** Nothing about people or requests: a request body at half time holds a gamble code. */
export const COLLECT_NOTHING: NonNullable<BrowserOptions["dataCollection"]> = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [],
  urlQueryParams: false,
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
};

const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g;

/** Second line of defence: removes anything shaped like a gamble code or an email from a whole report. */
export function scrubReport<T extends object>(event: T): T {
  // UUIDs contain code-shaped pieces, so they are matched first and kept: they are how reports are traced.
  const text = JSON.stringify(event).replace(
    /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b|\b[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}\b/gi,
    (m) => (m.length === 36 ? m : "[code]"),
  );
  return JSON.parse(text.replace(EMAIL, "[email]")) as T;
}
