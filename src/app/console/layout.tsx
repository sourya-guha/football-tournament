import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ConsoleProvider } from "@/components/console/provider";

export const metadata: Metadata = { title: "Match console", robots: { index: false } };

/** Each page checks the role itself, because Next.js does not run a layout again when moving between pages. */
export default function ConsoleLayout({ children }: { children: ReactNode }) {
  return <ConsoleProvider>{children}</ConsoleProvider>;
}
