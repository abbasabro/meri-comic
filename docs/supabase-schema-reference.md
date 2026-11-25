ACTUAL SUPABASE DATABASE REFERENCE

The following is based on the actual schema information supplied by the project owner.

Treat these details as the current database reference.

Do not invent columns, relationships, constraints or enum values.

4.1 Tables and columns

profiles

id: uuid, primary key, references auth.users according to the original database design; verify actual foreign key.

No other columns are currently present.

Do not assume display_name or avatar_path exists.

comics

id: uuid, primary key, default gen_random_uuid()

owner_id: uuid, not null

title: text, not null, default 'Untitled Comic'

original_story: text, not null

refined_story: text, nullable

input_language: input_language enum, default english

dialogue_language: dialogue_language enum, default english

genre: comic_genre enum, default fantasy

art_style: art_style enum, default western_comic

reading_direction: reading_direction enum, default ltr

page_count: integer, default 3

panels_per_page: integer array, default [2,4,3]

visibility: comic_visibility enum, default private

status: comic_status enum, default draft

estimated_credits: integer, nullable

actual_credits: integer, default 0

created_at: timestamptz, default now()

updated_at: timestamptz, default now()

published_at: timestamptz, nullable

media_assets

id: uuid, primary key

owner_id: uuid, not null

comic_id: uuid, nullable

asset_type: asset_type enum, not null

bucket_name: text, default comic-assets

storage_path: text, not null

mime_type: text, not null

file_size_bytes: bigint, nullable

width: integer, nullable

height: integer, nullable

created_at: timestamptz, default now()

characters

id: uuid, primary key

comic_id: uuid, not null

name: text, not null

role: character_role enum, default supporting

appearance: text, nullable

hair: text, nullable

eyes: text, nullable

clothing: text, nullable

distinctive_features: text, nullable

personality: text, nullable

abilities: text, nullable

created_at: timestamptz, default now()

updated_at: timestamptz, default now()

character_reference_images

id: uuid, primary key

character_id: uuid, not null

asset_id: uuid, not null

created_at: timestamptz, default now()

Unique constraint: character_id + asset_id.

comic_pages

id: uuid, primary key

comic_id: uuid, not null

page_number: integer, not null

created_at: timestamptz, default now()

updated_at: timestamptz, default now()

Unique constraint: comic_id + page_number.

comic_panels

id: uuid, primary key

page_id: uuid, not null

panel_number: integer, not null

scene_description: text, nullable

image_asset_id: uuid, nullable

generation_status: panel_status enum, default pending

layout_config: jsonb, default {}

created_at: timestamptz, default now()

updated_at: timestamptz, default now()

Unique constraint: page_id + panel_number.

panel_characters

panel_id: uuid, not null

character_id: uuid, not null

Composite primary key: panel_id + character_id.

panel_text_elements

id: uuid, primary key

panel_id: uuid, not null

element_type: text_element_type enum, default speech_bubble

character_id: uuid, nullable

content: text, not null

reading_order: integer, default 1

position_config: jsonb, default {}

style_config: jsonb, default {}

created_at: timestamptz, default now()

generation_jobs

id: uuid, primary key

comic_id: uuid, not null

requested_by: uuid, not null

job_type: generation_job_type enum, not null

target_panel_id: uuid, nullable

stage: generation_stage enum, default queued

status: comic_status enum, default queued

progress: integer, nullable

estimated_credits: integer, nullable

actual_credits: integer, default 0

idempotency_key: text, not null

error_message: text, nullable

provider_metadata: jsonb, default {}

started_at: timestamptz, nullable

completed_at: timestamptz, nullable

created_at: timestamptz, default now()

updated_at: timestamptz, default now()

Unique constraint: requested_by + idempotency_key.

credit_accounts

user_id: uuid, primary key

balance: integer, default 0

updated_at: timestamptz, default now()

credit_transactions

id: uuid, primary key

user_id: uuid, not null

generation_job_id: uuid, nullable

transaction_type: credit_transaction_type enum, not null

amount: integer, not null

description: text, nullable

idempotency_key: text, nullable

created_at: timestamptz, default now()

Unique constraint: idempotency_key.

4.2 Actual enum values

Use these exact existing values.

art_style

western_comic

anime_manga

cartoon

watercolor

semi_realistic

asset_type

character_reference

panel_artwork

comic_cover

other

character_role

protagonist

antagonist

supporting

comic_genre

horror

fantasy

adventure

comedy

drama

educational

science_fiction

