-- Like view_name, this only controls presentation of people already visible to the viewer.
ALTER TABLE public.users ADD COLUMN view_stats boolean NOT NULL DEFAULT false;
