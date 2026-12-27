import { expect, it } from "vitest";
import { generateCode } from "@/lib/gamble/crypto";
import { scrubReport } from "@/lib/error-reports";

it("removes gamble codes and emails anywhere in a report, and keeps ids", () => {
  const code = generateCode();
  const id = "3f2b8c1e-9a4d-4c6b-8e21-7d5a0b9c1f33";
  const clean = JSON.stringify(scrubReport({ message: `bad ${code}`, extra: { deep: [code.toLowerCase(), "someone@example.com"] }, id }));
  expect(clean).not.toContain(code);
  expect(clean).not.toContain(code.toLowerCase());
  expect(clean).not.toContain("someone@example.com");
  expect(clean).toContain(id);
});
