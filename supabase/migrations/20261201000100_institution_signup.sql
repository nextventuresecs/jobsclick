-- AUTH-01, INT-01 (#178). Local draft for human review.
create schema if not exists private_institution;
revoke all on schema private_institution from public, anon, authenticated;

create table private_institution.signup_evidence (
    attempt text primary key,
    user_id uuid not null unique references public.users(id) on delete cascade,
    institution_id uuid not null unique references public.institution_profiles(id) on delete cascade,
    institution_code text not null unique,
    evidence_path text not null unique,
    created_at timestamptz not null default now()
);
alter table private_institution.signup_evidence enable row level security;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('institution-onboarding-evidence', 'institution-onboarding-evidence', false, 2097152,
        array['image/jpeg', 'image/png']);

create policy institution_evidence_server_only on storage.objects as restrictive
for all to anon, authenticated
using (bucket_id <> 'institution-onboarding-evidence')
with check (bucket_id <> 'institution-onboarding-evidence');

create or replace function public.complete_institution_signup(
    p_phone text, p_email text, p_institution_name text, p_institution_code text,
    p_attempt text, p_evidence_path text
) returns table (user_id uuid, institution_id uuid, created boolean)
language plpgsql security definer set search_path = '' as $$
declare
    applicant uuid;
    institution uuid;
    existing private_institution.signup_evidence%rowtype;
begin
    if p_phone is null or p_phone !~ '^[6-9][0-9]{9}$'
       or p_email is null or p_email <> lower(btrim(p_email)) or length(p_email) > 254 or position('@' in p_email) < 2
       or p_institution_name is null or length(btrim(p_institution_name)) not between 2 and 255
       or p_institution_code is null or p_institution_code !~ '^[A-Z0-9][A-Z0-9 ./_-]{0,99}$'
       or p_attempt is null or p_attempt !~ '^[a-f0-9]{64}$'
       or p_evidence_path is distinct from p_attempt || '/id-card' then
        raise exception using errcode = '22023', message = 'INSTITUTION_SIGNUP_INVALID';
    end if;

    perform pg_advisory_xact_lock(hashtextextended('institution-signup:' || p_institution_code, 0));
    select evidence.* into existing from private_institution.signup_evidence evidence
    where evidence.attempt = p_attempt;
    if found then
        if existing.institution_code <> p_institution_code or not exists (
            select 1 from public.users u where u.id = existing.user_id and u.phone = p_phone
            and u.email = p_email and u.role = 'intermediary' and u.status = 'active'
            and u.token_version = 0
        ) then
            raise exception using errcode = '23505', message = 'INSTITUTION_SIGNUP_CONFLICT';
        end if;
        return query select existing.user_id, existing.institution_id, false;
        return;
    end if;

    if exists (select 1 from public.institution_profiles i where upper(btrim(i.affiliation_code)) = p_institution_code)
       or exists (select 1 from public.users u where u.phone in (p_phone, '+91' || p_phone, '91' || p_phone)
            or lower(u.email) = p_email or lower(u.pending_email) = p_email) then
        raise exception using errcode = '23505', message = 'INSTITUTION_SIGNUP_CONFLICT';
    end if;

    insert into public.users (phone, email, email_verified_at, role, status, source)
    values (p_phone, p_email, now(), 'intermediary', 'active', 'institution_self_signup')
    returning id into applicant;

    insert into public.institution_profiles (user_id, institution_name, affiliation_code, source, is_published, public_slug)
    values (applicant, btrim(p_institution_name), p_institution_code, 'institution_self_signup', false,
            replace(gen_random_uuid()::text, '-', ''))
    returning id into institution;

    insert into private_institution.signup_evidence (attempt, user_id, institution_id, institution_code, evidence_path)
    values (p_attempt, applicant, institution, p_institution_code, p_evidence_path);

    insert into public.audit_logs (actor_id, action, meta)
    values (applicant, 'INSTITUTION_ADMIN_SELF_SIGNUP', jsonb_build_object('institution_id', institution));

    return query select applicant, institution, true;
end;
$$;

revoke all on function public.complete_institution_signup(text, text, text, text, text, text)
from public, anon, authenticated;
grant execute on function public.complete_institution_signup(text, text, text, text, text, text)
to service_role;
