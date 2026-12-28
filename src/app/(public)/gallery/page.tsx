import type { Metadata } from "next";
import { GalleryView } from "@/components/gallery/gallery-view";
import { CREDIT, PageShell } from "@/components/shell";
import { headerAccount } from "@/lib/server/account";
import { publicGallery } from "@/lib/server/gallery";

export const metadata: Metadata = { title: "Gallery", description: "Pictures from Season 1." };

export default async function GalleryPage() {
  const [account, gallery] = await Promise.all([headerAccount(), publicGallery()]);
  return (
    <PageShell account={account}>
      <header className="mb-6 pt-4 md:pt-10">
        <h1 className="headline text-title">Gallery</h1>
        <p className="mt-1 text-muted">Pictures from Season 1. {CREDIT}.</p>
      </header>
      <GalleryView initial={gallery} admin={account?.role === "admin"} />
    </PageShell>
  );
}
