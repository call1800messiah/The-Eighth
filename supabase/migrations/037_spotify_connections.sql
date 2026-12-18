-- Spotify play links (#98): a user's Spotify connection, so a GM who
-- connected once can start playback from any device. Only the refresh token
-- is stored; the browser keeps the short-lived access token in memory.
--
-- Each user sees and writes only their own row; GMs get no special access,
-- and the assistant (Claude) none at all.

CREATE TABLE spotify_connections (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  refresh_token TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE spotify_connections IS
  'A user''s Spotify login (refresh token) for starting playback from play links; private to that user.';

ALTER TABLE spotify_connections ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON spotify_connections FROM anon;

CREATE POLICY spotify_connections_select_policy ON spotify_connections
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE POLICY spotify_connections_insert_policy ON spotify_connections
  FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY spotify_connections_update_policy ON spotify_connections
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY spotify_connections_delete_policy ON spotify_connections
  FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

-- Like every table since 013: the assistant writes nothing here.
CREATE POLICY spotify_connections_assistant_no_insert ON spotify_connections
  AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK ((SELECT NOT is_assistant()));
CREATE POLICY spotify_connections_assistant_no_update ON spotify_connections
  AS RESTRICTIVE FOR UPDATE TO authenticated USING ((SELECT NOT is_assistant()));
CREATE POLICY spotify_connections_assistant_no_delete ON spotify_connections
  AS RESTRICTIVE FOR DELETE TO authenticated USING ((SELECT NOT is_assistant()));
