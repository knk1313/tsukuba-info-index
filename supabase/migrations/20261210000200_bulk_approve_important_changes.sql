create or replace function public.admin_approve_reviews(p_review_ids uuid[], p_note text default null)
returns table (approved integer, skipped integer)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_reason public.review_reason;
  v_state public.review_state;
  v_approved integer := 0;
  v_skipped integer := 0;
begin
  perform public.require_admin();
  if coalesce(cardinality(p_review_ids), 0) > 500 then
    raise exception 'too many reviews at once' using errcode = '22023';
  end if;
  foreach v_id in array coalesce(p_review_ids, '{}') loop
    select reason, state into v_reason, v_state from public.review_queue where id = v_id;
    if v_state is distinct from 'open' or v_reason in ('duplicate', 'missing_required') then
      v_skipped := v_skipped + 1;
      continue;
    end if;
    perform public.admin_approve_review(v_id, null, coalesce(p_note, 'bulk approved'));
    v_approved := v_approved + 1;
  end loop;
  return query select v_approved, v_skipped;
end;
$$;

with closed as (
  update public.review_queue set state = 'approved', resolved_at = now(),
    resolution = jsonb_build_object('auto', true)
  where state = 'open' and reason in ('new', 'stale', 'evidence_mismatch', 'important_change')
  returning entity_id
),
published as (
  update public.entities e set status = 'published', published_at = coalesce(e.published_at, now()),
    last_verified_at = coalesce(e.last_verified_at, now())
  where e.id in (select entity_id from closed) and e.status = 'pending_review'
    and not exists (select 1 from public.review_queue q where q.entity_id = e.id and q.state = 'open'
      and q.reason not in ('new', 'stale', 'evidence_mismatch', 'important_change'))
  returning e.id
)
insert into public.entity_revisions (entity_id, actor, reason, changes)
select id, 'system', 'auto approved', jsonb_build_object('status', jsonb_build_object('after', 'published'))
from published;
