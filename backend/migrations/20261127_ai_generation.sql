-- Incremental Phase 4.1 migration. Review and apply once in Supabase SQL Editor.
-- No initial schema recreation. Only service-role callers may invoke these RPCs.
begin;

create or replace function public.start_ai_job(p_comic uuid, p_user uuid, p_key text, p_panel uuid default null, p_scene text default null, p_worker text default null)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare c public.comics%rowtype; j uuid; credits integer; balance_now integer; original_asset uuid;
begin
  select * into c from public.comics where id=p_comic and owner_id=p_user for update;
  if not found then raise exception 'comic_not_found'; end if;
  if p_worker is null or btrim(p_worker)='' then raise exception 'worker_required'; end if;
  if c.page_count is null or c.panels_per_page is null or c.page_count not between 1 and 5 or cardinality(c.panels_per_page) <> c.page_count
     or array_lower(c.panels_per_page,1) <> 1
     or exists(select 1 from unnest(c.panels_per_page) n where n is null or n not between 2 and 6) then
    raise exception 'invalid_comic_configuration';
  end if;
  if exists(select 1 from public.characters where comic_id=p_comic group by name having count(*)>1) then
    raise exception 'duplicate_character_names';
  end if;
  select id into j from public.generation_jobs where requested_by=p_user and idempotency_key=p_key;
  if found then
    if not exists(select 1 from public.generation_jobs where id=j and comic_id=p_comic and target_panel_id is not distinct from p_panel) then
      raise exception 'idempotency_conflict';
    end if;
    return j;
  end if;
  if exists(select 1 from public.generation_jobs where comic_id=p_comic and status in ('queued','processing')) then raise exception 'generation_active'; end if;
  if p_panel is not null then
    if not exists(select 1 from public.comic_panels cp join public.comic_pages pg on pg.id=cp.page_id where cp.id=p_panel and pg.comic_id=p_comic) then raise exception 'panel_not_found'; end if;
    select image_asset_id into original_asset from public.comic_panels where id=p_panel;
    credits := 2;
  else
    if exists(select 1 from public.comic_panels cp join public.comic_pages pg on pg.id=cp.page_id where pg.comic_id=p_comic and cp.image_asset_id is not null) then raise exception 'use_panel_regeneration'; end if;
    select 2 + 2*sum(x) into credits from unnest(c.panels_per_page) x;
  end if;
  select balance into balance_now from public.credit_accounts where user_id=p_user for update;
  if not found or balance_now < credits then raise exception 'insufficient_credits'; end if;
  insert into public.generation_jobs(comic_id,requested_by,job_type,target_panel_id,stage,status,progress,estimated_credits,actual_credits,idempotency_key,provider_metadata)
  values(p_comic,p_user,case when p_panel is null then 'full_comic'::public.generation_job_type else 'panel_regeneration'::public.generation_job_type end,p_panel,'queued','queued',0,credits,0,p_key,jsonb_build_object('scene_override',p_scene,'worker_instance',p_worker,'original_asset_id',original_asset)) returning id into j;
  update public.credit_accounts set balance=balance-credits where user_id=p_user;
  insert into public.credit_transactions(user_id,generation_job_id,transaction_type,amount,description,idempotency_key)
  values(p_user,j,'reservation',-credits,'AI generation credit reservation','ai-reserve:'||j);
  -- Published regeneration keeps the old completed artwork available. Full jobs
  -- only start on comics without artwork and must be private while incomplete.
  update public.comics set
    status=case when p_panel is not null and c.visibility='public' then c.status else 'queued'::public.comic_status end,
    visibility=case when p_panel is not null then c.visibility else 'private'::public.comic_visibility end,
    estimated_credits=credits where id=p_comic;
  return j;
end $$;

create or replace function public.finish_ai_job(p_job uuid, p_user uuid, p_success boolean, p_charge integer, p_error text default null, p_worker text default null, p_recovery boolean default false)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare j public.generation_jobs%rowtype; c public.comics%rowtype;
  refund integer; charge integer; complete boolean; succeeded boolean;
