-- BULK-03 / #178. No backfill and no dispatch. Review a single corroborated roster record.
create table private_institution.legacy_invite_repairs (
    id uuid primary key default gen_random_uuid(),
    institution_id uuid not null references public.institution_profiles(id) on delete cascade,
    batch_id uuid not null references public.bulk_import_batches(id) on delete cascade,
    student_id uuid not null references public.users(id) on delete cascade,
    submitted_by uuid not null references public.users(id) on delete cascade,
    roster_record_id uuid not null,
    proposed_phone text,
    reviewed_by uuid references public.users(id) on delete set null,
    result text check (result in ('applied', 'rejected')),
    created_at timestamptz not null default now(),
    unique (batch_id, roster_record_id),
    check ((result is null and proposed_phone is not null and proposed_phone ~ '^[6-9][0-9]{9}$')
        or (result is not null and proposed_phone is null))
);
create unique index legacy_invite_repairs_one_pending_per_student
    on private_institution.legacy_invite_repairs(student_id) where result is null;
alter table private_institution.legacy_invite_repairs enable row level security;
create index invitations_normalized_email_idx on public.invitations (lower(btrim(email)));
alter table public.invitations add column sms_eligible_at timestamptz;

create or replace function public.claim_pending_invitations(p_batch_id uuid, p_wave_id uuid, p_limit integer)
returns table (id uuid, phone varchar(15), language varchar(8))
language sql security definer set search_path = '' as $$
    with picked as (
        select i.id from public.invitations i
        join public.invite_waves w on w.id = p_wave_id and w.batch_id = i.batch_id
        where i.batch_id = p_batch_id and i.status = 'pending' and i.phone is not null
          and w.channel = 'sms' and w.status = 'processing'
          and (i.sms_eligible_at is null or i.sms_eligible_at <= w.created_at)
        order by i.created_at, i.id
        limit greatest(0, least(coalesce(p_limit, 0), 5000))
        for update of i skip locked
    )
    update public.invitations i set status = 'sending', claimed_at = now(), claimed_by_wave_id = p_wave_id
    from picked where i.id = picked.id returning i.id, i.phone, i.language;
$$;

-- A case is anchored to explicit batch and student IDs plus an external roster record
-- confirmed independently by Operations. Email is used only to corroborate dispatch.
create function private_institution.lock_legacy_invite_target(
    p_owner uuid, p_institution uuid, p_batch uuid, p_student uuid
) returns text language plpgsql security invoker set search_path = '' as $$
declare
    roster_source text;
    roster_email text;
begin
    if p_institution is null or private_institution.admin_institution(p_owner) is distinct from p_institution
        then return null; end if;
    select b.source into roster_source from public.bulk_import_batches b
    where b.id = p_batch and b.created_by = p_owner and b.institution_id = p_institution
      and b.entity_type = 'student' and b.status = 'completed'
    for update;
    if not found then return null; end if;

    select lower(btrim(u.email)) into roster_email from public.users u
    join public.job_seeker_profiles s on s.user_id = u.id
    where u.id = p_student and u.role = 'job_seeker' and u.status = 'invited'
      and u.phone is null and u.pending_email is null and nullif(btrim(u.email), '') is not null
      and u.source = roster_source and s.source = roster_source
      and s.institution_id = p_institution and s.seeker_type = 'student'
      and (select count(*) from public.job_seeker_profiles other where other.user_id = u.id) = 1
    for update of u, s;
    return roster_email;
end;
$$;

