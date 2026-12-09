create or replace function public.admin_create_entity(p_kind public.entity_kind, p_name text, p_changes jsonb default '{}'::jsonb)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_public_id text;
  v_source uuid;
begin
  perform public.require_admin();
  insert into public.sources (slug, name, url, fetch_method, license, attribution, commercial_use, permission_required,
    enabled, notes)
  values ('manual', '運営者が確かめた情報', 'https://tsukuba-about.com/', 'manual', '運営者の確認', '運営者が公式サイトで確かめた情報',
    'allowed', false, false, '管理画面から手で入れたデータ')
  on conflict (slug) do nothing;
  select id into v_source from public.sources where slug = 'manual';
  insert into public.entities (kind, status, verification, name, field_origins)
  values (p_kind, 'pending_review', 'human_verified', p_name,
    jsonb_build_object('name', jsonb_build_object('by', 'human', 'user', auth.uid())))
  returning id, public_id into v_id, v_public_id;
  if p_kind = 'event' then
    insert into public.events (entity_id) values (v_id);
  else
    insert into public.places (entity_id, kind) values (v_id, p_kind);
  end if;
  insert into public.entity_sources (entity_id, source_id, external_key, source_url)
  values (v_id, v_source, v_public_id, coalesce(p_changes ->> 'official_url', 'https://tsukuba-about.com/'));
  perform public.admin_apply_changes(v_id, p_changes - 'name', 'created by admin');
  insert into public.entity_revisions (entity_id, actor, actor_user, reason, changes)
  values (v_id, 'human', auth.uid(), 'created', jsonb_build_object('name', jsonb_build_object('after', p_name)));
  insert into public.review_queue (entity_id, reason, detail)
  values (v_id, 'new', jsonb_build_object('created_by', auth.uid()));
  return v_public_id;
end;
$$;

