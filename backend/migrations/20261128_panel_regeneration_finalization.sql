-- Phase 4.2.4 incremental migration: apply manually AFTER the existing Phase 4.1 migration.
-- Replacement attachment, metadata and credit/job settlement share one transaction.
-- No tables, policies, enums or historical records are changed by installation.
begin;
create or replace function public.complete_ai_panel_regeneration(
  p_job uuid, p_user uuid, p_worker text, p_panel uuid, p_asset uuid, p_scene text default null
) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare c uuid; j public.generation_jobs%rowtype;
begin
  select comic_id into c from public.generation_jobs where id=p_job and requested_by=p_user;
  perform 1 from public.comics where id=c and owner_id=p_user for update;
  if not found then raise exception 'job_not_found'; end if;
  select * into j from public.generation_jobs where id=p_job and requested_by=p_user and comic_id=c for update;
  if not found then raise exception 'job_not_found'; end if;
  if j.job_type<>'panel_regeneration' or j.target_panel_id is distinct from p_panel or j.estimated_credits is distinct from 2 then raise exception 'invalid_job_target'; end if;
  if p_worker is null or j.provider_metadata->>'worker_instance' is distinct from p_worker then raise exception 'stale_worker'; end if;
  if j.status not in ('processing','completed') then raise exception 'job_not_active'; end if;
  if not exists(select 1 from public.comic_panels cp join public.comic_pages pg on pg.id=cp.page_id
    where cp.id=p_panel and pg.comic_id=c) then raise exception 'panel_not_found'; end if;
  if p_asset is null or p_asset::text=j.provider_metadata->>'original_asset_id'
    or not exists(select 1 from public.media_assets a where a.id=p_asset and a.owner_id=p_user and a.comic_id=c
      and a.asset_type='panel_artwork' and a.bucket_name='comic-assets' and a.mime_type='image/png'
      and a.width between 1 and 2048 and a.height between 1 and 2048 and a.file_size_bytes between 1 and 12582912
      and a.storage_path=p_user::text||'/'||c::text||'/panel_artwork/'||p_asset::text||'.png'
      and exists(select 1 from storage.objects o where o.bucket_id=a.bucket_name and o.name=a.storage_path
        and coalesce(to_jsonb(o)->>'owner_id',to_jsonb(o)->>'owner',p_user::text)=p_user::text))
    then raise exception 'invalid_panel_asset'; end if;
  if j.status='processing' then
    perform public.save_ai_panel(p_job,p_user,p_worker,p_panel,'completed',p_asset,p_scene);
    perform public.finish_ai_job(p_job,p_user,true,2,null,p_worker,false);
  end if;
  -- Also validates an idempotent repeat. Failure rolls the whole call back:
  -- the previous pointer and all credit rows remain unchanged.
  if not exists(select 1 from public.generation_jobs gj join public.comic_panels cp on cp.id=gj.target_panel_id
    join public.comics cm on cm.id=gj.comic_id
    where gj.id=p_job and gj.status='completed' and gj.stage='completed' and gj.progress=100
      and gj.completed_at is not null and gj.error_message is null and gj.actual_credits=2
      and cp.generation_status='completed' and cp.image_asset_id=p_asset
      and cm.status in ('completed','failed') and (cm.status='completed' or cm.visibility='private')
      and gj.provider_metadata->'generated_assets'->>p_panel::text=p_asset::text)
    then raise exception 'regeneration_finalization_incomplete'; end if;
  if (select count(*) from public.credit_transactions where generation_job_id=p_job)<>3
    or not exists(select 1 from public.credit_transactions where generation_job_id=p_job and user_id=p_user and transaction_type='reservation' and amount=-2 and idempotency_key='ai-reserve:'||p_job)
    or not exists(select 1 from public.credit_transactions where generation_job_id=p_job and user_id=p_user and transaction_type='refund' and amount=2 and idempotency_key='ai-release:'||p_job)
    or not exists(select 1 from public.credit_transactions where generation_job_id=p_job and user_id=p_user and transaction_type='usage' and amount=-2 and idempotency_key='ai-usage:'||p_job)
    then raise exception 'regeneration_settlement_incomplete'; end if;
  if j.status='processing' then
    update public.generation_jobs set provider_metadata=provider_metadata || jsonb_build_object(
      'atomic_regeneration_finalization',jsonb_build_object('at',now(),'asset_id',p_asset)) where id=p_job;
  end if;
end $$;
revoke all on function public.complete_ai_panel_regeneration(uuid,uuid,text,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.complete_ai_panel_regeneration(uuid,uuid,text,uuid,uuid,text) to service_role;
notify pgrst, 'reload schema';
commit;
