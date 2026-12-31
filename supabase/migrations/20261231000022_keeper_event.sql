-- Two players on the pitch may swap, one of them going in goal. `player_id` is the new goalkeeper.
-- On its own, because a new value can't be used in the transaction that adds it.
alter type public.event_type add value if not exists 'keeper';
