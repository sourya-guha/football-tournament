import { VisitCounter } from "@/components/visits/visit-counter";

/** Every public page shows today's data, so none is built ahead of time. */
export const dynamic = "force-dynamic";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <VisitCounter />
      {children}
    </>
  );
}
