-- Phase 4.2.5. Apply AFTER 20261128_panel_regeneration_finalization.sql.
-- Catalog-only capability RPC: no user data access or mutation, so no owner parameter.
begin;
create or replace function public.ai_generation_capabilities()
returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
  select jsonb_build_object('version',1,'functions',coalesce(jsonb_object_agg(name,contracts),'{}'::jsonb))
  from (
    select p.proname as name, jsonb_agg(jsonb_build_object(
      'names',p.proargnames,
      'types',(select jsonb_agg(format_type(t.oid,null) order by args.ordinality)
        from unnest(p.proargtypes::oid[]) with ordinality args(oid,ordinality)
        join pg_type t on t.oid=args.oid),
      'defaults',pg_get_expr(p.proargdefaults,0),
      'returns',format_type(rt.oid,null),
      'safe',p.prosecdef and not p.proretset and p.prokind='f'
        and coalesce(p.proconfig @> array['search_path=public, pg_temp'],false)
        and has_function_privilege('service_role',p.oid,'execute')
        and not has_function_privilege('anon',p.oid,'execute')
        and not has_function_privilege('authenticated',p.oid,'execute')
        and not exists(select 1 from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) acl
          where acl.grantee=0 and acl.privilege_type='EXECUTE')
    )) as contracts
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace join pg_type rt on rt.oid=p.prorettype
    where n.nspname='public' and p.proname in ('start_ai_job','save_ai_storyboard','advance_ai_job',
      'save_ai_panel','finish_ai_job','complete_ai_panel_regeneration') group by p.proname
  ) contracts;
$$;
revoke all on function public.ai_generation_capabilities() from public,anon,authenticated;
grant execute on function public.ai_generation_capabilities() to service_role;
notify pgrst, 'reload schema';
commit;
