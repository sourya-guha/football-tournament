import type { Metadata } from "next";
import { PageShell } from "@/components/shell";
import { headerAccount } from "@/lib/server/account";

export const metadata: Metadata = { title: "Gallery", description: "Pictures from the day." };

export default async function GalleryPage() {
  return <PageShell title="Gallery" account={await headerAccount()}><p>Pictures from the day will be shown here.</p></PageShell>;
}
