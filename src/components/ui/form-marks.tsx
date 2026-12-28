import { cx } from "./cx";

export type FormResult = "W" | "D" | "L";
const WORDS: Record<FormResult, string> = { W: "won", D: "drew", L: "lost" };
const COLOURS: Record<FormResult, string> = { W: "bg-win-deep", D: "bg-[#4a5d85]", L: "bg-loss-deep" };

/** Results so far, oldest first: W, D and L on their colours. */
export function FormMarks({ form, className }: { form: FormResult[]; className?: string }) {
  if (form.length === 0) return <span className={className}><span aria-hidden>{"\u2013"}</span><span className="sr-only">None yet</span></span>;
  return (
    <span className={cx("inline-flex gap-1 align-middle", className)}>
      <span className="sr-only">{form.map((f) => WORDS[f]).join(", ")}</span>
      {form.map((f, i) => (
        <span key={i} aria-hidden className={cx("figures w-5.5 rounded-[4px] text-center text-sm leading-5.5 text-white", COLOURS[f])}>{f}</span>
      ))}
    </span>
  );
}
