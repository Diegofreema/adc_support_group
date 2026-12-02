# 0001. Bulk support group import from CSV

**Date**: 2026-11-29
**Status**: In Progress

## Summary

Super admins and staff can upload a CSV file of up to 250,000 people and turn it into a support group, either a new one or an existing one. The browser reads the file and sends it in small pieces. A background job in the database checks every row, matches each person's polling unit, and writes them in batches, so the app stays fast for everyone else. People with no account are stored as "not joined yet" entries that link to them on their own when they sign up or sign in with that phone. Polling units the system can't match for sure go to a simple fix screen, where one choice fixes every row with the same spelling, and the fix is remembered for next time.

## Requirements

**User stories**:
- As a super admin or staff member, I want to upload a group's member list as a CSV so that a whole group (up to 200,000 people) is in the app in minutes, not days.
- As a state admin, I want to import only the people in my state so that I can't change other states' groups by mistake.
- As an admin, I want the system to set polling units it is sure about and show me the rest grouped by spelling so that I fix hundreds of rows with one tap.
- As an imported person with no account, I want to land in my group with my polling unit already set when I sign up, without doing anything extra.
- As a group leader, I want to see imported people who haven't joined yet in my members list so that I can share the join link with them.

**Acceptance criteria**:
- **AC-1**: Staff (`private.require_active_staff`) can start an import and choose **Create a new group** or **Add to an existing group**. A state admin can only pick existing groups in their own state and can only create groups in their own state; national groups are for national staff and super admins. Anyone else gets "You can't import into this group."
- **AC-2**: Only `.csv` files are accepted, up to 250,000 data rows and 60 MB. A larger file or another type gets a plain message (for example "This file has 312,400 rows. The most is 250,000. Split it into two files and upload each one."). The page stays responsive while the file is read (scrolling and tapping keep working).
- **AC-3**: Column headings are matched to fields on their own (full name, phone, email, PU code, PU name, ward, LGA, state, chapter) and the admin can change any mapping. Full name and phone must be mapped before continuing. The first 10 rows are shown as a preview.
- **AC-4**: Rows are sent in chunks of 5,000. Sending a chunk again never creates duplicate rows. The screen shows rows sent out of total.
- **AC-5**: If the upload stops (tab closed, network lost), the import page says "Upload stopped at 120,000 of 200,000. Choose the same file to carry on." Picking the same file sends only the missing rows. A different file is refused with "This isn't the same file. Choose the file you started with, or start a new import."
- **AC-6**: A row with no full name (under 2 letters), a phone that isn't a valid Nigerian mobile number, or a phone already used by an earlier valid row in the file ("Same phone as row 14") can't be imported. Duplicates are checked only among rows that pass the name and phone checks, and the earliest valid row wins. Row numbers match the spreadsheet's row numbers (header is row 1). These rows are listed with a plain reason and can be downloaded as a CSV with a **Problem** column.
- **AC-7**: Every importable row gets one match level. **Sure**: a valid PU code whose unit agrees with the typed state and LGA (or none typed), or a PU name that exactly matches (after cleanup) a unit or a remembered fix in the resolved ward. The unit is set on its own. **Check these** (suggested): a valid PU code that disagrees with the typed state or LGA, or a similar name in the ward or LGA, shown with its top 3 matches. **Needs a unit** (unmatched): nothing close. **No area given**: no PU columns filled. A PU code that doesn't exist falls back to name matching (with no name, the row needs a unit). If the state, LGA or ward was found only by a close spelling, the best the row can get is Check these, never Sure. A similar name never sets a unit without an admin choosing it.
- **AC-8**: The fix screen groups rows by the same typed spelling and area. Choosing a unit applies it to every row in that group: rows not written yet, waiting roster entries, and existing accounts only when their own voting area is empty. The choice is saved as a remembered fix unless the admin unticks **Remember this spelling**, and a later import with that spelling in that ward matches as Sure.
- **AC-9**: **Confirm top match** works in bulk only for strong suggestions (score at least 0.6, at least 0.1 ahead of the second, and the same unit number, for example "VII" versus "VIII"). Weaker suggestions must be chosen one group at a time.
- **AC-10**: Pressing **Import** writes every importable row, including rows still in Check these, Needs a unit or No area given (written without a unit). The fix list stays on the import page. A person who sets their own unit drops off the list.
- **AC-11**: A row whose phone belongs to an account with no group (checked when the row is written, not only at check time) is added as a member. Membership of the RiseUp Movement group (which every full signup joins on its own) counts as no group: it is ended quietly when the import adds them, with no notice to the Movement leader. The new membership becomes an active membership (`joined_via = 'excel'`, `import_id` set) with an in app notice only (no email or SMS). Their voting area is set from the row only if it's empty; if they already have a different unit the row notes "Kept their own unit".
- **AC-12**: A row with no account becomes a waiting roster entry. Only one waiting entry per phone can exist across all groups. A phone already waiting in another group, or active in another group, goes to the **Already in another group** list, where **Move** (one) and **Move all** bring them into this group. The old membership is marked `removed` (with who did it), and each old group's leader gets one in app notice per Move call. People who coordinate a chapter or hold a title in their old group can't be moved, with the reason shown. A phone already waiting in this same group counts as "Already a member". When anyone joins a group by any route, a waiting entry for their phone elsewhere is marked skipped.
- **AC-13**: A row whose phone leads a group, or is blocked from this group, isn't added and is listed with the reason ("Leads another group", "Blocked from this group").
- **AC-14**: When someone completes phone signup, phone login or phone change with a phone that has a waiting entry, the entry becomes an active membership in that group (chapter kept, voting area set only if empty), the entry is marked claimed, and they get an in app notice "You've been added to <group>". A failed claim never stops the sign in. An account whose phone was never proven with a code does not claim.
- **AC-15**: Waiting entries count in a group's member counts, in the leader's members list (tag **Not joined yet**, plus a filter) and on the strength map. Staff reports can split "joined in the app" from "imported, not joined yet".
- **AC-16**: For a new group, the setup step asks for name, category, level and area (state, LGA and ward as the level needs), and optionally a leader picked by searching the file's rows. With no leader the group is created leaderless, and a super admin appoints one later from its members who joined in the app (`appoint_sg_group_leader`, rise-up migration 20261202120000). If the leader has no account, exactly one account is created for them (`source = 'adc_import'`, `must_change_password`), and they get in with Forgot password. The leader must have a phone that can receive a reset code. If the leader is an active member of another group, that membership ends on confirm. If they lead another group, confirm is refused with a plain message. The group is created `verified` with a join code, and the leader's row isn't added as a member.
- **AC-17**: A mapped chapter column puts the row in the group's live chapter with the same name (ignoring case and spaces). An unknown name goes in with no chapter and is counted under "Chapter not found". For a new group, **Create chapters from the file** (ticked by default) creates one chapter per distinct name at confirm.
- **AC-18**: For a state admin, a row whose resolved state isn't theirs is marked **Outside your state** and isn't written. A row with no area counts as the group's state.
- **AC-19**: With a 200,000 row file, all rows are checked and written within 15 minutes of pressing Import. Each database worker step ends in under 5 seconds. Only one import writes at a time; the others show "Waiting, 1 ahead of you". Member screens are no slower during an import.
- **AC-20**: **Undo this import** (reason required, confirm dialog stating how many people it removes) marks the import's waiting entries and its memberships as removed, and suspends a group the import created. Members who already claimed stay. Voting areas the import set are kept. The count in the dialog is live (active memberships and waiting entries with this import). Nothing is deleted, and the history is kept.
- **AC-21**: While an import is active, its page updates its counts at least every 3 seconds. Every screen works at 375px width with no sideways scroll, touch targets of at least 48px, the main action at the bottom on phones, and motion that respects reduced motion.
- **AC-22**: Every error shown is plain English saying what happened and what to do next. No raw server text, codes or names with underscores.
- **AC-23**: 90 days after an import finishes (done, undone, cancelled or failed), the staging rows' names, phones, emails and typed text, and the match groups' typed text, are wiped. An upload left in `uploading` for 7 days is cancelled. Counts, outcomes and chosen units stay.
- **AC-24**: Creating, confirming, fixing units (with a count), moving people and undoing an import each write an `admin_audit_logs` row carrying the group id.
- **AC-25**: An **Imports** page lists every import the staff member can see (state admins: their state), 20 per page, with file name, group, who, when, status, progress and units left to fix.
- **AC-26**: The admin can download a share list (name, phone, group join link) of the import's people who haven't joined yet, for WhatsApp or printing.

