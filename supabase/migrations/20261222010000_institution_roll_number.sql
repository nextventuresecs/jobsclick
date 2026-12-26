-- INT-01. Existing students have no recorded roll number.
alter table public.job_seeker_profiles
  add column roll_number text check (length(btrim(roll_number)) between 1 and 64);
