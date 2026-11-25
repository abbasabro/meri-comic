-- Required for atomic deep-copy duplication. Do not run the original schema again.
-- Apply only after review in the target Supabase project.

create or replace function public.duplicate_comic(
    p_source_comic_id uuid,
    p_owner_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    source_comic public.comics%rowtype;
    new_comic_id uuid;
    old_character public.characters%rowtype;
    old_page public.comic_pages%rowtype;
    old_panel public.comic_panels%rowtype;
    old_text public.panel_text_elements%rowtype;
    new_character_id uuid;
    new_page_id uuid;
    new_panel_id uuid;
    mapped_character_id uuid;
begin
    select * into source_comic
    from public.comics
    where id = p_source_comic_id and owner_id = p_owner_id
    for share;

    if not found then
        raise exception 'source comic not found' using errcode = 'P0002';
    end if;

    insert into public.comics (
        owner_id, title, original_story, refined_story, input_language,
        dialogue_language, genre, art_style, reading_direction, page_count,
        panels_per_page, visibility, status, estimated_credits, actual_credits
    ) values (
        p_owner_id, source_comic.title || ' (Copy)', source_comic.original_story,
        source_comic.refined_story, source_comic.input_language,
        source_comic.dialogue_language, source_comic.genre, source_comic.art_style,
        source_comic.reading_direction, source_comic.page_count,
        source_comic.panels_per_page, 'private', 'draft',
        source_comic.estimated_credits, 0
    ) returning id into new_comic_id;

    create temporary table _duplicate_character_map (old_id uuid primary key, new_id uuid not null) on commit drop;
    create temporary table _duplicate_page_map (old_id uuid primary key, new_id uuid not null) on commit drop;
    create temporary table _duplicate_panel_map (old_id uuid primary key, new_id uuid not null) on commit drop;

    for old_character in select * from public.characters where comic_id = p_source_comic_id order by created_at loop
        insert into public.characters (comic_id, name, role, appearance, hair, eyes, clothing, distinctive_features, personality, abilities)
        values (new_comic_id, old_character.name, old_character.role, old_character.appearance, old_character.hair, old_character.eyes, old_character.clothing, old_character.distinctive_features, old_character.personality, old_character.abilities)
        returning id into new_character_id;
        insert into _duplicate_character_map values (old_character.id, new_character_id);
    end loop;

    for old_page in select * from public.comic_pages where comic_id = p_source_comic_id order by page_number loop
        insert into public.comic_pages (comic_id, page_number)
        values (new_comic_id, old_page.page_number)
        returning id into new_page_id;
        insert into _duplicate_page_map values (old_page.id, new_page_id);
    end loop;

    for old_panel in
        select cp.* from public.comic_panels cp
        join public.comic_pages p on p.id = cp.page_id
        where p.comic_id = p_source_comic_id order by p.page_number, cp.panel_number
    loop
        select new_id into new_page_id from _duplicate_page_map where old_id = old_panel.page_id;
        insert into public.comic_panels (page_id, panel_number, scene_description, image_asset_id, generation_status, layout_config)
        values (new_page_id, old_panel.panel_number, old_panel.scene_description, null, 'pending', old_panel.layout_config)
        returning id into new_panel_id;
        insert into _duplicate_panel_map values (old_panel.id, new_panel_id);
    end loop;

    insert into public.panel_characters (panel_id, character_id)
    select pm.new_id, cm.new_id
    from public.panel_characters pc
    join _duplicate_panel_map pm on pm.old_id = pc.panel_id
    join _duplicate_character_map cm on cm.old_id = pc.character_id;

    for old_text in
        select pte.* from public.panel_text_elements pte
        join public.comic_panels cp on cp.id = pte.panel_id
        join public.comic_pages p on p.id = cp.page_id
        where p.comic_id = p_source_comic_id order by p.page_number, cp.panel_number, pte.reading_order
    loop
        select new_id into new_panel_id from _duplicate_panel_map where old_id = old_text.panel_id;
        mapped_character_id := null;
        if old_text.character_id is not null then
            select new_id into mapped_character_id from _duplicate_character_map where old_id = old_text.character_id;
        end if;
        insert into public.panel_text_elements (panel_id, element_type, character_id, content, reading_order, position_config, style_config)
        values (new_panel_id, old_text.element_type, mapped_character_id, old_text.content, old_text.reading_order, old_text.position_config, old_text.style_config);
    end loop;

    -- Asset rows and storage files are intentionally not copied. Panel artwork is
    -- detached and character reference relationships are omitted until an
    -- independent storage-copy workflow exists.
    return new_comic_id;
end;
$$;

revoke all on function public.duplicate_comic(uuid, uuid) from public;
grant execute on function public.duplicate_comic(uuid, uuid) to service_role;