## Decision

**Chosen option**: Option 2: staging table, browser upload in chunks, SQL worker, roster entries.

The browser parses the CSV and sends 5,000 row chunks into a staging table. A pg_cron worker in Postgres checks, matches and writes rows in short batches, one import at a time. People without accounts become `support_group_roster_entries` that are claimed on a phone proven with a code. No login accounts are created except one for a new group's leader.

**Implementation skills**: `supabase` (user skills, `~/.claude/skills/supabase/`) · `vercel-react-best-practices` (`~/.claude/skills/vercel-react-best-practices/`) · `make-interfaces-feel-better` (`~/.claude/skills/make-interfaces-feel-better/`)

## Rationale

Reasoning and options: see [rationale.md](rationale.md).

## Feature design

**Where the code goes.** Migrations, SQL functions, cron jobs and edge function changes go in the **rise-up repo** (`/Users/mac/Desktop/personal/rise-up`), which owns the migration history. UI goes in this repo under `src/modules/directorate/imports/` (pages, components, hooks, services, utils, `workers/csv-import.worker.ts`, `types.ts`), with routes `src/routes/admin/imports.tsx` and `src/routes/admin/imports.$importId.tsx`, and an **Import from CSV** button on the Directorate groups list (`group-review/pages/GroupsPage.tsx`) and on a group's page (preselects that group).

**Data model sketch** (all new tables: RLS on, all access revoked from `anon` and `authenticated`, reads and writes only through SECURITY DEFINER RPCs, per decision A6 in `backend-schema.md`):

