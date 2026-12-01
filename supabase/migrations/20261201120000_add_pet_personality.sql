-- Pet personality: how the pet talks (cheerful, sassy, sleepy). Cosmetic only.
-- Unknown or missing values are treated as "cheerful" by the app.

alter table public.pets
  add column if not exists personality text
  check (personality is null or char_length(personality) between 1 and 20);