create function public.activate_email_only_roster_student(p_student uuid, p_email text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
    update public.users u set status = 'active', email_verified_at = now(), updated_at = now()
    where u.id = p_student and u.status = 'invited' and u.role = 'job_seeker'
      and u.phone is null and lower(btrim(u.email)) = p_email
      and (select count(*) from public.invitations i where lower(btrim(i.email)) = p_email) = 1
      and (select count(*) from public.job_seeker_profiles s where s.user_id = u.id) = 1
      and exists (
          select 1 from public.job_seeker_profiles s
          join public.bulk_import_batches b on b.institution_id = s.institution_id
          join public.invitations i on i.batch_id = b.id and i.phone is null and lower(btrim(i.email)) = p_email
          where s.user_id = u.id and s.seeker_type = 'student' and s.source = u.source and b.source = u.source
            and b.entity_type = 'student' and b.status = 'completed'
            and i.status in ('pending', 'sending', 'sent', 'failed')
      );
    return found;
end;
$$;

create function public.submit_legacy_student_invite_repair(
    p_actor uuid, p_batch uuid, p_student uuid, p_roster_record uuid, p_phone text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
    tenant uuid := private_institution.admin_institution(p_actor);
    repair private_institution.legacy_invite_repairs%rowtype;
begin
    if p_roster_record is null or p_phone is null or p_phone !~ '^[6-9][0-9]{9}$' then
        return null;
    end if;
    if private_institution.lock_legacy_invite_target(p_actor, tenant, p_batch, p_student) is null then
        return null;
    end if;
    select r.* into repair from private_institution.legacy_invite_repairs r
    where r.student_id = p_student and r.result is null;
    if found then
        if repair.submitted_by = p_actor and repair.batch_id = p_batch
           and repair.roster_record_id = p_roster_record and repair.proposed_phone = p_phone then
            return repair.id;
        end if;
        return null;
    end if;
    insert into private_institution.legacy_invite_repairs
        (institution_id, batch_id, student_id, submitted_by, roster_record_id, proposed_phone)
    values (tenant, p_batch, p_student, p_actor, p_roster_record, p_phone)
    on conflict do nothing returning * into repair;
    if not found then return null; end if;
    insert into public.audit_logs (actor_id, action, meta)
    values (p_actor, 'LEGACY_STUDENT_INVITE_REPAIR_SUBMITTED',
            jsonb_build_object('caseId', repair.id, 'batchId', p_batch, 'studentId', p_student, 'institutionId', tenant));
    return repair.id;
end;
$$;

create function public.review_legacy_student_invite_repair(
    p_reviewer uuid, p_case uuid, p_approve boolean, p_confirmed_phone text
) returns text language plpgsql security definer set search_path = '' as $$
declare
    repair private_institution.legacy_invite_repairs%rowtype;
    dispatch public.invitations%rowtype;
    roster_email text;
    decision text := case when p_approve then 'applied' else 'rejected' end;
begin
    if p_approve is null or not exists (
        select 1 from public.users u where u.id = p_reviewer and u.status = 'active' and u.role = 'admin'
    ) then return null; end if;
    select r.* into repair from private_institution.legacy_invite_repairs r where r.id = p_case for update;
    if not found or repair.submitted_by = p_reviewer then return null; end if;
    if repair.result is not null then
        if repair.result = decision and repair.reviewed_by = p_reviewer and (
            not p_approve or exists (
                select 1 from public.users u where u.id = repair.student_id and u.phone = p_confirmed_phone
            )
        ) then return repair.result; end if;
        return null;
    end if;

    if p_approve then
        if repair.proposed_phone is distinct from p_confirmed_phone then return null; end if;
        roster_email := private_institution.lock_legacy_invite_target(
            repair.submitted_by, repair.institution_id, repair.batch_id, repair.student_id);
        if roster_email is null or exists (
            select 1 from public.users u where u.phone in (p_confirmed_phone, '91' || p_confirmed_phone, '+91' || p_confirmed_phone)
        ) then return null; end if;

        begin
            select i.* into strict dispatch from public.invitations i
            where lower(btrim(i.email)) = roster_email for update;
        exception
            when no_data_found then dispatch := null;
            when too_many_rows then return null;
        end;
        if dispatch.id is not null and (dispatch.batch_id is distinct from repair.batch_id
            or dispatch.phone is not null or dispatch.status <> 'pending'
            or dispatch.claimed_by_wave_id is not null or dispatch.claimed_at is not null
            or dispatch.provider_message_id is not null) then return null; end if;

        update public.users set phone = p_confirmed_phone, updated_at = now() where id = repair.student_id;
        if dispatch.id is null then
            insert into public.invitations (batch_id, phone, email, status, language, sms_eligible_at)
            select b.id, p_confirmed_phone, roster_email, 'pending', b.language, clock_timestamp()
            from public.bulk_import_batches b where b.id = repair.batch_id;
        else
            update public.invitations set phone = p_confirmed_phone, sms_eligible_at = clock_timestamp()
            where id = dispatch.id;
        end if;
    end if;

    update private_institution.legacy_invite_repairs set result = decision, proposed_phone = null, reviewed_by = p_reviewer
    where id = repair.id;
    insert into public.audit_logs (actor_id, action, meta)
    values (p_reviewer, 'LEGACY_STUDENT_INVITE_REPAIR_REVIEWED', jsonb_build_object(
            'caseId', p_case, 'batchId', repair.batch_id, 'studentId', repair.student_id,
            'institutionId', repair.institution_id, 'submittedBy', repair.submitted_by, 'result', decision));
    return decision;
end;
$$;

revoke all on function private_institution.lock_legacy_invite_target(uuid,uuid,uuid,uuid),
    public.activate_email_only_roster_student(uuid,text),
    public.submit_legacy_student_invite_repair(uuid,uuid,uuid,uuid,text),
    public.review_legacy_student_invite_repair(uuid,uuid,boolean,text)
from public, anon, authenticated;
grant execute on function public.submit_legacy_student_invite_repair(uuid,uuid,uuid,uuid,text),
    public.review_legacy_student_invite_repair(uuid,uuid,boolean,text),
    public.activate_email_only_roster_student(uuid,text) to service_role;

create function public.prepare_institution_evidence_erasure(p_request uuid, p_user uuid)
returns setof text language plpgsql security definer set search_path = '' as $$
begin
    if not exists (
        select 1 from public.privacy_erasure_requests r join public.users u on u.id = r.user_id
        where r.id = p_request and r.user_id = p_user and r.status = 'processing'
          and u.status = 'disabled' and u.email is null and u.phone = 'DEL_' || substr(md5(u.id::text), 1, 10)
    ) then
        raise exception using errcode = '22023', message = 'INSTITUTION_EVIDENCE_ERASURE_INVALID';
    end if;
    update private_institution.legacy_invite_repairs set proposed_phone = null, result = 'rejected'
    where student_id = p_user and result is null;
    insert into private_institution.closed_evidence_attempts (attempt)
        select e.attempt from private_institution.signup_evidence e where e.user_id = p_user
        union
        select s.attempt from private_institution.staff_invites s
        where s.accepted_by = p_user and s.evidence_path is not null
    on conflict do nothing;
    return query
        select e.evidence_path from private_institution.signup_evidence e where e.user_id = p_user
        union
        select s.evidence_path from private_institution.staff_invites s
        where s.accepted_by = p_user and s.evidence_path is not null;
end;
$$;
revoke all on function public.prepare_institution_evidence_erasure(uuid,uuid) from public, anon, authenticated;
grant execute on function public.prepare_institution_evidence_erasure(uuid,uuid) to service_role;
