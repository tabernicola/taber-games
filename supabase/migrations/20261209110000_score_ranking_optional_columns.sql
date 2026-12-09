-- Keep the original per-game score tables compatible with the shared ranking
-- query, which selects these optional progress fields for every game.
ALTER TABLE public.scores_taber_square
  ADD COLUMN IF NOT EXISTS max_level integer,
  ADD COLUMN IF NOT EXISTS level_progress integer;

ALTER TABLE public.scores_tabers_star
  ADD COLUMN IF NOT EXISTS max_level integer,
  ADD COLUMN IF NOT EXISTS level_progress integer;

ALTER TABLE public.scores_eternity_ii
  ADD COLUMN IF NOT EXISTS max_level integer,
  ADD COLUMN IF NOT EXISTS level_progress integer;
