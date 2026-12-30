-- The organizers' new order of the group matches (30 Dec 2026), the first kickoff at 9:20 and 15 minutes for lunch.
-- The same nine pairs as before. Times are SPEC.md section 2, in IST.
-- Safe to run again: tests/helpers/db.ts runs this after the earlier schedules.
do $$ begin
  -- A gamble, a line-up or a result belongs to a match number, so it would end up with the wrong teams.
  if exists (select from public.gambles) or exists (select from public.lineups) or exists (select from public.matches where status <> 'scheduled') then
    raise exception 'The fixture can only change before any gamble, line-up or kickoff';
  end if;
end $$;

update public.matches m set home_team_id = t.home, away_team_id = t.away, planned_at = t.at::timestamptz, break_before_min = t.break
  from (values
    (1, 4, 5, '2027-01-01 09:20+05:30', 0),
    (2, 3, 6, '2027-01-01 09:55+05:30', 0),
    (3, 2, 5, '2027-01-01 10:30+05:30', 0),
    (4, 1, 3, '2027-01-01 11:05+05:30', 0),
    (5, 4, 6, '2027-01-01 11:40+05:30', 0),
    (6, 1, 2, '2027-01-01 12:15+05:30', 0),
    (7, 5, 6, '2027-01-01 12:50+05:30', 0),
    (8, 2, 3, '2027-01-01 13:40+05:30', 15),
    (9, 1, 4, '2027-01-01 14:15+05:30', 0),
    (10, null, null, '2027-01-01 15:10+05:30', 20),
    (11, null, null, '2027-01-01 15:49+05:30', 0),
    (12, null, null, '2027-01-01 16:38+05:30', 10),
    (13, null, null, '2027-01-01 17:27+05:30', 10)
  ) t (id, home, away, at, break)
  where m.id = t.id;
