-- The playing rules allow 15 to 17 minutes a half in the knockouts and 17 to 20 in the Final. They start at the shortest,
-- and an admin may choose a longer one before kickoff. Times are SPEC.md section 2, in IST.
-- Safe to run again: tests/helpers/db.ts runs this after the earlier schedules. A match that has kicked off is left alone.
update public.matches m set half_length_s = t.half, planned_at = t.at::timestamptz
  from (values (10, 900, '2027-01-01 15:50+05:30'), (11, 900, '2027-01-01 16:29+05:30'),
               (12, 900, '2027-01-01 17:18+05:30'), (13, 1020, '2027-01-01 18:07+05:30')) t (id, half, at)
  where m.id = t.id and m.status = 'scheduled';
