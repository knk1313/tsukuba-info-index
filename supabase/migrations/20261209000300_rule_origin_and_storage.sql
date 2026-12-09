alter type public.verification_state add value if not exists 'rule_extracted';
alter type public.change_actor add value if not exists 'rule';

insert into storage.buckets (id, name, public)
values ('raw-documents', 'raw-documents', false)
on conflict (id) do nothing;
