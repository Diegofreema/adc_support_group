# 0001. Bulk support group import from CSV: rationale

## Context

The Directorate receives member lists for whole support groups from outside the app, often spreadsheets of tens of thousands of people and up to 200,000 for one group. Most people on these lists have no account on Rise Up Naija or ADC. Staff need to bring a whole list in quickly, without slowing the app for members using it at the same time.

Today the only import is the leader's: the browser sends 200 rows per call to `support-group-add-members`, which creates one auth account (login) per new person through the admin API. A membership row (`support_group_memberships.profile_id`) must point at a profile, and a profile is tied to an auth user. At 200,000 rows that means hundreds of thousands of admin API calls over many hours, load on the shared auth server that Rise Up also depends on, and welcome messages the SMS budget can't cover.

Polling units are the second force. `polling_units` holds the INEC list (`code`, `name`, `state`, `lga`, `ward`), but files carry codes only sometimes and names typed by people, with misspellings ("ABIA PLOY" for "ABIA POLY"), short forms and near identical siblings ("ABIA POLY VII" and "ABIA POLY VIII"). A wrong unit silently skews the strength map, while a wrong automatic guess is worse than no guess. At this scale, fixing rows one at a time isn't workable.

Constraints: one shared Supabase project (writes only through SECURITY DEFINER RPCs, decision A6), one active group per person (A7), staff roles from Rise Up (A3), state admins scoped to their state, edge functions with tight time and memory limits, and admins who may work from a phone.

## Options considered

### Option 1: Reuse the leader import at scale

The browser loops 200 row calls into `support-group-add-members`, creating an account for everyone.

**Pros**: no new backend; every imported person has a login from day one.
**Cons**: hours per large file; the browser must stay open throughout; heavy load on the shared auth server; welcome SMS cost; no polling unit matching.

### Option 2: Staging table, browser chunks, SQL worker, roster entries (chosen)

The browser parses and sends 5,000 row chunks into a staging table; a pg_cron SQL worker checks, matches (once per distinct spelling) and writes in short batches; people without accounts become roster entries claimed later on a proven phone.

**Pros**: minutes, not hours; no auth load; short transactions keep the app fast; matching and fixes work per spelling; it reuses the shape of the existing candidate agent CSV import.
**Cons**: a new "not joined yet" concept that every count reader must include; imported people aren't reachable in app until they join; first use of a second based cron job.

### Option 3: Server side parsing

The file goes to Storage and an edge function parses it into the staging table; otherwise the same as Option 2.

**Pros**: the admin can close the tab right after uploading the file.
**Cons**: a 30 to 60 MB parse in an edge function risks hitting its memory and time limits halfway; harder to resume; adds a storage bucket and cleanup.

### Option 4: Accounts for everyone in the background

Same staging as Option 2, but a queue and edge function worker create a real account for every row over time.

**Pros**: everyone has a login eventually; no roster concept.
**Cons**: many hours per large file; sustained auth server load; most accounts are never used; an extra queue and worker to operate.

## Rationale

Account creation is the bottleneck, so the design avoids it: only a new group's leader gets an account, and everyone else is a roster entry that claims itself the moment the person proves the phone with a code. That turns a job of many hours into minutes and leaves the shared auth server alone (Option 1 and Option 4 fail on exactly this).

Speed without slowing the server comes from doing the heavy work in Postgres as set based statements in small committed batches, one writer at a time, rather than one giant transaction or thousands of edge function calls. The browser does the parsing because a Web Worker handles a large CSV comfortably, while an edge function (Option 3) is the component most likely to hit a limit halfway through. Matching once per distinct spelling (about 20,000 groups instead of 200,000 rows), with remembered fixes, is what makes both the speed and the "fix once" screen possible.

The engineer chose three match levels over automatic best guesses because sibling units differ by one numeral; the strong suggestion rule lets bulk confirm handle the easy majority without letting VII become VIII. Claiming only on OTP proven paths, instead of a trigger on any profile insert, closes the gap where typing someone else's phone at signup would take their place.
