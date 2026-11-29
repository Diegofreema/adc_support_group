# Verify: bulk support group import from CSV · spec 0001 · updated 2026-11-29
_Steps derived from spec 0001 acceptance criteria and its Value sourcing table. `/check verify` runs these; `/test` locks the durable ones._

Local setup used on 2026-11-29: Docker stack `adc-local` (API 54321, DB 54322) with the rise-up migrations up to `20261129150000` applied, app run with `pnpm exec vite --mode docker --port 5174` (launch config `dev-docker`), a local super admin whose login is in `.env.docker.local`, sample files `.claude/sample-import-3000.csv` and `.claude/sample-import-200k.csv`. Local has no edge runtime, so Import was confirmed with `sg_import_confirm` as the tester; on production the button calls `support-group-import-confirm`.

## UI / manual
- [x] Groups page shows **Import from CSV**; a verified group's page shows **Import members from CSV** and opens the wizard with that group picked → AC-1
- [x] Next with nothing chosen shows "Choose one" and the error clears on choosing → AC-22
- [ ] Sign in as a state admin (Lagos): a Kano group is refused with "You can't import into this group."; national level isn't offered for a new group → AC-1
- [x] Pick a 12.4 MB, 200,000 row CSV: "File read: 200,000 people and 7 columns" in under a second; the page keeps responding → AC-2
- [ ] Pick a .xlsx file, a 260,000 row CSV and an empty CSV: each gets its plain reason and nothing is sent → AC-2
- [x] Headings "Name", "GSM", "PU", "Polling Unit", "Ward", "LGA", "State" map on their own; optional fields list "Not in this file" once; preview shows the first 10 → AC-3
- [x] Send: each 5,000 row call ~1.1 s with 3 in flight; 200,000 sent in ~16 s; the bar moves from the first chunk → AC-4, AC-21
- [x] Leave mid upload (stopped at 50,000): the import page says "Upload stopped at 50,000 of 200,000"; a different file gets "This isn't the same file…"; the same file sends only the missing rows and the import has exactly 200,000 distinct rows → AC-4, AC-5
- [x] Review shows Sure / Check these / Needs a unit / No area, the Import button with the count, and Cancel (asks first) → AC-7, AC-10
- [x] Fix units (desktop): a spelling with vowels removed ("Fgg Sps X") suggests the right unit; picking it removes the spelling and the rows count drops; **Select all strong matches** then **Confirm top match** fixed 50 spellings / 1,261 rows in one press → AC-8, AC-9
- [x] Fix units (375px): one spelling per card, big buttons, **Search another unit** opens the INEC picker already on the file's state, LGA and ward; no sideways scroll; no button under 44px → AC-8, AC-21
- [ ] A second import with a fixed spelling in the same ward matches it as Sure (covered by the DB test; check once in the UI) → AC-8
- [x] Done: banner says what happened; "Not joined yet" lists people with their unit; **Download the share list** gives name, phone, unit, join link → AC-26
- [x] "In another group": **Move** on one person moves them, marks their old entry removed ("Moved to another group"), adjusts both groups' waiting counts, and the old leader gets one notice → AC-12
- [x] Undo: an empty reason keeps the dialog open with "Say why, in a few words"; with a reason, 199,790 people are removed in one worker run (~16 s); entries are marked removed, not deleted → AC-20
- [ ] Undo on a **new group** import suspends that group (DB test covers it; check once in the UI) → AC-20
- [ ] **New group** through the UI on production: setup, pick the leader by searching the file, Import creates the verified group, its chapters and the leader (via the live `support-group-import-confirm`) → AC-16, AC-17
- [ ] Leader's members list shows "Not joined yet" people with the tag and filter, and they can't be opened → AC-15
- [x] Directorate overview shows people in groups as joined plus "imported, not joined yet"; the strength map counts waiting people (205,537 supporters with 200k waiting, 244 ms) → AC-15
- [ ] Production: sign in with phone on an account whose number was imported; it lands in the group with its unit and a notice; edge logs show no "roster claim failed" → AC-14
- [ ] A Lagos state admin's file with Kano rows lists them under "Outside your state" → AC-18

## Commands
- [x] `npx vitest run tests/db/sg-csv-import.test.ts` (rise-up) → 12 passed (sorting, close ward never Sure, Movement ended quietly, own unit kept, waiting elsewhere and Move, remembered fix, claim, leader list, new group and undo, staff gate, state gate, resend is a no op) → AC-1, AC-5, AC-6, AC-7, AC-8, AC-11, AC-12, AC-14, AC-15, AC-16, AC-17, AC-20
- [x] `npx vitest run tests/db/adc-support-groups.test.ts` (rise-up) → 45 passed, nothing broken in existing ADC flows
- [x] Load run, 200,000 rows on live inside one rolled back transaction: staging 40 chunks, slowest 0.94 s; checking 79 s, slowest step 3.0 s; writing 70 s, slowest step 4.4 s → AC-19
- [x] Local cron: 200,000 rows written in one 41 s run plus a short tail; undo of 200,000 in 16 s → AC-19, AC-20
- [x] `select private.sg_import_retention()` with an import finished 91 days ago: names, phones and typed text wiped, outcomes kept, cron log trim runs → AC-23
- [x] `pnpm exec tsc -b`, `pnpm exec vite build`, `pnpm exec oxlint` (ADC) → clean; Papa Parse only in the worker chunk

## Value sourcing checks
- [x] `phone_key`: "+234 803 123 4567" and "08031234567" give the same key; "12345" gives none → invalid
- [x] Account lookup uses `profiles.phone = '0' || phone_key` (unique index), not a scan
- [x] `missing_ranges` after a cut upload is exactly the unsent rows
- [x] "Same phone as row N" counts only valid rows
- [x] Area found only by close spelling ("Eziamma") never gives Sure
- [x] Own voting area kept ("Kept their own unit")
- [x] `queue_position` and the "one writer at a time" guard skip paused imports (fix `20261129140000`)
- [ ] Join link in the share list uses the production site URL, never localhost (built by the app's `joinLink`)
- [x] Undo count is live (members with this import + waiting entries)

## Acceptance criteria coverage
- AC-1 DB gate tests; state admin UI check open · AC-2 large file read; bad file types open · AC-3, AC-4, AC-5 done · AC-6 done · AC-7, AC-8, AC-9 done · AC-10 done · AC-11 DB test · AC-12 done · AC-13 DB rules, UI list open · AC-14 DB test; production phone login open · AC-15 strength and overview done; leader list in UI open · AC-16, AC-17 DB test; UI and live function open · AC-18 open · AC-19 done · AC-20 done (existing group); new group undo in UI open · AC-21 done · AC-22 done · AC-23 done · AC-24 audit rows written by every action (DB) · AC-25 Imports page done · AC-26 done
