-- Real tournament data, needed on the hosted database as well. Times are SPEC.md section 2, in IST.
-- Safe to run again: tests/helpers/db.ts uses this file to put the schedule back.

insert into public.teams (id, name, short_name, group_name, captain_name) values
  (1, 'NP Oh Yeah FC', 'NPO', 'A', 'Debu'),
  (2, 'Khela Hobe Syndicate', 'KHS', 'A', 'Hridish'),
  (3, 'Revengers FC', 'REV', 'A', 'Tridip'),
  (4, 'Inter Mommy', 'INT', 'B', 'Dipto'),
  (5, 'Gooners FC', 'GOO', 'B', 'Mehraj'),
  (6, 'Comeback 11', 'CB11', 'B', 'Soham')
on conflict do nothing;

insert into public.matches (id, stage, home_team_id, away_team_id, planned_at, break_before_min, break_label) values
  (1, 'group', 4, 5, '2027-01-01 09:30+05:30', 0, null),
  (2, 'group', 2, 3, '2027-01-01 10:05+05:30', 0, null),
  (3, 'group', 4, 6, '2027-01-01 10:40+05:30', 0, null),
  (4, 'group', 1, 3, '2027-01-01 11:15+05:30', 0, null),
  (5, 'group', 6, 5, '2027-01-01 11:50+05:30', 0, null),
  (6, 'group', 1, 4, '2027-01-01 12:25+05:30', 0, null),
  (7, 'group', 2, 5, '2027-01-01 13:00+05:30', 0, null),
  (8, 'group', 3, 6, '2027-01-01 14:20+05:30', 45, 'Lunch'),
  (9, 'group', 1, 2, '2027-01-01 14:55+05:30', 0, null),
  (10, 'q1', null, null, '2027-01-01 15:50+05:30', 20, 'Break'),
  (11, 'eliminator', null, null, '2027-01-01 16:25+05:30', 0, null),
  (12, 'q2', null, null, '2027-01-01 17:10+05:30', 10, null),
  (13, 'final', null, null, '2027-01-01 17:55+05:30', 10, null)
on conflict do nothing;
