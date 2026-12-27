begin;

-- The signal contains no announcement content or recipient list.
drop policy if exists "receive own announcement updates" on realtime.messages;
create policy "receive own announcement updates" on realtime.messages
for select to authenticated
using (
  extension = 'broadcast'
  and topic = (select realtime.topic())
  and topic = 'announcement-ack:' || (select auth.uid())::text
  and exists (
    select 1 from public.profiles p where p.id = (select auth.uid()) and p.active
  )
);

create or replace function public.notify_announcement_recipient_change()
returns trigger
language plpgsql security definer set search_path = '' as $$
declare recipient uuid;
begin
  if tg_op = 'DELETE' then
    recipient := old.profile_id;
  else
    recipient := new.profile_id;
  end if;
  if tg_op = 'UPDATE' and new.acknowledged_at is not null
     and new.acknowledged_at is not distinct from old.acknowledged_at then
    return null;
  end if;
  perform realtime.send('{}'::jsonb, 'refresh', 'announcement-ack:' || recipient::text, true);
  return null;
exception when others then
  raise warning 'Announcement signal unavailable (%); the recipient can still refresh the announcement', sqlstate;
  return null;
end;
$$;
revoke all on function public.notify_announcement_recipient_change() from public, anon, authenticated;

drop trigger if exists notify_announcement_recipient_change on public.announcement_recipients;
create trigger notify_announcement_recipient_change
after insert or update of acknowledged_at or delete on public.announcement_recipients
for each row execute function public.notify_announcement_recipient_change();

-- Serialize acknowledgement with an edit, and preserve the first receipt timestamp.
create or replace function public.acknowledge_announcement_revision(p_announcement uuid, p_revision integer)
returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  current_revision integer;
  receipt timestamptz;
begin
  if not exists (select 1 from public.profiles p where p.id = caller and p.active)
      or not exists (select 1 from public.announcement_recipients r
                     where r.announcement_id = p_announcement and r.profile_id = caller) then
    raise insufficient_privilege using message = 'ANNOUNCEMENT_RECIPIENT_REQUIRED';
  end if;

  select a.revision_no into current_revision from public.announcements a
  where a.id = p_announcement for update;
  if current_revision is null or current_revision is distinct from p_revision then
    raise exception using errcode = 'PT409', message = 'ANNOUNCEMENT_REVISION_CHANGED';
  end if;

  update public.announcement_recipients r
  set acknowledged_at = coalesce(r.acknowledged_at, now())
  where r.announcement_id = p_announcement and r.profile_id = caller
  returning r.acknowledged_at into receipt;
  if receipt is null then
    raise insufficient_privilege using message = 'ANNOUNCEMENT_RECIPIENT_REQUIRED';
  end if;
  return receipt;
end;
$$;
revoke all on function public.acknowledge_announcement_revision(uuid, integer) from public, anon, authenticated;
grant execute on function public.acknowledge_announcement_revision(uuid, integer) to authenticated;

commit;
