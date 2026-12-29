"use client";

import { useState, useTransition, type FormEvent } from "react";
import { setPasswordAction, setRoleAction, setTeamColourAction } from "@/app/admin/actions";
import { Button, cx, EmptyState, Field, Input, Select, TeamShirt, useToast } from "@/components/ui";
import type { Role, Team } from "@/lib/types";

export interface Person { id: string; email: string; displayName: string; role: Role; teamId: number | null; /** Nobody has proved that the email is theirs. */ emailUnchecked?: boolean }
const ROLE_LABELS: Record<Role, string> = { viewer: "Viewer", captain: "Captain", admin: "Admin" };

function PersonRow({ person, teams }: { person: Person; teams: Team[] }) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const [role, setRole] = useState(person.role);
  const [teamId, setTeamId] = useState(person.teamId);
  const changed = role !== person.role || (role === "captain" && teamId !== person.teamId);
  const name = person.displayName || person.email;

  const save = () =>
    start(async () => {
      const result = await setRoleAction({ userId: person.id, role, teamId: role === "captain" ? teamId : null });
      toast(result.ok ? `${name} is now ${ROLE_LABELS[role].toLowerCase()}` : result.error, result.ok ? "success" : "error");
    });

  return (
    <li className="grid items-end gap-3 border-t border-line py-4 md:grid-cols-[1fr_11rem_15rem_7rem]">
      <div className="min-w-0 self-center">
        <p className="truncate font-semibold">{name}</p>
        {person.displayName && <p className="truncate text-sm text-muted">{person.email}</p>}
        {person.emailUnchecked && (
          <p className={cx("text-sm", changed && "font-bold text-danger")}>
            {changed ? "Ask them in person first: anyone could have typed this email." : "The email is not checked. A new password chosen by mail proves it."}
          </p>
        )}
        <SetPassword person={person} name={name} />
      </div>
      <Field label="Role">
        {(p) => (
          <Select {...p} value={role} onChange={(e) => setRole(e.target.value as Role)}>
            {Object.entries(ROLE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
        )}
      </Field>
      {role === "captain" ? (
        <Field label="Team">
          {(p) => (
            <Select {...p} value={teamId ?? ""} onChange={(e) => setTeamId(e.target.value ? Number(e.target.value) : null)}>
              <option value="">Choose a team</option>
              {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </Select>
          )}
        </Field>
      ) : <span className="hidden md:block" />}
      {changed && (
        <Button disabled={role === "captain" && !teamId} loading={pending} onClick={save}>
          {pending ? "Saving" : "Save"}
        </Button>
      )}
    </li>
  );
}

const INVALID = "Use at least 8 characters.";

/** Opens under the person's name, for someone who can't get in. */
function SetPassword({ person, name }: { person: Person; name: string }) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-tap items-center font-bold text-accent underline underline-offset-4">
        Set password<span className="sr-only"> for {name}</span>
      </button>
    );
  }
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return setError(INVALID);
    start(async () => {
      const result = await setPasswordAction({ userId: person.id, password });
      if (!result.ok) return setError(result.error);
      toast(`New password saved. Tell ${name} what it is`, "success");
      setPassword("");
      setError(null);
      setOpen(false);
    });
  };
  return (
    <form onSubmit={save} className="mt-2 flex flex-col gap-3">
      <Field label={`New password for ${name}`} hint="At least 8 characters" error={error}>
        {(p) => <Input {...p} autoFocus autoComplete="off" autoCapitalize="none" spellCheck={false} value={password} onChange={(e) => setPassword(e.target.value)} />}
      </Field>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={pending}>{pending ? "Saving" : "Save password"}</Button>
        <Button variant="quiet" onClick={() => { setOpen(false); setError(null); setPassword(""); }}>Cancel</Button>
      </div>
    </form>
  );
}

export function PeoplePanel({ people, teams }: { people: Person[]; teams: Team[] }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = people.filter((p) => `${p.displayName} ${p.email}`.toLowerCase().includes(q));
  return (
    <>
      <Field label="Find a person" className="mb-4 max-w-md">
        {(p) => <Input {...p} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />}
      </Field>
      {shown.length === 0
        ? <p className="text-muted">Nobody matches. People appear here once they have made an account.</p>
        : <ul>{shown.map((p) => <PersonRow key={`${p.id}-${p.role}-${p.teamId}`} person={p} teams={teams} />)}</ul>}
    </>
  );
}

function ColourRow({ team }: { team: Team }) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const [colour, setColour] = useState(team.colour ?? "#1657E0");
  const save = () =>
    start(async () => {
      const result = await setTeamColourAction({ teamId: team.id, colour });
      toast(result.ok ? `${team.name}'s colour saved` : result.error, result.ok ? "success" : "error");
    });
  return (
    <li className="flex flex-wrap items-center gap-3 border-t border-line py-3">
      <TeamShirt team={{ ...team, colour }} size={36} />
      <label htmlFor={`colour-${team.id}`} className="min-w-0 flex-1 font-semibold">{team.name}</label>
      <input id={`colour-${team.id}`} type="color" value={colour} onChange={(e) => setColour(e.target.value)} className="h-11 w-16 rounded-control border border-muted bg-page p-1" />
      <Button variant="quiet" disabled={colour.toLowerCase() === team.colour?.toLowerCase()} loading={pending} onClick={save}>Save</Button>
    </li>
  );
}

export const ColoursPanel = ({ teams }: { teams: Team[] }) => <ul className="max-w-2xl">{teams.map((t) => <ColourRow key={`${t.id}-${t.colour}`} team={t} />)}</ul>;

export interface LogLine { id: number; at: string; who: string; text: string }
export function LogPanel({ lines }: { lines: LogLine[] }) {
  if (lines.length === 0) return <EmptyState title="Nothing yet">Changes to matches, squads and accounts will be listed here.</EmptyState>;
  return (
    <ul>
      {lines.map((l) => (
        <li key={l.id} className="grid gap-x-4 border-t border-line py-3 md:grid-cols-[12rem_minmax(0,1fr)_12rem]">
          <span className="text-muted tabular-nums">{l.at}</span>
          <span className="min-w-0 font-semibold break-words">{l.text}</span>
          <span className="truncate text-muted">{l.who}</span>
        </li>
      ))}
    </ul>
  );
}
