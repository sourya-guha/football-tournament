import { expect, it } from "vitest";
import { scrubReport } from "@/lib/error-reports";

it("removes emails anywhere in a report, and keeps ids", () => {
  const id = "3f2b8c1e-9a4d-4c6b-8e21-7d5a0b9c1f33";
  const clean = JSON.stringify(scrubReport({ message: "bad a.b@example.com", extra: { deep: ["someone@example.com"] }, id }));
  expect(clean).not.toContain("example.com");
  expect(clean).toContain(id);
});
