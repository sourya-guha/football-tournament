import type { Metadata } from "next";
import Image from "next/image";
import { PageShell } from "@/components/shell";
import { cx } from "@/components/ui/cx";
import { headerAccount } from "@/lib/server/account";
import s from "./organizers.module.css";

export const metadata: Metadata = { title: "Organizers", description: "Who runs the Boots & Brotherhood Cup, and who to go to when you need help." };

/** Photos are public/organizers/<photo>-portrait.webp, 600 x 800, or 900 x 1000 for the head organizer. */
interface Person { first: string; last: string; photo: string }
/** `help` is left out for a role nobody needs to go to with a problem. */
interface Role { title: string; does: string; help?: { goTo: string; when: string[] }; people: [Person, ...Person[]] }

const HEAD: Role = {
  title: "Head Organizer",
  does: "Runs the whole day and has the last word when something has to be decided.",
  help: { goTo: "Deepro", when: ["The referee and captains cannot settle a dispute", "The fixture or a kickoff time has to change", "Nobody else can answer your question"] },
  people: [{ first: "Deepro", last: "Sarkar", photo: "deepro-sarkar" }],
};
const CO: Role = {
  title: "Co-Organizers",
  does: "Work alongside the head organizer and keep the six teams and the schedule on time.",
  help: { goTo: "them", when: ["Your team is running late or a player is missing", "You have a question about your squad or the rules", "You want to know when and who you play next"] },
  people: [{ first: "Pathikrit", last: "Patra", photo: "pathikrit-patra" }, { first: "Arkaprabha", last: "Mandal", photo: "arkaprabha-mandal" }],
};
const GROUND: Role = {
  title: "Ground Volunteers",
  does: "At the pitch side all day, looking after the players and everyone who comes to watch.",
  help: { goTo: "them", when: ["Someone is hurt or feeling unwell", "You need a ball, bibs or drinking water", "You have lost something or cannot find your way"] },
  people: [{ first: "Avinaba", last: "Mitra", photo: "avinaba-mitra" }, { first: "Arkadeep", last: "Nandi", photo: "arkadeep-nandi" }, { first: "Gourav", last: "Nath", photo: "gourav-nath" }],
};
const TECH: Role = {
  title: "Tech Coordinator",
  does: "Looks after this website, the live scores and everyone’s accounts.",
  help: { goTo: "Joydeep", when: ["You cannot log in, or the mail has not come", "A score, scorer or name is wrong on the site", "A captain cannot save the team’s gamble"] },
  people: [{ first: "Joydeep", last: "Mondal", photo: "joydeep-mondal" }],
};
const PATRON: Role = {
  title: "Patron",
  does: "Stands behind the Boots & Brotherhood Cup and the people who run it.",
  people: [{ first: "Chandrajit", last: "Ghosh", photo: "chandrajit-ghosh" }],
};

function About({ role }: { role: Role }) {
  return (
    <div className={s.about}>
      <h2 className={s.role}>{role.title}</h2>
      <p className={s.does}>{role.does}</p>
      {role.help && (
        <>
          <h3 className="headline mt-6 mb-2 text-xl text-accent">Go to {role.help.goTo} when</h3>
          <ul className={s.when}>
            {role.help.when.map((w) => <li key={w}>{w}</li>)}
          </ul>
        </>
      )}
    </div>
  );
}

/** A photo in a frame drawn by hand. The name is always beside it, so the picture needs no words of its own. */
function Portrait({ photo, first = false }: { photo: string; first?: boolean }) {
  return (
    <div className={s.portrait}>
      <svg aria-hidden="true" viewBox="0 0 300 400" preserveAspectRatio="none" className={s.frame}>
        <path vectorEffect="non-scaling-stroke" d="M4 9C90 2 210 6 297 3C294 120 300 270 296 397C200 393 90 400 3 395C7 270 0 130 5 1" />
      </svg>
      <Image src={`/organizers/${photo}-portrait.webp`} alt="" width={first ? 900 : 600} height={first ? 1000 : 800} unoptimized loading={first ? "eager" : "lazy"} fetchPriority={first ? "high" : undefined} />
    </div>
  );
}

/** One person with a section of their own, the name running over the photo. */
function Star({ role, flip = false }: { role: Role; flip?: boolean }) {
  const [{ first, last, photo }] = role.people;
  return (
    <div className={cx(s.star, flip && s.flip)}>
      <Portrait photo={photo} first={role === HEAD} />
      <p className={s.starName}>{first} <span>{last}</span></p>
      <About role={role} />
    </div>
  );
}

function Crowd({ role }: { role: Role }) {
  return (
    <ul className={cx(s.crowd, role.people.length === 3 && s.three)}>
      {role.people.map(({ first, last, photo }) => (
        <li key={photo}>
          <Portrait photo={photo} />
          <p className={s.name}>{first} <span>{last}</span></p>
        </li>
      ))}
    </ul>
  );
}

/** The page is a coach's tactics board: chalk pitch lines behind the people, and a run of play from role to role. */
export default async function OrganizersPage() {
  return (
    <PageShell account={await headerAccount()} className="pb-0!">
      <div className="night page-top">
        <section className={cx("page-bleed", s.section, s.head)}>
          <h1 className="headline mb-8 text-2xl lg:mb-10 lg:text-[2.5rem]">Organizers</h1>
          <Star role={HEAD} />
        </section>
        <section className={cx("page-bleed", s.section, s.co)}>
          <About role={CO} />
          <Crowd role={CO} />
        </section>
        <section className={cx("page-bleed", s.section, s.ground)}>
          <About role={GROUND} />
          <Crowd role={GROUND} />
        </section>
        <section className={cx("page-bleed", s.section, s.tech)}>
          <Star role={TECH} flip />
        </section>
        <section className={cx("page-bleed", s.section, s.patron)}>
          <Star role={PATRON} />
        </section>
      </div>
    </PageShell>
  );
}
