import type { Metadata } from "next";
import Image from "next/image";
import { CREDIT, PageShell } from "@/components/shell";
import { cx } from "@/components/ui/cx";
import { headerAccount } from "@/lib/server/account";

export const metadata: Metadata = { title: "Organizers", description: "The people who run the Boots & Brotherhood Cup." };

interface Group { role: string; /** On a laptop the cards share one row of six. */ span?: string; /** Photos are in public/organizers, 600 x 750. */ people: [name: string, photo: string][] }
const HEAD: Group = { role: "Head Organizer", people: [["Deepro Sarkar", "deepro-sarkar"]] };
const REST: Group[] = [
  { role: "Co-Organizers", span: "lg:col-span-2", people: [["Pathikrit Patra", "pathikrit-patra"], ["Arkaprabha Mandal", "arkaprabha-mandal"]] },
  { role: "Ground Volunteers", span: "lg:col-span-3", people: [["Avinaba Mitra", "avinaba-mitra"], ["Arkadeep Nandi", "arkadeep-nandi"], ["Gourav Nath", "gourav-nath"]] },
  { role: "Tech Coordinator", people: [["Joydeep Mondal", "joydeep-mondal"]] },
];

function People({ group, first = false }: { group: Group; first?: boolean }) {
  return (
    <section className={group.span}>
      <h2 className={cx("headline text-center text-2xl whitespace-nowrap text-lime md:text-3xl", !first && "lg:text-[1.625rem]")}>{group.role}</h2>
      <ul className="mt-4 flex flex-wrap justify-center lg:flex-nowrap gap-4 lg:gap-4">
        {group.people.map(([name, photo]) => (
          <li key={photo} className={cx("overflow-hidden rounded-card bg-surface", first ? "w-64 md:w-72" : "w-[calc(50%-0.5rem)] max-w-56 lg:max-w-none lg:flex-1")}>
            <Image src={`/organizers/${photo}.webp`} alt="" width={600} height={750} unoptimized loading={first ? "eager" : "lazy"} className="aspect-4/5 w-full object-cover" />
            <p className={cx("headline px-3 py-3 text-center text-balance", first ? "text-2xl md:text-3xl" : "text-xl")}>{name}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function OrganizersPage() {
  return (
    <PageShell account={await headerAccount()} className="pb-0!">
      <div className="night page-bleed page-top pt-6 pb-12 md:pt-12 md:pb-16">
        <header className="mb-8 text-center md:mb-10">
          <h1 className="headline text-title">Organizers</h1>
          <p className="mt-1 text-muted">{CREDIT}.</p>
        </header>
        <People group={HEAD} first />
        <div className="mt-12 grid gap-12 lg:grid-cols-6 lg:gap-4">
          {REST.map((g) => <People key={g.role} group={g} />)}
        </div>
      </div>
    </PageShell>
  );
}
