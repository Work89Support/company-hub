begin;

-- An open browser may still have a roster from before a staff account was disabled.
create or replace function public.require_active_work_assignees()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  next_ids text[];
  previous_ids text[] := '{}';
begin
  if tg_table_name='task_assignees' then
    if tg_op='UPDATE' then previous_ids := array[old.user_id::text]; end if;
    next_ids := array[new.user_id::text];
  else
    next_ids := array[new.assignee_id::text] || array(
      select jsonb_array_elements_text(case when jsonb_typeof(new.source_payload->'assignee_profile_ids')='array'
        then new.source_payload->'assignee_profile_ids' else '[]'::jsonb end)
    );
    if tg_op='UPDATE' then
      previous_ids := array_remove(array[old.assignee_id::text],null) || array(
        select jsonb_array_elements_text(case when jsonb_typeof(old.source_payload->'assignee_profile_ids')='array'
          then old.source_payload->'assignee_profile_ids' else '[]'::jsonb end)
      );
    end if;
  end if;
  if exists (
    select 1 from unnest(next_ids) as assignee(id)
    where nullif(assignee.id,'') is not null and not (assignee.id=any(previous_ids))
      and not exists (select 1 from public.profiles p where p.id::text=assignee.id and p.active)
  ) then
    raise exception 'ผู้รับมอบหมายปิดใช้งานแล้ว กรุณาโหลดรายชื่อและเลือกใหม่'
      using errcode='23514';
  end if;
  return new;
end;
$$;
revoke all on function public.require_active_work_assignees() from public,anon,authenticated;

drop trigger if exists require_active_work_assignees on public.task_assignees;
create trigger require_active_work_assignees
before insert or update of user_id on public.task_assignees
for each row execute function public.require_active_work_assignees();

drop trigger if exists require_active_work_assignees on public.graphic_jobs;
create trigger require_active_work_assignees
before insert or update of assignee_id,source_payload on public.graphic_jobs
for each row execute function public.require_active_work_assignees();

commit;
