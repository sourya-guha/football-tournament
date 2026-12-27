import type { BrowserOptions } from "@sentry/nextjs";

/** Nothing about people or requests: a captain's request body holds their pick. */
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

/** Second line of defence: removes anything shaped like an email from a whole report. */
export const scrubReport = <T extends object>(event: T): T => JSON.parse(JSON.stringify(event).replace(EMAIL, "[email]")) as T;