begin
  -- Lock comic before job consistently with start_ai_job.
  select * into c from public.comics where id=(select comic_id from public.generation_jobs where id=p_job and requested_by=p_user) and owner_id=p_user for update;
  if not found then raise exception 'job_not_found'; end if;
  select * into j from public.generation_jobs where id=p_job and requested_by=p_user for update;
  if not found then raise exception 'job_not_found'; end if;
  if j.status in ('completed','failed') then return; end if;
  if j.status not in ('queued','processing') then raise exception 'job_not_active'; end if;
  if j.job_type not in ('full_comic','panel_regeneration') then raise exception 'invalid_job_type'; end if;
  if p_worker is null or (not p_recovery and j.provider_metadata->>'worker_instance' is distinct from p_worker)
     or (p_recovery and p_success) then raise exception 'stale_worker'; end if;
  -- Do not trust an old worker's in-memory charge. Only atomically attached
  -- output assets from this job and its saved storyboard earn credits.
  select 2*count(*) into charge from jsonb_each_text(coalesce(j.provider_metadata->'generated_assets','{}'::jsonb)) g
    join public.comic_panels cp on cp.id::text=g.key and cp.image_asset_id::text=g.value
    join public.comic_pages pg on pg.id=cp.page_id and pg.comic_id=j.comic_id;
  if j.job_type='full_comic' and coalesce((j.provider_metadata->>'storyboard_saved')::boolean,false) then charge:=charge+2; end if;
  if charge > j.estimated_credits then raise exception 'invalid_charge'; end if;
  refund := j.estimated_credits-charge;
  if not p_success then
    -- For failed replacement, keep the original successful image and its
    -- completed state; only this job's target may be restored.
    if j.target_panel_id is not null then
      update public.comic_panels set generation_status=case
        when image_asset_id::text=j.provider_metadata->>'original_asset_id' and image_asset_id is not null then 'completed'::public.panel_status
        else 'failed'::public.panel_status end
      where id=j.target_panel_id and generation_status='processing';
    else
      update public.comic_panels set generation_status='failed' where generation_status='processing'
        and page_id in(select id from public.comic_pages where comic_id=j.comic_id);
    end if;
  end if;
  -- Check exact page numbers/count AND every independent panel count/number.
  -- A completed flag alone is insufficient: artwork must belong to this comic.
  select c.page_count between 1 and 5 and cardinality(c.panels_per_page)=c.page_count and array_lower(c.panels_per_page,1)=1
    and not exists(select 1 from unnest(c.panels_per_page) n where n is null or n not between 2 and 6)
    and (select count(*) from public.comic_pages where comic_id=c.id)=c.page_count
    and (select count(distinct page_number) from public.comic_pages where comic_id=c.id)=c.page_count
    and not exists(select 1 from public.comic_pages pg where pg.comic_id=c.id and (
      pg.page_number not between 1 and c.page_count
      or (select count(*) from public.comic_panels cp where cp.page_id=pg.id)<>c.panels_per_page[pg.page_number]
      or (select count(distinct panel_number) from public.comic_panels cp where cp.page_id=pg.id)<>c.panels_per_page[pg.page_number]
      or exists(select 1 from public.comic_panels cp left join public.media_assets a on a.id=cp.image_asset_id
        where cp.page_id=pg.id and (cp.panel_number not between 1 and c.panels_per_page[pg.page_number]
          or cp.generation_status is distinct from 'completed'::public.panel_status or a.id is null or a.owner_id is distinct from p_user
          or a.comic_id is distinct from c.id or a.asset_type is distinct from 'panel_artwork'::public.asset_type or a.bucket_name is distinct from 'comic-assets'))
    )) into complete;
  complete := coalesce(complete,false);
  succeeded := p_success and case when j.job_type='full_comic' then complete else
    exists(select 1 from public.comic_panels cp where cp.id=j.target_panel_id and cp.generation_status='completed'
      and (j.provider_metadata->'generated_assets'->>cp.id::text)=cp.image_asset_id::text) end;
  update public.credit_accounts set balance=balance+refund where user_id=p_user;
  if not found then raise exception 'credit_account_not_found'; end if;
  -- Release the reservation in the transaction history, then record actual usage.
  -- Their net equals the single balance adjustment above; no zero-amount row.
  insert into public.credit_transactions(user_id,generation_job_id,transaction_type,amount,description,idempotency_key)
  values(p_user,p_job,'refund',j.estimated_credits,'Generation reservation released on settlement','ai-release:'||p_job);
  if charge > 0 then
    insert into public.credit_transactions(user_id,generation_job_id,transaction_type,amount,description,idempotency_key)
    values(p_user,p_job,'usage',-charge,'Final generated-content credit usage','ai-usage:'||p_job);
  end if;
  update public.generation_jobs set status=case when succeeded then 'completed'::public.comic_status else 'failed'::public.comic_status end,
    stage=case when succeeded then 'completed'::public.generation_stage else 'failed'::public.generation_stage end,
    progress=case when succeeded then 100 else progress end, actual_credits=charge,
    error_message=case when succeeded then null else coalesce(p_error,'Required comic pages or artwork are incomplete.') end,completed_at=now() where id=p_job;
  update public.comics set status=case when complete then 'completed'::public.comic_status else 'failed'::public.comic_status end,
    visibility=case when complete then visibility else 'private'::public.comic_visibility end,
    actual_credits=actual_credits+charge where id=j.comic_id;
