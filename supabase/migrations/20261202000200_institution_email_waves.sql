-- BULK-02/03 (#178). Local draft for human review.
alter table public.invite_waves
    add column channel text not null default 'sms' check (channel in ('sms', 'email'));

create index invitations_email_only_pending_idx on public.invitations(batch_id, created_at, id)
    where phone is null and email is not null and status = 'pending';

create or replace function public.rpc_create_email_invite_wave_with_outbox(
    p_wave_id uuid, p_created_by uuid, p_batch_id uuid, p_wave_size integer
) returns uuid language plpgsql security definer set search_path = '' as $$
declare payload_id uuid;
begin
    if not exists (
        select 1 from public.bulk_import_batches b
        join public.users actor on actor.id = p_created_by and actor.status = 'active'
        where b.id = p_batch_id and b.entity_type = 'student' and b.status = 'completed'
          and (actor.role = 'admin' or (actor.role = 'intermediary' and b.created_by = actor.id))
    ) then
        raise exception using errcode = '22023', message = 'EMAIL_STUDENT_BATCH_REQUIRED';
    end if;
    payload_id := public.rpc_create_invite_wave_with_outbox(p_wave_id, p_created_by, p_batch_id, p_wave_size, 0, 0);
    update public.invite_waves w set channel = 'email' where w.id = p_wave_id;
    return payload_id;
end;
$$;

create or replace function public.claim_pending_email_invitations(p_batch_id uuid, p_wave_id uuid, p_limit integer)
returns table (id uuid, email text, language varchar(8))
language sql security definer set search_path = '' as $$
    with picked as (
        select i.id from public.invitations i
        join public.invite_waves w on w.id = p_wave_id and w.batch_id = i.batch_id and w.channel = 'email'
        join public.bulk_import_batches b on b.id = i.batch_id and b.entity_type = 'student' and b.status = 'completed'
        where i.batch_id = p_batch_id and i.status = 'pending' and w.status = 'processing'
          and i.phone is null and i.email is not null
        order by i.created_at, i.id limit greatest(0, least(coalesce(p_limit, 0), 5000))
        for update of i skip locked
    )
    update public.invitations i set status = 'sending', claimed_at = now(), claimed_by_wave_id = p_wave_id
    from picked where i.id = picked.id returning i.id, i.email::text, i.language;
$$;

revoke all on function public.rpc_create_email_invite_wave_with_outbox(uuid,uuid,uuid,integer) from public, anon, authenticated;
grant execute on function public.rpc_create_email_invite_wave_with_outbox(uuid,uuid,uuid,integer) to service_role, jobsclick_api;
revoke all on function public.claim_pending_email_invitations(uuid,uuid,integer) from public, anon, authenticated;
grant execute on function public.claim_pending_email_invitations(uuid,uuid,integer) to service_role, jobsclick_worker;
