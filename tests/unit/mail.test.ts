import { afterEach, describe, expect, it, vi } from "vitest";
import { composeMail, siteAddress } from "@/lib/server/mail";
import { inboxOf, networkOf } from "@/lib/server/mail-links";

afterEach(() => vi.unstubAllEnvs());

describe("mails", () => {
  it("say the same in HTML and in plain text, and escape what is put in", async () => {
    for (const kind of ["signup", "existing", "reset"] as const) {
      const { subject, html, text } = await composeMail(kind, "https://cup.example/x#abc");
      expect(subject).toContain("Boots & Brotherhood Cup");
      expect(html.match(/href="https:\/\/cup\.example\/x#abc"/g)).toHaveLength(2);
      expect(text).toContain("https://cup.example/x#abc");
      expect(text).not.toMatch(/&#|&amp;|<%/);
    }
    const { html } = await composeMail("reset", 'https://x"><script>');
    expect(html).not.toContain("<script>");
  });
});

describe("the site's address in a mail", () => {
  const address = (site: string, vercel = "", mode = "production") => {
    vi.stubEnv("SITE_URL", site);
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", vercel);
    vi.stubEnv("NODE_ENV", mode);
    return siteAddress();
  };
  it("is the one that was set, then Vercel's, and never a guess on the live site", () => {
    expect(address("https://cup.example/some/page")).toBe("https://cup.example");
    expect(address("", "cup.vercel.app")).toBe("https://cup.vercel.app");
    expect(address("", "")).toBeNull();
    expect(address("", "", "development")).toBe("http://127.0.0.1:3101");
    for (const bad of ["http://cup.example", "cup.example", "javascript:alert(1)"]) expect(address(bad)).toBeNull();
  });
});

it("spellings of one inbox share a limit", () => {
  const gmail = (name: string) => `${name}@gmail.com`; // whole addresses would stop the push to GitHub
  expect(new Set([gmail("a.b"), gmail("ab+cup"), "ab@googlemail.com"].map(inboxOf))).toEqual(new Set([gmail("ab")]));
  expect(inboxOf("a.b+cup@college.example")).toBe("a.b@college.example");
});

it("a network is an IPv4 address or an IPv6 block", () => {
  expect(networkOf("203.0.113.7, 10.0.0.1")).toBe("203.0.113.7");
  expect(networkOf("2001:db8:1:2:3:4:5:6")).toBe("2001:db8:1:2");
  expect(networkOf("2001:db8::1")).toBe("2001:db8:0:0");
  expect(networkOf(null)).toBeNull();
});