end $$;

create or replace function public.save_ai_storyboard(p_job uuid, p_user uuid, p_plan jsonb, p_worker text default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare c uuid; j public.generation_jobs%rowtype; expected public.comics%rowtype;
  pg jsonb; pn jsonb; ch jsonb; tx jsonb; pgid uuid; pnid uuid; chid uuid; nm text;
begin
  select comic_id into c from public.generation_jobs where id=p_job and requested_by=p_user;
  if c is null then raise exception 'job_not_found'; end if;
  select * into expected from public.comics where id=c and owner_id=p_user for update;
  if not found then raise exception 'comic_not_found'; end if;
  select * into j from public.generation_jobs where id=p_job and requested_by=p_user and comic_id=c for update;
  if not found or j.status<>'processing' or j.job_type<>'full_comic' or j.target_panel_id is not null then raise exception 'job_not_active_full_comic'; end if;
  if p_worker is null or j.provider_metadata->>'worker_instance' is distinct from p_worker then raise exception 'stale_worker'; end if;
  if coalesce((j.provider_metadata->>'storyboard_saved')::boolean,false) then raise exception 'storyboard_already_saved'; end if;
  if jsonb_typeof(p_plan->'characters') is distinct from 'array' or jsonb_typeof(p_plan->'pages') is distinct from 'array' then raise exception 'invalid_storyboard'; end if;
  if jsonb_array_length(p_plan->'characters')>6 or exists(
    select 1 from jsonb_array_elements(p_plan->'characters') x group by x->>'name' having count(*)>1
  ) or exists(select 1 from public.characters where comic_id=c group by name having count(*)>1)
    or exists(select 1 from jsonb_array_elements(p_plan->'characters') x where nullif(btrim(x->>'name'),'') is null) then raise exception 'duplicate_or_invalid_character_names'; end if;
  if exists(select 1 from public.characters where comic_id=c) and (
    exists(select name from public.characters where comic_id=c except select x->>'name' from jsonb_array_elements(p_plan->'characters') x)
    or exists(select x->>'name' from jsonb_array_elements(p_plan->'characters') x except select name from public.characters where comic_id=c)
  ) then raise exception 'character_identity_mismatch'; end if;
  if jsonb_array_length(p_plan->'pages')<>expected.page_count then raise exception 'invalid_page_count'; end if;
  if exists(select 1 from jsonb_array_elements(p_plan->'pages') with ordinality a(value,n)
    where (value->>'page_number')::integer is distinct from n::integer) then raise exception 'invalid_page_order'; end if;
  for pg in select value from jsonb_array_elements(p_plan->'pages') loop
    if (pg->>'page_number')::integer not between 1 and expected.page_count then raise exception 'invalid_page_number'; end if;
    if jsonb_array_length(pg->'panels')<>expected.panels_per_page[(pg->>'page_number')::integer] then raise exception 'invalid_panel_count'; end if;
    if exists(select 1 from jsonb_array_elements(pg->'panels') with ordinality a(value,n)
      where (value->>'panel_number')::integer is distinct from n::integer) then raise exception 'invalid_panel_order'; end if;
  end loop;
  if exists(select 1 from public.comic_panels cp join public.comic_pages p on p.id=cp.page_id where p.comic_id=c and cp.image_asset_id is not null) then raise exception 'existing_artwork_preserved'; end if;
  if not exists(select 1 from public.characters where comic_id=c) then
    for ch in select value from jsonb_array_elements(p_plan->'characters') loop
      insert into public.characters(comic_id,name,role,appearance,hair,eyes,clothing,distinctive_features,personality,abilities)
      values(c,ch->>'name',(ch->>'role')::public.character_role,ch->>'appearance',ch->>'hair',ch->>'eyes',ch->>'clothing',ch->>'distinctive_features',ch->>'personality',ch->>'abilities');
    end loop;
  end if;
  delete from public.panel_text_elements where panel_id in(select cp.id from public.comic_panels cp join public.comic_pages p on p.id=cp.page_id where p.comic_id=c);
  delete from public.panel_characters where panel_id in(select cp.id from public.comic_panels cp join public.comic_pages p on p.id=cp.page_id where p.comic_id=c);
  delete from public.comic_panels where page_id in(select id from public.comic_pages where comic_id=c);
  delete from public.comic_pages where comic_id=c;
  for pg in select value from jsonb_array_elements(p_plan->'pages') loop
    insert into public.comic_pages(comic_id,page_number) values(c,(pg->>'page_number')::integer) returning id into pgid;
    for pn in select value from jsonb_array_elements(pg->'panels') loop
      insert into public.comic_panels(page_id,panel_number,scene_description,generation_status,layout_config)
      values(pgid,(pn->>'panel_number')::integer,pn->>'scene_description','pending',jsonb_build_object('composition',pn->>'composition')) returning id into pnid;
      for nm in select jsonb_array_elements_text(pn->'character_names') loop
        select id into strict chid from public.characters where comic_id=c and name=nm;
        insert into public.panel_characters(panel_id,character_id) values(pnid,chid);
      end loop;
      for tx in select value from jsonb_array_elements(pn->'text_elements') loop
        chid := null;
        if tx->>'character_name' is not null then select id into strict chid from public.characters where comic_id=c and name=tx->>'character_name'; end if;
        insert into public.panel_text_elements(panel_id,element_type,character_id,content,reading_order,position_config,style_config)
        values(pnid,(tx->>'element_type')::public.text_element_type,chid,tx->>'content',(tx->>'reading_order')::integer,tx->'position_config',
          (tx->'style_config') || jsonb_build_object('speakerName',coalesce(tx->>'character_name','Narrator')));
      end loop;
    end loop;
  end loop;
  update public.comics set title=p_plan->>'title' where id=c;
  update public.generation_jobs set provider_metadata=provider_metadata || '{"storyboard_saved":true}'::jsonb where id=p_job;
end $$;

-- Worker writes share the same lock order: comic -> job -> panel/account.
create or replace function public.advance_ai_job(p_job uuid,p_user uuid,p_worker text,p_stage public.generation_stage,p_progress integer,p_claim boolean default false)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare c uuid; j public.generation_jobs%rowtype;
begin
  select comic_id into c from public.generation_jobs where id=p_job and requested_by=p_user;
  perform 1 from public.comics where id=c and owner_id=p_user for update;
  if not found then raise exception 'job_not_found'; end if;
  select * into j from public.generation_jobs where id=p_job and requested_by=p_user and comic_id=c for update;
  if not found then raise exception 'job_not_found'; end if;
  if p_claim and j.status<>'queued' then return false; end if;
  if p_worker is null or j.provider_metadata->>'worker_instance' is distinct from p_worker then raise exception 'stale_worker'; end if;
  if (p_claim and j.status<>'queued') or (not p_claim and j.status<>'processing') then raise exception 'job_not_active'; end if;
  if p_progress is null or p_progress not between 0 and 99 or p_stage in ('completed','failed','queued') then raise exception 'invalid_progress'; end if;
  update public.generation_jobs set status='processing',stage=p_stage,progress=p_progress,
    started_at=coalesce(started_at,now()) where id=p_job;
  update public.comics set status='processing' where id=c and visibility='private';
  return true;
end $$;

create or replace function public.save_ai_panel(p_job uuid,p_user uuid,p_worker text,p_panel uuid,p_state text,p_asset uuid default null,p_scene text default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare c uuid; j public.generation_jobs%rowtype; pn public.comic_panels%rowtype;
begin
  select comic_id into c from public.generation_jobs where id=p_job and requested_by=p_user;
  perform 1 from public.comics where id=c and owner_id=p_user for update;
  if not found then raise exception 'job_not_found'; end if;
  select * into j from public.generation_jobs where id=p_job and requested_by=p_user and comic_id=c for update;
  if not found or j.status<>'processing' then raise exception 'job_not_active'; end if;
  if p_worker is null or j.provider_metadata->>'worker_instance' is distinct from p_worker then raise exception 'stale_worker'; end if;
  if j.job_type not in ('full_comic','panel_regeneration') or (j.target_panel_id is not null and j.target_panel_id<>p_panel) then raise exception 'invalid_job_target'; end if;
  select cp.* into pn from public.comic_panels cp join public.comic_pages pg on pg.id=cp.page_id
    where cp.id=p_panel and pg.comic_id=c for update of cp;
  if not found then raise exception 'panel_not_found'; end if;
  if p_state='completed' then
    if not exists(select 1 from public.media_assets where id=p_asset and owner_id=p_user and comic_id=c
      and asset_type='panel_artwork' and bucket_name='comic-assets') then raise exception 'invalid_panel_asset'; end if;
    update public.comic_panels set image_asset_id=p_asset,generation_status='completed',
      scene_description=coalesce(p_scene,scene_description) where id=p_panel;
    update public.generation_jobs set provider_metadata=jsonb_set(provider_metadata,'{generated_assets}',
      coalesce(provider_metadata->'generated_assets','{}'::jsonb) || jsonb_build_object(p_panel::text,p_asset::text)) where id=p_job;
  elsif p_state='processing' then
    if not exists(select 1 from public.comics where id=c and visibility='public') then
      update public.comic_panels set generation_status='processing' where id=p_panel;
    end if;
  elsif p_state='failed' then
    update public.comic_panels set generation_status=case when image_asset_id is not null then 'completed'::public.panel_status else 'failed'::public.panel_status end where id=p_panel;
  else raise exception 'invalid_panel_state';
  end if;
end $$;

revoke all on function public.start_ai_job(uuid,uuid,text,uuid,text,text) from public,anon,authenticated;
revoke all on function public.finish_ai_job(uuid,uuid,boolean,integer,text,text,boolean) from public,anon,authenticated;
revoke all on function public.save_ai_storyboard(uuid,uuid,jsonb,text) from public,anon,authenticated;
revoke all on function public.advance_ai_job(uuid,uuid,text,public.generation_stage,integer,boolean) from public,anon,authenticated;
revoke all on function public.save_ai_panel(uuid,uuid,text,uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.start_ai_job(uuid,uuid,text,uuid,text,text) to service_role;
grant execute on function public.finish_ai_job(uuid,uuid,boolean,integer,text,text,boolean) to service_role;
grant execute on function public.save_ai_storyboard(uuid,uuid,jsonb,text) to service_role;
grant execute on function public.advance_ai_job(uuid,uuid,text,public.generation_stage,integer,boolean) to service_role;
grant execute on function public.save_ai_panel(uuid,uuid,text,uuid,text,uuid,text) to service_role;
commit;
