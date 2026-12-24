# PA App — how to work here

Personal assistant (tasks, reminders, notes, calendar) in **one file: `PA App.html`**. Vanilla JS, no build step, no framework.
The name people see is **Butler**; the file, the data file's `app: 'PA App'` marker, the OneDrive folder keep "PA App". The look follows **`DESIGN.md`** (tokens on `:root` only, icons through `ic(name)`, no emoji as icons); `PRODUCT.md` says what the app is for.
The user's guide is its own file, `PA App Guide.html`, opened from the app (sidebar and Settings). `index.html` is the folder's page: Microsoft returns there after a sign-in and it hands the answer back to PA App (phones need that); opened on its own it goes to PA App. When a feature changes what the user sees, update the guide in the same commit; it's public, so nothing personal.
Background, data model and past decisions: **read `PA_APP_CONTEXT.md` before changing data, saving or the read-only mode.**
Personal working rules live in `CLAUDE.local.md`, which is git-ignored. **This repo is public**: nothing personal goes in tracked files or commit messages.

## Building
- **The Android app** (agreed 25 Nov) lives in `android-app/`: a Capacitor shell that opens the live site, built and signed only by GitHub (`.github/workflows/android.yml`, on changes to `android-app/`) and published as `Butler.apk` on the `android` release. Its Android project is made fresh in each build, never kept here; never `npm install` in `android-app/`. Butler's own code knows it's inside with `Native.on` (and which version of the app with `Native.shell`, from `ButlerAndroid/<n>` in the browser name: bump it in `capacitor.config.json` when the app gains something Butler must ask for); what the app does differently goes through `Native`. The background check (`android-app/www/runners/check.js`) has no Butler code: it only reads the data file's `ring` list, which `Reminders.ringList` writes; reminder rules stay in `Reminders`. **The home-screen widgets show what Butler's own code worked out**: the My Day widget's rows come from `todayPlan` (the same code as the My Day page), One list's from the bucket's tasks as Butler lists them and the Calendar widget's days and rows from `Native.calendarData`, sent by `Native.widgets`; a tick on a widget is ticked by Butler's own page (`Hidden.tick`), never in Java; the Android side only draws rows. Their refresh (↻, and about every 15 minutes) opens Butler's own page with no screen (`Hidden`, `HiddenRefresh.java`), so it's the same code again. The morning and evening summary works the same way: Butler's `Digest` words it from `todayPlan` and works out its next times as instants; `Digest.java` only sets alarms for those and shows the words. A change to My Day must therefore reach the widget too (agreed 25 Nov: they must never drift apart); never sort, filter or date tasks again in Java or in the background check.
- Keep the app one self-contained file. Beside it sit only the files that make it installable and open offline (`manifest.webmanifest`, `sw.js`, `icon.svg`, `icon-maskable.svg`; agreed 19 Nov); a new file in `sw.js`'s list must exist. **Ask first** before renaming it, splitting it further, adding a build step or a runtime dependency, or changing the shape of stored data (`pa_*` keys or the data file).
- **Dates:** use `toISO(date)` (local `YYYY-MM-DD`). Never slice `.toISOString()` into a date, because it's UTC and shifts the day in any timezone ahead of or behind UTC. `toISOString()` is only for exact instants such as `savedAt`.
- **Two kinds of storage.** Shared data (`pa_tasks`, `pa_notes`, `pa_events`, `pa_buckets`, `pa_labels`, `pa_notices`, `pa_trash`, `pa_people`, `pa_assets`, `pa_rates`, `pa_zakat`, `pa_zakatPay`, `pa_docs`, `pa_hijriFix`, `pa_upkeep`, `pa_musings`, `pa_folders`, `pa_utilities`, `pa_bills`, `pa_rentals`, `pa_made`) goes in the data file.
- **Deleting tasks and notes goes through `PendingDelete`** (Undo, then the record moves to the `Trash` for 30 days). Don't filter `DB.tasks` or `DB.notes` directly to delete. Assets, documents, rates, zakat records and payments go through `Trash.discard` (into the Trash at once, with Undo; no question). Per-device settings (`dev_*`: theme, view, device name, save bookkeeping) never do.
- **Every edit goes through `changed(key)`.** That saves in the browser and queues the data-file save. Don't write `localStorage` directly for data. It also stamps each changed record's `updated` and marks deletions (`Stamps`), which the merge between devices (`mergeData`) relies on: an edit that skips `changed()` could lose to an older copy.
- **Every feature works on both the laptop and the phone.** A new feature is built for both in the same change (and tested on both); if a part truly can't work on one, say so and ask before leaving it out.
- **Phones** (`state.phone`: any phone or tablet, browsers without the File System Access API, or `?readonly`) reach the data file and attachments through one OneDrive sign-in (`OD`, built on `MS`) and edit only while signed in, online and with the file read; otherwise they're read-only (`state.readOnly`) and must never change data. `?readonly` is always read-only. New edit actions go in `EDIT_ACTIONS` and get the `edit-only` class; where the two devices do something differently (files, the data file), branch on `state.phone`.
- **Reminders ring through Butler itself** (the laptop while open, the Android app even when closed). Microsoft To Do is gone (4 Dec 2026): don't bring it back without asking.
- **New records** get IDs from `uid()`, never `Date.now()` alone.
- **Every stored field is listed in `SCHEMA`** (heading, type, shown or not), which the Data page draws from. A new field or store goes there in the same change; every test fails on a field it doesn't know.
- **Questions use the app's own box:** `await ask(question, {yes, danger})` or `askText(question, value)`, never the browser's `confirm()` / `prompt()` / `alert()` (a test checks). In tests, answer it with `answer(win, yes, text)`.
- **Due date, rename and repeat changes go through `TaskEdit`** (`setDue`, `rename`, `setRepeat`), wherever they come from. It does the follow-up steps and returns a note for the caller to show. Words for things are in `GLOSSARY.md`.
- **Ticking, unticking, done dates and duplicates go through `Series`** (`tick`, `untick`, `setDone`, `duplicate`). It owns the next copy and its `spawnSig` snapshot, and reports what it found; the caller asks or shows the message.
- **Whose a task, note or event is goes through `People`** (`of`, `mine`, `shows`, `forNew`, `toggle`). A record with no `people` is yours (`'me'`); never assume every record has the field. Lists the screens show must leave out what `People.shows` hides (tasks: `hiddenTask`). Only tasks you're on remind.
- **Asset rules live in `Assets`** (owners by date, amounts and rates on or before a day, values, totals). A missing rate makes a value `null`, never 0; show it as "can't be valued". Changing owners from a date goes through `Assets.transfer`, so history stays.
- **Zakat rules live in `Zakat`** (building a record, sums, payments, carrying over, the yearly tasks) and Islamic dates in `Hijri` (`parts`, `toISO`, `textOf` apply the local month corrections; `uq` is the raw calculation). A done record is frozen: never recompute it. Zakat tasks get ids from person and year and are made only by `Zakat.ensureTasks`. Becoming sahib-e-nisab (`findStart`, `suggest`, `ended`), the open zakat days and out-of-date checks are in `Zakat` too; what counts is `Assets.zakatable`.
- **Vault rules live in `Vault`** (renew dates, states, the renew tasks, made only by `Vault.ensureTasks`; folders: `topOf`, `paths`, `contents`, `addFolder`, `renameFolder`, `addFiles` for plain files). Files on any record go through `AT` with its key (`tasks`, `docs`, `assets`, `upkeep`, `musings`); where a file belongs (`<person>/<area>/…`) is decided only by `Files`, and a moved or renamed file is repointed only through `Files.repoint`.
- **Utility rules live in `Utilities`** (connections, their folder in the Vault, bill tasks made by `makeTask`, `sync` keeping their Files go to in step, bills and their sums).
- **Rental rules live in `Rentals`** (terms, the ledger month by month, what's owed, payments and write-offs, renewing, the Collect rent task made by `makeCollect` and the Renew tasks made only by `Rentals.ensureTasks`).
- **Upkeep rules live in `Upkeep`** (the log, readings, costs, the plan and its tasks, made only by `Upkeep.ensureTasks`). A job's log entries are matched by item name, any case.
- **Shared pieces, never a page's own copy** (24 Dec; `test-shared-pieces` checks): files go through `FilesUI` (rows, Rename, Add file, Take photo, files picked before saving), suggestion lists through `TypePick` (`pickMenu`, `PICK`; no `<datalist>`), whose it is on a pop-up through `Whose`, renew reminders through `renewSelect`, and deleting part of a record through `Undo.offer`. If one lacks something a page needs, add it there, so every page gets it.
- **Butler opens from the copy on the device** (`sw.js`), so for one opening it can be older than the data it reads: it must never drop what it doesn't know.
- **Ctrl+Z is `Undo`**: every `changed()` is a step it can take back, so an edit that skips `changed()` can't be undone either.
- **Reminder rules live in `Reminders`** (when, wording, adding, re-arming, copying, which are due, the ones the Android app rings). Ask it rather than reading or changing `t.reminders` directly.

## Running commands (keeps permission prompts down)
- Commands already run in the project folder. **Don't start them with `cd "…" &&`**, and don't set shell variables (`F="…"; …`) or chain several steps. Compound commands can't match the allow-list in `.claude/settings.json`, so each one asks for approval.
- One plain command per call, e.g. `npm test`, `node tools/check-private.js`, `git log --oneline -5`. Use the Read/Grep/Edit tools instead of `sed`/`grep` pipelines where they fit.
- Use `gh` from PATH (its read-only commands need no approval), not the full `C:\Program Files\GitHub CLI\gh.exe` path.

## Checking work (minimum bar)
1. While building, run only the tests for the area you're changing: `node tests/run-all.js utilities` (any part of the file names). Run the full `npm test` (4 at a time, about 45 seconds) once at the end of a round, before the commits are pushed; the push check runs it again. A file that fails is run once more on its own and only counts if it fails twice. If the test tools are missing, run `npm run setup` (it installs into `%LOCALAPPDATA%\pa-app-testdeps`). **Never run `npm install` inside the project folder** if it's in a synced folder.
2. For a new safeguard, do a **sabotage check**: break it on purpose, confirm a test fails, then restore it.
3. Check in the browser pane: start `node tools/serve.js` (http://localhost:8790), do a fresh page load, and look at both light and dark mode.

## Git
- Work on `master` and commit after every logical change; each commit is an undo point. The message says what changed and why.
- `master` is pushed to the public GitHub repo, and GitHub Pages publishes it live for the phone.
- **Every push is guarded** by a pre-push hook (`npm run install-hooks`, once per computer). It runs `tools/check-private.js` and then `npm test`, and blocks the push if either fails.
  - The check scans every file version and commit message in the whole history for:
    - words listed in `private-terms.txt` (git-ignored)
    - email addresses other than GitHub noreply
    - personal `C:\Users\<name>` paths
    - files that must stay local
    - non-noreply commit emails
  - If it fails, fix the cause. Never bypass it with `--no-verify`.
  - If something private is already in history, ask before rewriting history.
- `core.autocrlf=false` is deliberate. Real data and backups (`pa-app-data*.json`, `PA App Backup *.json`) and `CLAUDE.local.md` / `private-terms.txt` are git-ignored and must never be committed.

## Synced-folder hazards (OneDrive, Google Drive, Dropbox)
- Use one machine at a time. Sync tools make conflict copies named after the PC; if one appears, ask before merging it.
- Files can be locked, stale or online-only placeholders while syncing (git may report "failed to stat"). Re-read before assuming a write failed.
