-- The place a fight happens in, if any (#101). The combat map picker lists
-- that place's maps (and its sub-places') first. Written by GMs, like the
-- rest of combat_sessions (combat_sessions_update_policy).

ALTER TABLE combat_sessions
  ADD COLUMN place_id UUID REFERENCES places(id) ON DELETE SET NULL;

CREATE INDEX combat_sessions_place_id_idx ON combat_sessions (place_id);

COMMENT ON COLUMN combat_sessions.place_id IS
  'The place the fight happens in, if any; the map picker lists its maps first.';
