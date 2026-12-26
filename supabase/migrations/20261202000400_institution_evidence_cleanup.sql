-- AUTH-01 / #178. Serialize completion with cleanup. Delete bytes through Storage, never SQL.
create table private_institution.closed_evidence_attempts (
    attempt text primary key check (attempt ~ '^[a-f0-9]{64}$'),
    closed_at timestamptz not null default now()
);
alter table private_institution.closed_evidence_attempts enable row level security;

create function private_institution.lock_signup_evidence(p_attempt text, p_path text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
    if p_attempt is null or p_attempt !~ '^[a-f0-9]{64}$'
       or p_path is distinct from p_attempt || '/id-card' then
        return false;
    end if;
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('institution-evidence:' || p_attempt, 0));
    return not exists (select 1 from private_institution.closed_evidence_attempts c where c.attempt = p_attempt)
       and exists (select 1 from storage.objects o where o.bucket_id = 'institution-onboarding-evidence' and o.name = p_path);
end;
$$;

alter function public.complete_institution_signup(text,text,text,text,text,text) set schema private_institution;
alter function public.accept_institution_staff_invite(text,text,text,text,text,text) set schema private_institution;
revoke all on function private_institution.complete_institution_signup(text,text,text,text,text,text),
    private_institution.accept_institution_staff_invite(text,text,text,text,text,text),
    private_institution.lock_signup_evidence(text,text) from public, anon, authenticated, service_role;

create function public.complete_institution_signup(
    p_phone text, p_email text, p_institution_name text, p_institution_code text, p_attempt text, p_evidence_path text
) returns table (user_id uuid, institution_id uuid, created boolean)
language plpgsql security definer set search_path = '' as $$
begin
    if not private_institution.lock_signup_evidence(p_attempt, p_evidence_path) then return; end if;
    return query select * from private_institution.complete_institution_signup(
        p_phone, p_email, p_institution_name, p_institution_code, p_attempt, p_evidence_path);
end;
$$;

create function public.accept_institution_staff_invite(
    p_token_hash text, p_attempt text, p_phone text, p_email text, p_institution_code text, p_evidence_path text
) returns table (user_id uuid, institution_id uuid, role text, token_version integer)
language plpgsql security definer set search_path = '' as $$
begin
    if not private_institution.lock_signup_evidence(p_attempt, p_evidence_path) then return; end if;
    return query select * from private_institution.accept_institution_staff_invite(
        p_token_hash, p_attempt, p_phone, p_email, p_institution_code, p_evidence_path);
end;
$$;

create function public.claim_orphaned_institution_evidence()
returns setof text language plpgsql security definer set search_path = '' as $$
declare
    candidate record;
begin
    for candidate in
        select o.name, split_part(o.name, '/', 1) as attempt
        from storage.objects o
        where o.bucket_id = 'institution-onboarding-evidence' and o.name ~ '^[a-f0-9]{64}/id-card$'
          and o.created_at < now() - interval '24 hours'
          and (
              exists (select 1 from private_institution.closed_evidence_attempts c where c.attempt = split_part(o.name, '/', 1))
              or (
                  not exists (select 1 from private_institution.signup_evidence e where e.evidence_path = o.name)
                  and not exists (select 1 from private_institution.staff_invites s where s.evidence_path = o.name)
              )
          )
        order by o.created_at, o.name limit 100
    loop
        if not pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('institution-evidence:' || candidate.attempt, 0)) then
            continue;
        end if;
        if not exists (select 1 from private_institution.closed_evidence_attempts c where c.attempt = candidate.attempt)
           and (
               exists (select 1 from private_institution.signup_evidence e where e.evidence_path = candidate.name)
               or exists (select 1 from private_institution.staff_invites s where s.evidence_path = candidate.name)
           ) then
            continue;
        end if;
        insert into private_institution.closed_evidence_attempts (attempt) values (candidate.attempt) on conflict do nothing;
        return next candidate.name;
    end loop;
end;
$$;

revoke all on function public.complete_institution_signup(text,text,text,text,text,text),
    public.accept_institution_staff_invite(text,text,text,text,text,text),
    public.claim_orphaned_institution_evidence() from public, anon, authenticated;
grant execute on function public.complete_institution_signup(text,text,text,text,text,text),
    public.accept_institution_staff_invite(text,text,text,text,text,text),
    public.claim_orphaned_institution_evidence() to service_role;
