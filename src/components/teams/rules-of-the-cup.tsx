import { cx } from "../ui/cx";
import { RULES } from "./rules";
import { RulesLinkAgain } from "./rules-link-again";
import styles from "./teams.module.css";

const OPEN_AT_FIRST = 2;

/** The phone menu links here, to /teams#rules. */
export function RulesOfTheCup() {
  return (
    <section id="rules" aria-labelledby="rules-title" className="pt-16 md:pt-20">
      <RulesLinkAgain />
      <h2 id="rules-title" className="headline text-section">Rules of the cup</h2>
      <p className="mt-1 mb-6 text-muted">Everything you need, in plain words.</p>
      <div className="grid gap-x-12 md:grid-cols-2">
        {RULES.map(({ id, title, ordered, intro, lines, note }, i) => {
          const List = ordered ? "ol" : "ul";
          return (
            <details key={id} open={i < OPEN_AT_FIRST} className={cx(styles.rule, "border-t-2 border-ink")}>
              <summary className="flex min-h-15 items-center justify-between gap-4 -outline-offset-3">
                <h3 className="headline text-xl">{title}</h3>
                <span aria-hidden className={cx(styles.plus, "font-headline text-2xl leading-none font-extrabold text-accent")}>+</span>
              </summary>
              <div className="max-w-[62ch] pb-5">
                {intro && <p className="mb-2">{intro}</p>}
                <List className={cx("flex flex-col gap-1 pl-5", ordered ? "list-decimal" : "list-disc")}>
                  {lines.map((line) => <li key={line}>{line}</li>)}
                </List>
                {note && <p className="mt-2">{note}</p>}
              </div>
            </details>
          );
        })}
      </div>
    </section>
  );
}