`support_group_imports` (one row per upload)
| Field | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `mode` | text, required | `new_group` or `existing_group` |
| `group_id` | uuid FK `support_groups`, nullable | Null until a new group is created at confirm |
| `new_group` | jsonb, nullable | Name, category, level, area from the setup step |
| `leader_row_no` | integer, nullable | Optional for `new_group` (null = no leader yet) |
| `created_by` | uuid FK `profiles`, required | |
| `state_scope` | text, nullable | The state admin's state; null for national staff |
| `file_name` | text | Up to 200 characters |
| `file_fingerprint` | text, required | SHA-256 (Web Crypto) of the file size plus its first and last 1 MB, for resume |
| `create_chapters` | boolean, default true | New group only (AC-17) |
| `last_chunk_at` | timestamptz, nullable | "Upload stopped" shows after 2 minutes with no chunk |
| `failed_phase` | text, nullable | The phase **Try again** returns to |
| `pause_reason` | text, nullable | Plain reason, for example "This group is no longer verified" |
| `mapping` | jsonb, required | Heading to field map |
| `status` | text, required | See state transitions |
| `rows_expected`, `rows_received`, `rows_checked`, `rows_written` | integer, default 0 | Progress |
| `n_sure`, `n_suggested`, `n_unmatched`, `n_no_area`, `n_invalid`, `n_duplicate`, `n_other_group`, `n_outside_state`, `n_leader_blocked`, `n_member_added`, `n_roster_added`, `n_already_member`, `n_chapter_missing`, `n_units_open` | integer, default 0 | Counters kept by the worker, so the status read never counts rows |
| `cursor_row_no` | integer, default 0 | Where the worker's current phase has reached |
| `error_count`, `last_error` | integer, text | `last_error` is internal, never shown raw |
| `created_at`, `confirmed_at`, `finished_at`, `undone_at` | timestamptz | |
| `undone_by`, `undo_reason` | uuid FK profiles, text | |

Indexes: (`status`, `confirmed_at`) for the queue; (`created_by`, `created_at desc`); (`group_id`).

`support_group_import_rows` (staging, one row per CSV line)
| Field | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `import_id` | uuid FK imports ON DELETE CASCADE | |
| `row_no` | integer | Unique with `import_id`; the record number Papa Parse counts plus 1 (header is 1), so it matches the spreadsheet row; rejected outside 2 to `rows_expected + 1` |
| `match_key` | text | Computed in `sg_import_add_rows` (same function the match groups use), so rows join their match group by key |
| `full_name`, `phone_raw`, `email`, `state_raw`, `lga_raw`, `ward_raw`, `pu_code_raw`, `pu_name_raw`, `chapter_raw` | text | As typed, trimmed, length capped. Wiped after 90 days |
| `phone_key` | text | `private.canonical_phone(phone_raw)`; null when `private.local_phone` says the phone isn't valid |
| `match_group_id` | uuid FK match groups, nullable | |
| `pu_code` | text FK `polling_units`, nullable | The final unit |
| `pu_source` | text, nullable | `code`, `exact`, `alias`, `admin` |
| `chapter_id` | uuid FK chapters, nullable | |
| `outcome` | text, default `pending` | `pending`, `invalid`, `duplicate_in_file`, `outside_state`, `leader_row`, `member_added`, `roster_added`, `already_member`, `other_group`, `leader`, `blocked`, `removed` |
| `error` | text, nullable | Plain English reason shown to the admin |
| `profile_id` | uuid FK profiles, nullable | When an account was found |
| `roster_entry_id` | uuid FK roster entries, nullable | |
| `note` | text, nullable | For example "Kept their own unit" |

Indexes: unique (`import_id`, `row_no`); (`import_id`, `outcome`, `row_no`); (`match_group_id`); (`import_id`, `phone_key`).

`support_group_import_match_groups` (one row per distinct typed spelling and area in an import; matching runs once per group, not per row)
| Field | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `import_id` | uuid FK imports ON DELETE CASCADE | |
| `match_key` | text | md5 of the cleaned state, LGA, ward, PU name and PU code; unique with `import_id` |
| `state_raw`, `lga_raw`, `ward_raw`, `pu_name_raw`, `pu_code_raw` | text | One sample of what was typed |
| `resolved_state`, `resolved_lga`, `resolved_ward` | text, nullable | Area found in `polling_units` |
| `row_count` | integer | |
| `level` | text | `sure`, `suggested`, `unmatched`, `no_area` |
| `suggestions` | jsonb | Up to 3 of `{code, name, ward, lga, score}` |
| `strong` | boolean | Meets the AC-9 bulk confirm rule |
| `pu_code` | text FK polling_units, nullable | Chosen unit |
| `resolved_by`, `resolved_at` | uuid, timestamptz | Set when an admin picks |

Index: (`import_id`, `level`, `row_count desc`) for the fix screen.

`support_group_roster_entries` (imported people with no account yet)
| Field | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `group_id` | uuid FK groups, required | |
| `chapter_id` | uuid FK chapters, nullable | |
| `full_name` | text, required | |
| `phone_key` | text, required | Same function as staging and the claim |
| `email` | text, nullable | |
| `pu_code` | text FK polling_units, nullable | |
| `voting_state`, `voting_lga`, `voting_ward` | text, nullable | From the unit when set, otherwise the resolved area, so people without a unit still count by area |
| `import_id` | uuid FK imports, required | |
| `status` | text, default `waiting` | `waiting`, `claimed`, `removed`, `skipped` |
| `claimed_profile_id`, `claimed_at` | uuid FK profiles, timestamptz | |
| `skip_reason` | text, nullable | For example "Joined another group first" |
| `removed_by`, `removed_at` | uuid, timestamptz | |
| `created_at` | timestamptz | |