comic_status

draft

queued

processing

completed

failed

comic_visibility

private

public

credit_transaction_type

initial_grant

purchase

reservation

usage

refund

adjustment

dialogue_language

english

roman_urdu

urdu_script

generation_job_type

full_comic

panel_regeneration

story_refinement

generation_stage

queued

story_planning

storyboarding

character_preparation

image_generation

page_assembly

saving

completed

failed

input_language

english

roman_urdu

urdu_script

panel_status

pending

queued

processing

completed

failed

reading_direction

ltr

rtl

text_element_type

speech_bubble

narration

caption

Never use enum values that do not exist in the actual database without first creating an approved migration.

4.3 Existing indexes

The database currently has:

Primary-key indexes on all applicable tables.

characters_comic_idx

comic_pages_comic_idx

comic_panels_page_idx

comics_owner_idx

comics_public_explore_idx

comics_updated_at_idx

comics_visibility_idx

credit_transactions_job_idx

credit_transactions_user_idx

generation_jobs_comic_idx

generation_jobs_status_idx

generation_jobs_user_idx

media_assets_comic_idx

media_assets_owner_idx

panel_text_elements_panel_idx

It also has unique indexes corresponding to the composite constraints listed above.

Do not recreate existing indexes unnecessarily.

4.4 Existing triggers

The following BEFORE UPDATE triggers use set_updated_at():

characters_updated_at

comic_pages_updated_at

comic_panels_updated_at

comics_updated_at

credit_accounts_updated_at

generation_jobs_updated_at

panel_text_updated_at

profiles_updated_at

No signup/profile initialization trigger appeared in the supplied trigger query.

Verify whether profile and credit account initialization exists elsewhere before implementing it.

4.5 Existing RLS policies

The following policies currently exist.

profiles

Users can view own profile.

Users can update own profile.

comics

Anyone can view public completed comics.

Users can create own private comics.

Users can update own comics.

Users can delete own comics.

Authenticated users can view own comics and public completed comics.

characters

Manage own characters.

Read characters belonging to own or public completed comics.

character_reference_images

Manage own character references.

Read references belonging to own or public completed comics.

comic_pages

Manage own comic pages.

Read pages belonging to own or public completed comics.

comic_panels

Manage own comic panels.

Read panels belonging to own or public completed comics.

panel_characters

Manage panel characters belonging to own comics.

Read panel characters belonging to own or public completed comics.

panel_text_elements

Manage panel text belonging to own comics.

Read panel text belonging to own or public completed comics.

media_assets

Insert own media metadata.

Update own media metadata.

Delete own media metadata.

Read permitted media metadata.

generation_jobs

Users can view their own generation jobs.

credit_accounts

Users can view their own credit account.

credit_transactions

Users can view their own credit history.

Important: the frontend must not directly manipulate credit balances or generation jobs.

4.6 Foreign-key findings and unresolved issues

The supplied foreign-key query confirms these relationships:

character_reference_images.asset_id → media_assets.id

character_reference_images.character_id → characters.id

characters.comic_id → comics.id

comic_pages.comic_id → comics.id

comic_panels.image_asset_id → media_assets.id

comic_panels.page_id → comic_pages.id

credit_transactions.generation_job_id → generation_jobs.id

generation_jobs.comic_id → comics.id

generation_jobs.target_panel_id → comic_panels.id

media_assets.comic_id → comics.id

panel_characters.character_id → characters.id

panel_characters.panel_id → comic_panels.id

panel_text_elements.character_id → characters.id

panel_text_elements.panel_id → comic_panels.id

The supplied foreign-key results did not show the following user relationships:

comics.owner_id → auth.users.id

profiles.id → auth.users.id

credit_accounts.user_id → auth.users.id

credit_transactions.user_id → auth.users.id

generation_jobs.requested_by → auth.users.id

media_assets.owner_id → auth.users.id

Some may be missing from the database. Verify the actual constraints.

Do not assume they exist.

Do not silently add or alter foreign keys. Propose a safe migration after checking existing data and dependencies.

Other issues to investigate:

No signup initialization trigger appeared in the supplied trigger list.

The profiles table currently has only an id column.

generation_jobs.status uses comic_status; preserve this existing enum unless an approved migration changes it.

character_reference_images has a unique character/asset pair, but not necessarily one reference image per character.

Storage object policies have not yet been supplied. Inspect them separately.

The supplied constraints and index queries must be interpreted as composite constraints where applicable, not as separate unique constraints on every column.