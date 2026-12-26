-- INT-01 (#178). Local draft for human review.
create or replace function public.read_institution_student_applications(p_actor_id uuid, p_profile_id uuid)
returns table (applications jsonb)
language sql stable security invoker set search_path = '' as $$
    select coalesce((
        select jsonb_agg(jsonb_build_object('id', recent.id, 'jobTitle', recent.title, 'status', recent.status)
                         order by recent.created_at desc, recent.id desc)
        from (
            select a.id, a.created_at, a.status, j.title
            from public.applications a
            left join public.jobs j on j.id = a.job_id
            where a.applicant_id = student.user_id
            order by a.created_at desc, a.id desc limit 50
        ) recent
    ), '[]'::jsonb)
    from public.institution_profiles i
    join public.users actor on actor.id = i.user_id and actor.role = 'intermediary' and actor.status = 'active'
    join public.job_seeker_profiles student on student.institution_id = i.id and student.seeker_type = 'student'
    join public.users account on account.id = student.user_id and account.role = 'job_seeker' and account.status = 'active'
    join public.institution_sponsorships grant_row on grant_row.id = student.sponsorship_id
        and grant_row.institution_id = i.id and grant_row.status = 'active' and grant_row.expires_at > now()
    where i.user_id = p_actor_id and student.id = p_profile_id;
$$;

revoke all on function public.read_institution_student_applications(uuid, uuid) from public, anon, authenticated;
grant execute on function public.read_institution_student_applications(uuid, uuid) to service_role;