Indexes: unique (`phone_key`) WHERE `status = 'waiting'`; (`group_id`, `status`); (`pu_code`) WHERE `status = 'waiting'` for the strength map; (`import_id`).

`polling_unit_aliases` (remembered fixes)
| Field | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `state_norm`, `lga_norm`, `ward_norm`, `alias_norm` | text, NOT NULL | Unique together. Saved only when the ward was resolved exactly |
| `pu_code` | text FK polling_units, required | |
| `created_by` | uuid FK profiles | |
| `use_count` | integer, default 0 | |
| `created_at` | timestamptz | |

Change to an existing table: `support_group_memberships.import_id uuid NULL` FK imports (nullable, so Rise Up is unaffected, decision A5), used by undo and reports.

Change to an existing table: `support_groups.waiting_count integer NOT NULL DEFAULT 0`, kept by the worker, claim, move and undo in the same statements that change roster entries. `member_count` stays as is (leaderboards read it). Readers that show group size show `member_count + waiting_count`.

`polling_units` gets a stored `name_norm` column (`private.pu_name_norm(name)`) with a GIN trigram index, plus an index on (`norm_geo(state)`, `norm_geo(lga)`, `norm_geo(ward)`). New small table `polling_unit_areas(state, lga, ward, state_norm, lga_norm, ward_norm)`, filled from the distinct areas in `polling_units` (about 9,000 rows, with trigram indexes on the norms), for area resolution.

