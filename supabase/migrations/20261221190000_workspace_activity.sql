-- JS-05, JOB-03, NOT-03. Only the API service may access these tables.
begin;
create table public.workspace_saved_jobs (
  user_id uuid not null references public.users(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, job_id)
);
create index workspace_saved_job_idx on public.workspace_saved_jobs(job_id);

create table public.workspace_messages (
  id uuid primary key default gen_random_uuid(),
  application_id uuid references public.applications(id) on delete cascade,
  student_id uuid references public.job_seeker_profiles(id) on delete cascade,
  institution_id uuid references public.institution_profiles(id) on delete cascade,
  sender_id uuid not null references public.users(id) on delete cascade,
  body text check (length(trim(body)) between 1 and 1000),
  reply text check (reply in ('available','reschedule','details','thanks','decline')),
  created_at timestamptz not null default now(),
  check (num_nonnulls(application_id, student_id) = 1),
  check ((student_id is null) = (institution_id is null)),
  check (num_nonnulls(body, reply) = 1)
);
create index workspace_messages_application_idx on public.workspace_messages(application_id,created_at);
create index workspace_messages_student_idx on public.workspace_messages(student_id, institution_id, created_at);
create index workspace_messages_sender_idx on public.workspace_messages(sender_id);

create table public.workspace_reads (
  user_id uuid not null references public.users(id) on delete cascade,
  event_key text not null check (length(event_key) between 1 and 160),
  read_at timestamptz not null default now(),
  primary key (user_id, event_key)
);

alter table public.workspace_saved_jobs enable row level security;
alter table public.workspace_messages enable row level security;
alter table public.workspace_reads enable row level security;
revoke all on public.workspace_saved_jobs, public.workspace_messages, public.workspace_reads from public, anon, authenticated, service_role;
grant select,insert,delete on public.workspace_saved_jobs to service_role;
grant select,insert on public.workspace_messages, public.workspace_reads to service_role;
notify pgrst,'reload schema';
commit;
