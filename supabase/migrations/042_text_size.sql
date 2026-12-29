-- Text size per user (#108). Additive.
--
-- The root font size the app renders with, so the choice follows the person
-- across devices. Everything in the UI is rem. users_update_policy (002)
-- already limits writes to the user's own row.

ALTER TABLE users
  ADD COLUMN text_size SMALLINT NOT NULL DEFAULT 18 CHECK (text_size IN (16, 18));

COMMENT ON COLUMN users.text_size IS 'Root font size of the app for this user in px: 16 or 18.';
