import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageShell } from "@/components/shell";
import { MotionDemos } from "./demos";

export const metadata: Metadata = { title: "Motion preview", robots: { index: false } };

export default function MotionPreview() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <PageShell title="Motion preview">
      <MotionDemos />
    </PageShell>
  );
}
