-- INT-01, AUTH-01 (#178). Local draft for human review.
create table private_institution.staff_invites (
    id uuid primary key default gen_random_uuid(),
    institution_id uuid not null references public.institution_profiles(id) on delete cascade,
    invited_by uuid not null references public.users(id) on delete cascade,
    invited_email text not null,
    token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
    expires_at timestamptz not null default now() + interval '7 days',
    revoked_at timestamptz,
    accepted_by uuid references public.users(id) on delete cascade,
    attempt text unique,
    evidence_path text unique,
    created_at timestamptz not null default now()
);

create table private_institution.staff_memberships (
    institution_id uuid not null references public.institution_profiles(id) on delete cascade,
    user_id uuid not null references public.users(id) on delete cascade,
    invite_id uuid not null unique references private_institution.staff_invites(id) on delete cascade,
    expires_at timestamptz,
    revoked_at timestamptz,
    primary key (institution_id, user_id)
);
create index staff_invites_institution_idx on private_institution.staff_invites(institution_id, created_at desc);
create index staff_memberships_user_idx on private_institution.staff_memberships(user_id);
alter table private_institution.staff_invites enable row level security;
alter table private_institution.staff_memberships enable row level security;

create or replace function private_institution.admin_institution(p_actor uuid)
returns uuid language sql stable security invoker set search_path = '' as $$
    select i.id from public.institution_profiles i join public.users u on u.id = i.user_id
    where u.id = p_actor and u.role = 'intermediary' and u.status = 'active'
    limit 1;
$$;

create or replace function public.issue_institution_staff_invite(p_actor uuid, p_email text, p_token_hash text)
returns table (id uuid, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
    tenant uuid := private_institution.admin_institution(p_actor);
    issued private_institution.staff_invites%rowtype;
begin
    if tenant is null then return; end if;
    if p_email is null or p_email <> lower(btrim(p_email)) or length(p_email) > 254 or position('@' in p_email) < 2
       or p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then
        raise exception using errcode = '22023', message = 'INSTITUTION_STAFF_INVITE_INVALID';
    end if;
    insert into private_institution.staff_invites (institution_id, invited_by, invited_email, token_hash)
    values (tenant, p_actor, p_email, p_token_hash) returning * into issued;
    insert into public.audit_logs (actor_id, action, meta)
    values (p_actor, 'INSTITUTION_STAFF_INVITED', jsonb_build_object('institutionId', tenant, 'inviteId', issued.id));
    return query select issued.id, issued.expires_at;
end;
$$;

create or replace function public.list_institution_staff_invites(p_actor uuid)
returns table (id uuid, email text, status text, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
    select s.id, s.invited_email,
           case when s.revoked_at is not null then 'revoked'
                when s.accepted_by is not null then case when exists (
                    select 1 from private_institution.staff_memberships m where m.invite_id = s.id
                    and m.revoked_at is null and (m.expires_at is null or m.expires_at > now())
                ) then 'active' else 'expired' end
                when s.expires_at <= now() then 'expired' else 'invited' end,
           s.expires_at
    from private_institution.staff_invites s
    where s.institution_id = private_institution.admin_institution(p_actor)
    order by s.created_at desc, s.id desc limit 100;
$$;

create or replace function public.revoke_institution_staff_invite(p_actor uuid, p_invite uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
    tenant uuid := private_institution.admin_institution(p_actor);
begin
    if tenant is null then return false; end if;
    update private_institution.staff_invites s set revoked_at = now()
    where s.id = p_invite and s.institution_id = tenant and s.revoked_at is null;
    if not found then return false; end if;
    update private_institution.staff_memberships m set revoked_at = now()
    where m.invite_id = p_invite and m.institution_id = tenant;
    insert into public.audit_logs (actor_id, action, meta)
    values (p_actor, 'INSTITUTION_STAFF_REVOKED', jsonb_build_object('institutionId', tenant, 'inviteId', p_invite));
    return true;
end;
$$;

create or replace function public.resolve_institution_staff_invite(p_token_hash text)
returns table (institution_name text, invited_email text)
language sql stable security definer set search_path = '' as $$
    select i.institution_name::text, s.invited_email
    from private_institution.staff_invites s
    join public.institution_profiles i on i.id = s.institution_id
    where s.token_hash = p_token_hash and s.revoked_at is null and s.accepted_by is null and s.expires_at > now()
      and private_institution.admin_institution(s.invited_by) = s.institution_id;
$$;

create or replace function public.accept_institution_staff_invite(
    p_token_hash text, p_attempt text, p_phone text, p_email text, p_institution_code text, p_evidence_path text
) returns table (user_id uuid, institution_id uuid, role text, token_version integer)
language plpgsql security definer set search_path = '' as $$
declare
    invitation private_institution.staff_invites%rowtype;
    account public.users%rowtype;
begin
    if p_phone is null or p_phone !~ '^[6-9][0-9]{9}$' or p_email is null
       or p_attempt is null or p_attempt !~ '^[a-f0-9]{64}$'
       or p_evidence_path is distinct from p_attempt || '/id-card' then
        return;
    end if;
    select s.* into invitation from private_institution.staff_invites s where s.token_hash = p_token_hash for update;
    if not found or invitation.revoked_at is not null or invitation.invited_email <> p_email
       or private_institution.admin_institution(invitation.invited_by) is distinct from invitation.institution_id
       or not exists (select 1 from public.institution_profiles i where i.id = invitation.institution_id
                      and upper(btrim(i.affiliation_code)) = p_institution_code) then
        return;
    end if;

    if invitation.accepted_by is not null then
        if invitation.attempt is distinct from p_attempt then return; end if;
        return query select u.id, invitation.institution_id, u.role::text, u.token_version
        from public.users u join private_institution.staff_memberships m on m.user_id = u.id and m.invite_id = invitation.id
        where u.id = invitation.accepted_by and u.status = 'active' and u.phone = p_phone and lower(u.email) = p_email
          and m.revoked_at is null and (m.expires_at is null or m.expires_at > now());
        return;
    end if;
    if invitation.expires_at <= now() then return; end if;

    -- Reuse a matching active identity. Conflicting owned or pending contacts require reconciliation.
    begin
        select u.* into strict account from public.users u
        where u.phone in (p_phone, '91' || p_phone, '+91' || p_phone)
           or lower(u.email) = p_email or lower(u.pending_email) = p_email
        for update;
    exception
        when no_data_found then account := null;
        when too_many_rows then return;
    end;
    if account.id is null then
        insert into public.users (phone, email, email_verified_at, role, status, source)
        values (p_phone, p_email, now(), 'job_seeker', 'active', 'institution_staff_invite') returning * into account;
    else
        if account.status <> 'active' or (account.phone is not null and account.phone not in (p_phone, '91' || p_phone, '+91' || p_phone))
           or (account.email is not null and lower(account.email) <> p_email)
           or (account.pending_email is not null and lower(account.pending_email) <> p_email)
           or exists (select 1 from private_institution.staff_memberships m where m.user_id = account.id
                     and m.institution_id = invitation.institution_id and m.revoked_at is null
                     and (m.expires_at is null or m.expires_at > now())) then return; end if;
        update public.users u set phone = p_phone, email = p_email, pending_email = null,
            email_verified_at = coalesce(u.email_verified_at, now()) where u.id = account.id returning * into account;
    end if;

    insert into private_institution.staff_memberships (institution_id, user_id, invite_id)
    values (invitation.institution_id, account.id, invitation.id)
    on conflict on constraint staff_memberships_pkey do update
    set invite_id = excluded.invite_id, revoked_at = null, expires_at = null;
    update private_institution.staff_invites set accepted_by = account.id, attempt = p_attempt, evidence_path = p_evidence_path
    where id = invitation.id;
    insert into public.audit_logs (actor_id, action, meta)
    values (account.id, 'INSTITUTION_STAFF_ACCEPTED', jsonb_build_object('institutionId', invitation.institution_id, 'inviteId', invitation.id));
    return query select account.id, invitation.institution_id, account.role::text, account.token_version;
end;
$$;

create or replace function public.read_institution_member_rosters(p_actor uuid)
returns table (institution_id uuid, institution_name text, students jsonb)
language sql stable security definer set search_path = '' as $$
    select i.id, i.institution_name::text, coalesce((
        select jsonb_agg(jsonb_build_object('id', roster.id, 'name', roster.full_name, 'status', roster.status)
                         order by roster.full_name, roster.id)
        from (
            select s.id, s.full_name, student.status from public.job_seeker_profiles s
            join public.users student on student.id = s.user_id and student.role = 'job_seeker'
            where s.institution_id = i.id and s.seeker_type = 'student'
              and (student.status = 'invited' or (student.status = 'active' and exists (
                  select 1 from public.institution_sponsorships g where g.id = s.sponsorship_id
                  and g.institution_id = i.id and g.status = 'active' and g.expires_at > now()
              )))
            order by s.full_name, s.id limit 500
        ) roster
    ), '[]'::jsonb)
    from private_institution.staff_memberships m
    join public.users u on u.id = m.user_id and u.status = 'active'
    join public.institution_profiles i on i.id = m.institution_id
    where m.user_id = p_actor and m.revoked_at is null and (m.expires_at is null or m.expires_at > now());
$$;

revoke all on function public.issue_institution_staff_invite(uuid,text,text), public.list_institution_staff_invites(uuid),
    public.revoke_institution_staff_invite(uuid,uuid), public.resolve_institution_staff_invite(text),
    public.accept_institution_staff_invite(text,text,text,text,text,text), public.read_institution_member_rosters(uuid)
from public, anon, authenticated;
grant execute on function public.issue_institution_staff_invite(uuid,text,text), public.list_institution_staff_invites(uuid),
    public.revoke_institution_staff_invite(uuid,uuid), public.resolve_institution_staff_invite(text),
    public.accept_institution_staff_invite(text,text,text,text,text,text), public.read_institution_member_rosters(uuid)
to service_role;
revoke all on function private_institution.admin_institution(uuid) from public, anon, authenticated;
