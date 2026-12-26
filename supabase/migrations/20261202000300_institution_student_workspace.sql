-- INT-01 (#178). Private sponsored-student workspace. Draft for human review.
create table public.institution_student_messages (
    id uuid primary key default gen_random_uuid(),
    institution_id uuid not null references public.institution_profiles(id) on delete cascade,
    student_profile_id uuid not null references public.job_seeker_profiles(id) on delete cascade,
    sponsorship_id uuid not null references public.institution_sponsorships(id) on delete cascade,
    sender_id uuid not null references public.users(id) on delete cascade,
    body text not null check (char_length(btrim(body)) between 1 and 1000),
    created_at timestamptz not null default now()
);
alter table public.institution_student_messages enable row level security;
revoke all on table public.institution_student_messages from public, anon, authenticated, jobsclick_api, jobsclick_worker, service_role;
create index institution_student_messages_scope_idx on public.institution_student_messages
    (student_profile_id, institution_id, sponsorship_id, created_at desc, id desc);

create function public.current_institution_student_scope()
returns table (institution_id uuid, owner_id uuid, profile_id uuid, student_id uuid, grant_id uuid)
language sql stable security invoker set search_path = '' as $$
    select i.id, owner.id, student.id, account.id, grant_row.id
    from public.job_seeker_profiles student
    join public.users account on account.id = student.user_id and account.status = 'active' and account.role = 'job_seeker'
    join public.institution_profiles i on i.id = student.institution_id
    join public.users owner on owner.id = i.user_id and owner.status = 'active' and owner.role = 'intermediary'
    join public.institution_sponsorships grant_row on grant_row.id = student.sponsorship_id
        and grant_row.institution_id = i.id and grant_row.status = 'active' and grant_row.expires_at > now()
    where student.seeker_type = 'student';
$$;

create function public.read_institution_student_resume(p_actor_id uuid, p_profile_id uuid)
returns table (name text, qualification text, city text, skills text[], experience_years integer)
language sql stable security definer set search_path = '' as $$
    select student.full_name::text, student.qualification::text, student.city::text,
        student.skills::text[], student.experience_years::integer
    from public.current_institution_student_scope() scope
    join public.job_seeker_profiles student on student.id = scope.profile_id
    where scope.owner_id = p_actor_id and scope.profile_id = p_profile_id;
$$;

-- Admin supplies the target profile; student inbox supplies only the authenticated actor.
create function public.read_institution_student_messages(p_actor_id uuid, p_profile_id uuid default null)
returns table (messages jsonb)
language sql stable security definer set search_path = '' as $$
    select coalesce((
        select jsonb_agg(jsonb_build_object('id', recent.id, 'body', recent.body, 'createdAt', recent.created_at)
            order by recent.created_at desc, recent.id desc)
        from (
            select m.id, m.body, m.created_at
            from public.institution_student_messages m
            where m.student_profile_id = scope.profile_id and m.institution_id = scope.institution_id
                and m.sponsorship_id = scope.grant_id and m.sender_id = scope.owner_id
            order by m.created_at desc, m.id desc limit 50
        ) recent
    ), '[]'::jsonb)
    from public.current_institution_student_scope() scope
    where (p_profile_id is not null and scope.owner_id = p_actor_id and scope.profile_id = p_profile_id)
        or (p_profile_id is null and scope.student_id = p_actor_id);
$$;

create function public.send_institution_student_message(p_actor_id uuid, p_profile_id uuid, p_body text)
returns table (id uuid, body text, "createdAt" timestamptz)
language sql volatile security definer set search_path = '' as $$
    insert into public.institution_student_messages as m (institution_id, student_profile_id, sponsorship_id, sender_id, body)
    select scope.institution_id, scope.profile_id, scope.grant_id, scope.owner_id, btrim(p_body)
    from public.current_institution_student_scope() scope
    where scope.owner_id = p_actor_id and scope.profile_id = p_profile_id
    returning m.id, m.body, m.created_at;
$$;

revoke all on function public.current_institution_student_scope() from public, anon, authenticated, jobsclick_api, jobsclick_worker, service_role;
revoke all on function public.read_institution_student_resume(uuid,uuid), public.read_institution_student_messages(uuid,uuid),
    public.send_institution_student_message(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.read_institution_student_resume(uuid,uuid), public.read_institution_student_messages(uuid,uuid),
    public.send_institution_student_message(uuid,uuid,text) to service_role, jobsclick_api;