**Matching pipeline** (per match group, in `private.sg_import_match_group`; thresholds are named constants in one function so they can be tuned):
1. Clean text with a new `private.pu_name_norm(text)`: upper case, strip punctuation, collapse spaces, expand common short forms (PRY or PRI to PRIMARY, SCH to SCHOOL, SEC to SECONDARY, COMM to COMMUNITY, HALL stays), and turn Roman numerals into digits so "VII" and "VIII" stay distinct.
2. Clean the PU code with `private.pu_code_norm` (digits only, rebuilt as `NN-NN-NN-NNN`, so `01/02/03/004` and `1-2-3-4` both match). Found: Sure when the typed state and LGA agree with it or are empty, otherwise suggested with the code's unit first. Not found: carry on with the name (with no name, the result is unmatched, not `no_area`).
3. Resolve the area against `polling_unit_areas`, distinct area triples first, before any names: state by `norm_geo` equality, else the best trigram match of at least 0.5; then LGA within the state, then ward within the LGA, the same way. Record whether each part was exact or fuzzy. **If any part was fuzzy, steps 4 and 5 give suggested, not Sure.**
4. Remembered fix on (state, LGA, ward, cleaned name): Sure, and `use_count` goes up.
5. Exact cleaned name within the resolved ward: Sure.
6. Trigram `similarity` on `name_norm` within the resolved ward (or the LGA when the ward isn't resolved): top 3 at a score of at least 0.35 gives suggested. `strong` per AC-9, where "same unit number" means the set of digit tokens in the cleaned names is equal. Nothing gives unmatched.
7. No PU code and no PU name: `no_area`.

**State transitions**:
- Import: `uploading` → `checking` (upload finished) → `review` (all rows checked and matched) → `queued` (admin pressed Import) → `importing` → `done`. `uploading` or `review` → `cancelled`. `done` → `undoing` → `undone`. `queued` can also be cancelled; once `importing`, only undo. Any worker phase → `failed` after 5 errors in a row (`failed_phase` saved); **Try again** returns it to that phase. Every terminal state stamps `finished_at`.
- `review` or later → `applying` while an admin's bulk unit choice is copied to rows in batches, then back to the status it came from.
- Roster entry: `waiting` → `claimed` (phone proven) · `waiting` → `skipped` (claim found they lead a group, are blocked, or joined another group first) · `waiting` → `removed` (undo, or moved to another group's entry).
- Staging row outcome: `pending` → one final outcome. `member_added` or `roster_added` → `removed` on undo.

**Worker** (`public.sg_import_run()`, a **procedure**, run by pg_cron **once a minute**). It loops for up to 40 seconds and does one bounded step per loop, then `COMMIT`s, so each step is its own short transaction. A session advisory lock (`pg_try_advisory_lock`) means two runs never overlap. Each step runs with `SET LOCAL statement_timeout = '4500ms'`, and takes `pg_advisory_xact_lock(hashtext(import_id))`, which `sg_import_resolve` and `sg_import_move` also take, so fixes never race a batch. Steps:
- Before each step on an import: check the group is still `verified`. If not, pause the import with `pause_reason` and skip it until a staff member resumes it.
- `checking`: validate and mark duplicates for 20,000 rows by `row_no` range (dedupe among valid rows only); insert the match groups in one statement (`INSERT ... SELECT DISTINCT match_key`); resolve distinct areas; match 2,000 match groups; copy results to rows by joining on `match_key`, in 20,000 row ranges. Then `review`.
- `applying`: copy chosen units from match groups to staging rows, roster entries and empty profile units, 5,000 at a time.
- `importing` (only the oldest queued import): 5,000 rows by `row_no`, written **set based**. One CTE (a chained SQL statement) finds accounts by `canonical_phone` at write time. It reproduces the `private.add_support_group_membership` rules (leader, blocked, active elsewhere, Movement counts as no group) and ends Movement memberships. Then one INSERT or reactivate of memberships carrying `import_id`, so the member count trigger fires once per step. Then voting areas (only empty ones, **after** the membership so the Movement trigger sees it), then one bulk in app notification insert. Others go in with one `INSERT ... SELECT ... ON CONFLICT DO NOTHING` into roster entries. A conflict with a waiting entry in the same group becomes `already_member`, a conflict elsewhere becomes `other_group`. `waiting_count` goes up by the inserted count. Keep the per row rules in one SQL helper that both this CTE and `private.add_support_group_membership` use, so they can't drift apart.
- `undoing`: 5,000 rows a step.
- Any error: `error_count` goes up and `last_error` is stored (internal only), and the next run tries again.
- Cron hygiene: the daily retention job also deletes `cron.job_run_details` rows older than 7 days.

**Claim**: `public.service_claim_support_group_roster(p_profile_id uuid)` (service role only) finds the waiting entry by `canonical_phone` and calls `private.add_support_group_membership`. Movement membership counts as no group, as in the worker. `added` makes it claimed, then sets the voting area if empty (after the membership), sends an in app notice ("You've been added to <group>. Your polling unit is <unit>.") and lowers `waiting_count`. `leader`, `blocked`, `other_group` or a group no longer `verified` makes it skipped with a reason. Separately, whenever a membership is added by any route, a trigger on `support_group_memberships` marks a waiting entry for that phone in another group `skipped` ("Joined another group first"). It never raises: `EXCEPTION WHEN OTHERS` logs and returns. It's called after success in `auth-phone-signup-complete`, `auth-phone-login-complete` and `auth-phone-change-complete` (rise-up `supabase/functions`), wrapped so a failure never fails the sign in.

**Reads that change** (each adds waiting roster entries; `/develop` should also search for other readers of `member_count`):
- `get_support_group_roster`: union waiting entries with `joined: false`, plus a `not_joined` filter.
- `get_admin_sg_groups`, `get_admin_support_groups`, `get_my_support_group` and any other reader of `support_groups.member_count`: also return `waiting_count`, and show the sum as group size.
- `private.sg_strength_members`, `get_admin_sg_strength`, `get_admin_sg_strength_points`: union waiting entries (`pu_code`, `voting_state`, `voting_lga`, `voting_ward`) with a `source` flag (`app` or `imported`).
- Group reports: split joined from imported.

**API surface** (RPCs are `supabase.rpc`, authenticated, staff gated inside):
| Endpoint | Method | Key inputs | Key outputs | Auth | Key errors |
|---|---|---|---|---|---|
| `sg_import_create` | RPC | `p_mode` text (req), `p_group_id` uuid (existing mode), `p_new_group` jsonb (new mode), `p_file_name`, `p_fingerprint` (req), `p_mapping` jsonb (req), `p_expected_rows` int (req) | `import_id` | staff; state scoped | not allowed for this group or state; group not verified; more than 250,000 rows; too many imports this hour |
| `sg_import_add_rows` | RPC | `p_import_id`, `p_rows` jsonb array of up to 5,000 `{row_no, full_name, phone, email, state, lga, ward, pu_code, pu_name, chapter}` | `received`, `rows_received` (goes up only by the count actually inserted, so a resent chunk adds 0; sets `last_chunk_at`) | creator only | not uploading; chunk too big; row number out of range; field too long (caps enforced on the server) |
| `sg_import_upload_state` | RPC | `p_import_id` | `fingerprint`, `rows_expected`, `rows_received`, `missing_ranges` | creator or staff in scope | not found |
| `sg_import_finish_upload` | RPC | `p_import_id`, `p_total_rows` | `status` | creator | rows missing (with ranges) |
| `sg_import_status` | RPC | `p_import_id` | status, all counters, `queue_position`, group name | staff in scope | not found |
| `sg_import_list` | RPC | `p_status` (opt), `p_page` | 20 imports, `total` | staff in scope | none |
| `sg_import_match_groups` | RPC | `p_import_id`, `p_level` (`suggested`, `unmatched`), `p_after`, `p_limit` (up to 50) | groups with typed text, resolved area, live open row count, suggestions, `strong` | staff in scope | none |
| `sg_import_resolve` | RPC | `p_match_group_ids` uuid[] (req), `p_pu_code` text (null means confirm each group's top match, only allowed when all are `strong`), `p_remember` bool (default true) | `groups_updated`. It only records the choice on the match groups (and the alias); the worker's `applying` phase copies it to rows, so a big fix never hits the 8 second limit | staff in scope | not strong; unit not in the resolved LGA (warning, not a block) |
| `sg_import_rows` | RPC | `p_import_id`, `p_kind` (`problems`, `other_group`, `outside_state`, `not_joined`), `p_after_row_no`, `p_limit` (up to 5,000) | rows for lists and CSV downloads (share list adds `join_code`; the browser builds the link and escapes cells starting with `=`, `+`, `-` or `@` with a leading `'` against formula injection) | staff in scope | none |
| `sg_import_move` | RPC | `p_import_id`, `p_row_ids` uuid[] (null means all) | `moved` | staff in scope | person now leads a group |
| `sg_import_cancel` | RPC | `p_import_id` | `status` | creator or super admin | already importing |
| `sg_import_retry` | RPC | `p_import_id` | `status` | staff in scope | not failed |
| `sg_import_undo` | RPC | `p_import_id`, `p_reason` (req) | `status` | super admin or creator | not done; reason missing |
| `support-group-import-confirm` (edge function) | POST | `{ importId }` | `{ status, queuePosition, groupId }` | staff JWT, checked again in SQL | not in review; leader leads another group; account creation failed |
| `service_claim_support_group_roster` | RPC | `p_profile_id` | `result` | service role | never raises |

`support-group-import-confirm` exists only because a new group's leader may need an auth account (admin API). For `existing_group` it just calls the confirm SQL. For `new_group` it finds or creates the leader's profile (reusing `support-group-add-members`' account code), then calls `service_sg_import_confirm(p_actor, p_import_id, p_leader_profile_id)`, which creates the `verified` group with a join code and its `support_group_leaders` row, marks the leader's row `leader_row`, and sets `queued`.

**Client flow** (one stepper, one primary button per step):
1. **Where**: new group (setup fields) or existing group (search, scoped).
2. **File**: pick a CSV. The Web Worker (Papa Parse, streaming) reads the headings, the first 10 rows and a row count in one pass, and computes the fingerprint (SHA-256 of size plus first and last 1 MB), without keeping all rows in memory. Headings are matched case insensitively against a synonym list kept in `imports/utils/columns.ts` (for example "Name", "Full name", "Member name"; "Phone", "Phone number", "GSM", "Mobile"; "PU", "PU code", "Polling unit code", "Delim"; "Polling unit", "PU name"; "Ward", "RA"; "LGA", "Local government"; "State"; "Chapter"; "Email").
3. **Columns**: auto mapping plus preview (reuse the pattern of `members/components/ColumnMappingCard.tsx`). New group: **Pick the leader** searches the file's rows in the worker.
4. **Check**: `sg_import_create`, then a second streaming pass posts 5,000 row chunks (at most 3 in flight, retry with backoff), then `sg_import_finish_upload`. The progress bar moves from the first chunk.
5. **Review** (import page): counters as chips (Sure, Check these, Needs a unit, No area, Can't import, Already in another group, Outside your state). Press **Import** (calls the confirm function).
6. **Import page after**: progress or queue position, the fix units tab, lists, downloads, Undo.

Fix units: desktop is a table of match groups with row counts, checkboxes and **Confirm top match** for strong ones. Phone is one card per spelling (typed text, row count, ward and LGA, the top 3 as large buttons, **Search another unit** opening `VotingAreaPicker` scoped to the resolved LGA), with Next at the bottom. Status polling uses TanStack Query `refetchInterval` of 2 seconds while the status is active, stopping when it's done or failed.

**Value sourcing**:
| Action | Value produced / displayed | Source |
|---|---|---|
| Create import | `state_scope` | Caller's staff state from the `require_staff_for_state` helpers; never from the client |
| Create import | `rows_expected`, `file_fingerprint`, `mapping` | Input params, computed in the Web Worker |
| Add rows | `row_no` | Input param (the file's line number, counting the header as line 1) |
| Add rows | `phone_key` | Derived: `private.canonical_phone(phone)`, valid only when `private.local_phone(phone)` is not null |
| Resume | `missing_ranges` | Derived: gaps in `row_no` 2 to `rows_expected + 1` for that import |
| Check | `duplicate_in_file` "Same phone as row N" | Derived: `min(row_no)` over `phone_key` within the import |
| Check | resolved state, LGA, ward | Derived: `polling_units` by `norm_geo` and trigram (matching pipeline steps 1 to 3) |
| Check | `level`, `suggestions`, `strong` | Derived: matching pipeline steps 2 to 7, thresholds in one function |
| Check | `outside_state` | Derived: resolved state (or group state when there's no area) compared with `state_scope` |
| Check | `chapter_id` | Derived: `chapter_raw` compared with the group's live chapters by `norm_geo(name)` |
| Write | `profile_id` | `profiles` by `canonical_phone(phone)` index, looked up at write time |
| Write | member's voting area | `polling_units` row for `pu_code`, applied only when `profiles.polling_unit_code` is null (same fields `set_my_voting_area` writes) |
| Write | "Kept their own unit" note | Derived: profile's unit not null and different from the row's `pu_code` |
| Status | `queue_position` | Derived: count of `queued` or `importing` imports with an earlier `confirmed_at` |
| Status | `n_units_open` | Counter refreshed by the worker and by `sg_import_resolve`; the fix list shows live per group counts (rows whose target still has no unit) |
| New group | name, category, level, area | `new_group` jsonb from the setup step |
| New group | leader | `leader_row_no` input, then a profile found or created by the confirm function |
| New group | `join_code` | Existing join code generator used by `register_support_group` |
| Claim | the group and chapter | The waiting roster entry |
| Claim | "phone proven" | The calling edge function, which runs only after a successful OTP |
| Share list | join link | Group `join_code` from `sg_import_rows`, built in the browser with the app's existing join link builder (the one fixed in commit 17e210c to never use localhost) |
| Resume | "Upload stopped at N" | `rows_received`; "stopped" when `last_chunk_at` is more than 2 minutes old and status is `uploading` |
| Strength map | imported count per unit | Waiting roster entries' `pu_code` |
| Undo | people removed count in the dialog | Live count: active memberships with this `import_id` plus waiting roster entries with this `import_id` |
| Audit / Imports list | group and state for scoping | The group's state, or `new_group` state before the group exists; create is audited with the import id and a null group id |
| Errors shown | plain English text | One error key to message map in the app's existing error utils (`d19eaa1`); unknown errors get the friendly fallback |

**Key invariants**:
- At most one waiting roster entry per `phone_key` (unique partial index), and never a waiting entry for a phone that has an active membership at write time.
- A roster entry and a membership use the same phone function: `canonical_phone` in staging, the roster index and the claim.
- Only one import is in `importing` at a time (the worker picks only the oldest; the advisory lock stops overlap).
- A worker tick does one bounded unit of work and commits; nothing holds locks across ticks.
- `(import_id, row_no)` is unique, so a chunk sent again is a no op.
- A similar name never sets `pu_code`; only a code, an exact name, a remembered fix or an admin choice does.
- A member's own voting area is never overwritten by an import or a fix.
- No rows are hard deleted except staging text wiped by retention; undo and moves change status.
- Bulk adds send in app notices only, never email or SMS.
- `waiting_count` always equals the number of waiting roster entries for the group (changed only in the same statements that change entries; a nightly check logs any drift).
- If the state, LGA or ward was resolved by a close spelling, no row in that match group is Sure.
- A membership is always written before the voting area, so the RiseUp Movement trigger sees the new membership.

**Security model**:
- Who: `private.require_active_staff()` for every import RPC. State admins are scoped with `private.require_staff_for_state()` to `state_scope`, to groups whose state is theirs, and to rows resolved to their state. National groups are national staff and super admins only. Undo is for super admins and the import's creator.
- Tables have no direct grants; access is only through SECURITY DEFINER RPCs with `SET search_path`, following Rise Up's convention.
- Personal data (names, phones, emails) sits in staging for at most 90 days after finishing. Downloads go through paged RPCs, never public storage. Phones are never put in URLs.
- The claim runs only from OTP proven paths, so typing someone else's phone at signup never takes their place.
- Rate limit with `private.rate_limit_ok('sg-import', 20, interval '1 hour')` per staff member on `sg_import_create`.
- Audit with `private.sg_audit` (or `admin_audit_logs` directly) for create, confirm, resolve (with count), move, cancel, undo.
- No regulated payment or health data. This is personal data (political affiliation), so keep it to staff and minimise retention as above.

**Configuration required**:
- No new secrets. Uses the existing `ADC_SITE_URL` for share links.
- New pg_cron jobs: `adc-sg-import-run` (every minute, calls the procedure, 40 second budget) and `adc-sg-import-retention` (daily, 03:40 Lagos: retention wipe, expire stale uploads, trim `cron.job_run_details`).
- New frontend dependency: `papaparse` (plus `@types/papaparse`), loaded only inside the import Web Worker.

**Critical test scenarios**:
- Happy path: a 200,000 row synthetic CSV (mixed codes, typos, existing phones) goes into an existing group, is checked and written within 15 minutes, and the counters add up to the total rows. Verifies **AC-4**, **AC-7**, **AC-10**, **AC-19**.
- Resume: kill the tab at 60%, choose the same file, and only the missing ranges are sent with no duplicates; a different file is refused. Verifies **AC-5**.
- Matching: "EZIAMA HIH SCH VII" in Eziama ward is suggested with VII as top and is not strong when VIII is close; fixing one group updates all its rows and a second import matches it as Sure. Verifies **AC-7**, **AC-8**, **AC-9**.
- Race: a phone signs up between check and write, and becomes a membership, not a roster entry. Verifies **AC-11**, **AC-12**.
- Movement: an existing account in the RiseUp Movement group is added as a member, its Movement membership ends, no Movement leader notice goes out, and setting its unit afterwards doesn't put it back in Movement. Verifies **AC-11**.
- False Sure: "Isiala Ngwa Nort" plus an exact unit name gives Check these, not Sure. Verifies **AC-7**.
- Lock: during a 5,000 row write step, a member joining another group by link isn't blocked for more than a moment. Verifies **AC-19**.
- Claim: OTP signup with a waiting phone joins the group with its unit, and a forced claim error still lets the sign up succeed. Verifies **AC-14**.
- Auth and permission: a Lagos state admin can't import into a Kano group (gets "You can't import into this group."), and Kano rows in their file are Outside your state; a volunteer calling `sg_import_create` is refused. Verifies **AC-1**, **AC-18**.
- Undo: undo after 10 people claimed removes the rest, keeps those 10, suspends the created group and writes an audit row. Verifies **AC-20**, **AC-24**.
- Phone layout: every step at 375px with no sideways scroll and all main buttons at least 48px. Verifies **AC-21**.

## Build plan

Build approach: none is recorded in this repo (no `AGENTS.md`, no scope), so this assumes **Tracer Bullet**: a thin path through every layer first, then thicker.

1. [x] Migration (rise-up): the six new tables (including `polling_unit_areas`, filled from `polling_units`), `support_groups.waiting_count`, `polling_units.name_norm` with its trigram index, `private.pu_code_norm`, the shared membership rules helper, `support_group_memberships.import_id`, indexes, `private.pu_name_norm`, the new `polling_units` index; check the pg_cron version and set the tick schedule to match. Satisfies **AC-4**, **AC-12**, **AC-23**.
2. [x] Thin thread: `sg_import_create` (existing group only), `sg_import_add_rows`, `sg_import_finish_upload`, `sg_import_status`; worker `checking` with validation, duplicates and PU code matching only; `importing` for roster entries and existing accounts; cron job. UI: stepper with Where (existing), File (Web Worker, Papa Parse), Columns, Check, and the import page with progress and Import. Satisfies **AC-1**, **AC-2**, **AC-3**, **AC-4**, **AC-6**, **AC-10**, **AC-11**, **AC-12**, **AC-19**, **AC-21**, **AC-22**.
3. [x] Matching: area resolution, remembered fixes, exact and trigram matching per match group, `strong` rule, `sg_import_match_groups`, `sg_import_resolve` (applies to rows, roster entries and empty profile units, saves the alias). UI: fix units tab, desktop table with bulk confirm, phone cards, scoped unit search. Satisfies **AC-7**, **AC-8**, **AC-9**, **AC-10**.
4. [x] Claim and counting: `service_claim_support_group_roster` plus calls from the three phone auth edge functions; roster, group list and strength readers include waiting entries; members list tag and filter. Satisfies **AC-14**, **AC-15**.
5. [ ] New group mode: setup fields, leader picker in the worker, `support-group-import-confirm` edge function, `service_sg_import_confirm`, deploy. Satisfies **AC-16**. (Built: SQL path passes the DB tests and the function is deployed; not yet run end to end in the browser against the live function.)
6. [x] Lists and downloads: Already in another group with Move and Move all (old leader notified), leader and blocked reasons, chapters by name, problem rows CSV, share list CSV, resume via `sg_import_upload_state`. Satisfies **AC-5**, **AC-6**, **AC-12**, **AC-13**, **AC-17**, **AC-26**.
7. [x] Scope, safety and history: state admin scoping and Outside your state, queue position, `failed` with Try again, cancel, undo by worker, audit rows, the Imports page (paged), the retention cron. Satisfies **AC-1**, **AC-18**, **AC-19**, **AC-20**, **AC-23**, **AC-24**, **AC-25**.
8. [x] Tests: DB tests in `rise-up/tests/db` for every RPC gate, matching cases, the claim and undo; a load run with a 200,000 row synthetic file on the scratch database timing each tick; a browser check at 375px and desktop. Satisfies **AC-19**, **AC-21**, and the scenarios above.

## Consequences

**Positive**:
- 200,000 people land in minutes without creating 200,000 logins, so the auth server and SMS budget are untouched.
- Short worker batches and one writer at a time keep member screens fast during big imports.
- Remembered fixes make every later import smarter, and fixing one spelling fixes hundreds of rows.
- The same pipeline can later replace the leader's 200 row import.

**Negative / tradeoffs**:
- A new kind of "member" (roster entry) that every count reader must remember; any reader missed undercounts groups.
- Imported people can't get app or email messages until they join; reaching them needs the share list or, later, leader SMS.
- People who only ever use email login with an unproven phone never claim on their own; they claim the first time they sign in by phone.
- Matching thresholds are a guess until tuned on a real file; early imports may show more Check these than needed.
- Staging and match tables add storage (about 100 MB for a 200,000 row import until the retention wipe).
- Browser upload depends on the admin's tab staying open during sending (about 3 minutes); resume softens this but doesn't remove it.

**Neutral**:
- Migrations and edge functions land in the rise-up repo; this repo adds the UI and one Web Worker.
- Uses a procedure with COMMIT inside a minute cron, a new pattern for this project (existing jobs are single function calls).
- The membership rules now live in one shared SQL helper used by both the per row and the set based paths.

## Follow-up

- [ ] No `AGENTS.md` exists in this repo; consider running `/audit` so later skills read the stack and conventions from one place.
- [ ] No `docs/scope/` exists; this spec is the source of truth for its tasks until a scope is set up.
- [ ] Leader SMS to "not joined yet" people (extend `adc-send-message` audiences, charged to the leader's points): agreed as a later step.
- [ ] Consider moving the leader's member import (`members/services/import.service.ts`) onto this pipeline, so leaders stop creating an account per row.
- [ ] Tune the matching thresholds after the first real file; record what changed here.
- [ ] Check before step 1: that pg_cron can run a procedure with COMMIT here, and that `private.canonical_phone` and `private.local_phone` agree on what's valid.
- [ ] Log any raw error seen while testing in the error log in `docs/specs/ux-revamp-plan.md` (Phase 8).
