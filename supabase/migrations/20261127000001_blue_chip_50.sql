-- Migration : Passage du jeton bleu de 1 à 50 points
/* ALTER TABLE public.daily_results
  DROP CONSTRAINT IF EXISTS chk_detailed_total_exact_match;

ALTER TABLE public.daily_results
  ADD CONSTRAINT chk_detailed_total_exact_match CHECK (
    entry_mode != 'detailed' OR (
      total = (
        blue_count * 50 +
        red_count * 5 +
        black_count * 10 +
        green_count * 25 +
        white_count * 100
      )
    )
  ); */
