import { useId, type ComponentProps, type ReactNode } from "react";
import { cx } from "./cx";
import { Icon } from "./icons";

export type FieldControlProps = { id: string; "aria-describedby"?: string; "aria-invalid"?: true };

/** Label, hint and error around one control: `<Field label="Name">{(p) => <Input {...p} />}</Field>` */
export function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  children: (props: FieldControlProps) => ReactNode;
  className?: string;
}) {
  const id = useId();
  const describedBy = cx(hint && `${id}-hint`, error && `${id}-error`);
  return (
    <div className={cx("flex flex-col gap-1", className)}>
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      )}
      {children({ id, "aria-describedby": describedBy || undefined, "aria-invalid": error ? true : undefined })}
      <div aria-live="polite">
        {error && (
          <p id={`${id}-error`} className="flex items-start gap-1 text-sm text-bad">
            <Icon name="alert" size={18} className="mt-px" />
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

const control =
  "min-h-tap w-full rounded-control border border-muted bg-page px-3 text-base text-ink placeholder:text-muted " +
  "disabled:opacity-50 aria-invalid:border-2 aria-invalid:border-bad";

export function Input({ className, ...rest }: ComponentProps<"input">) {
  return <input className={cx(control, "py-2", className)} {...rest} />;
}

export function Select({ className, children, ...rest }: ComponentProps<"select">) {
  return (
    <span className="relative block">
      <select className={cx(control, "appearance-none py-2 pr-10", className)} {...rest}>
        {children}
      </select>
      <Icon name="chevron" className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted" />
    </span>
  );
}
