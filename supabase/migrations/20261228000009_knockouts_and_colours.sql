-- Knockouts are 20 minutes a half, and each team has its shirt colour. Times are SPEC.md section 2, in IST.
-- Safe to run again: tests/helpers/db.ts runs this after the first schedule. A match that has kicked off is left alone.
update public.matches m set half_length_s = 1200, planned_at = t.at::timestamptz
  from (values (10, '2027-01-01 15:50+05:30'), (11, '2027-01-01 16:39+05:30'), (12, '2027-01-01 17:38+05:30'), (13, '2027-01-01 18:37+05:30')) t (id, at)
  where m.id = t.id and m.status = 'scheduled';
update public.teams t set colour = c.colour
  from (values (1, '#15171C'), (2, '#D81F2A'), (3, '#FFD21F'), (4, '#FFFFFF'), (5, '#1F3FB8'), (6, '#5BC4F5')) c (id, colour)
  where t.id = c.id;
