# AGENTS.md

This repo is a [Termix](https://github.com/Termix-SSH/Termix) plugin. These notes are for AI coding tools.

## Read first

Before changing anything, read `node_modules/@termix-ssh/plugin-sdk/PLUGIN-GUIDE.md`. It covers the
manifest, backend, database, frontend, UI, testing, releasing and submitting to the community registry,
and it matches the SDK version installed here. If it is missing, run `npm install`. If it is still missing,
the SDK is older than 1.0.6: run `npm install -D @termix-ssh/plugin-sdk@latest` or read
https://docs.termix.site/develop instead.

If the guide and the SDK's TypeScript types disagree, the types are right.

## Commands

```bash
npm run build        # bundle into dist/
npm test             # run the tests
npm run typecheck    # type check
npm run validate     # check manifest.json, migrations, changelog and docs
npm run migrations   # write migrations after changing src/backend/tables.ts
npm run pack         # write <id>-<version>.tmxplug
npm run format       # format with Prettier
```

`npx termix-plugin dev --server <url> --key <tmx_...>` installs the plugin on a Termix server with
developer mode on and reinstalls it on every save. Don't start it unless the user asks.

## Done means

- `npm test`, `npm run typecheck`, `npm run validate`, `npm run build` and `npm run format:check` pass
- `npx termix-plugin migrations --check` passes
- New UI text is in `locales/en.json`, new routes have an `@openapi` block and a test
- `docs/` and the section below still match what the plugin does
- User facing changes are in `CHANGELOG.md` under the version they ship in

## About this plugin

Keep this section current when the plugin changes: what it does, how it is put together, decisions that
aren't obvious from the code, and anything that has bitten you before.

- What it does: syncs NetBox devices, virtual machines and IPAM IP addresses (kind `ip`), filtered by
  tags, statuses and excluded tags,
  into hosts owned by the user who set it up. One config and one token per user.
- Settings live in our own `configs` table (one row per user), not `contributes.settings`, because each
  user has their own NetBox setup and Termix's admin/user settings forms can't express the tag lists and
  per-user token flow. The token is in `ctx.secrets` under `token`, never in the table.
- `links` maps a NetBox object (`kind` + `netboxId`) to a host id. `hostId` is a plain integer, not
  `refHost()`: a link whose host is gone is dropped at the start of the next sync, and the object gets a
  new host.
- `links.managedTags` are the tags the last sync wrote. The next sync replaces them and keeps every other
  tag, so tags users add by hand survive.
- IP addresses have no name and no primary IP: `itemAddress`/`itemName` in mapping.ts handle that.
  `listItems` drops an IP whose address a synced device/VM (or an earlier IP) already has.
- NetBox ANDs repeated `tag` filters, so "any" runs one query per tag and merges by id.
- NetBox filters by tag slug only and answers 400 for a slug it doesn't know. `resolveTags` reads
  `/api/extras/tags/` first, maps names and slugs (any case) to slugs, and reports unknown ones as
  `unknownTag`. Other 4xx/5xx carry NetBox's own text in `detail`, shown in the tab.
- NetBox is almost always private: `ctx.fetch` gets `allowPrivateHosts` with only the configured host.
  That is why the `use` permission is admin only by default.
- NetBox failures answer 424 with a `code`, never a 5xx, so a down NetBox can't use up the error budget.
- Auto sync: `ctx.schedule.every(60s)` looks for due users and runs them one by one with `ctx.asUser`
  (`users:impersonate`). A failed sync still records `lastSyncAt`, so it retries after the interval.
- Auto remove: `shouldRemove` in sync.ts deletes a missing host once `links.missingSince` is
  `removeAfterDays` old (0 = at once; `missingAction: "delete"` always). `missingSince` is set by the
  first sync that misses the object and cleared when it comes back.
- Only name, ip, folder, notes and tags are updated on existing hosts (plus port/username when a custom
  field names them). Auth is set once on create so users can change it, unless a credential tag sets it.
- Credential tags: a NetBox tag starting with one of `credentialTagPrefixes` (default `dashlane:`,
  `termix:`; `termix:localsshkey` is the per-user key convention) sets the host's
  credential to the Termix credential carrying a tag of the same name (case-insensitive), on create and on
  every update (`TagAuth` in sync.ts). A tag no credential has gives (with `passwordWithoutCredential`, default on; off reports it in
  `errors` and leaves auth alone) password auth with an empty username
  (no password field exists in the host API), switched only from another auth type so typed-in logins
  stay. No tag leaves auth alone. ctx.credentials only lists SSH keys without tags, so
  `core-credentials.ts` reads core's `GET /credentials` on `127.0.0.1:30001` with `ctx.auth.issueUserToken`
  (engine api 1.3), once per sync and only when some object has such a tag. Failures go in `errors`, never
  fail the sync. The `dashlane:<id>` tags come from Tabisch/termix-dashlane-secrets. Configs saved before
  1.5.0 hold a single `credentialTagPrefix`; `normalizeConfig` maps the old default to the new list.
- `ssh_data.credential_id` is a foreign key: a host written with a deleted credential id fails with
  "FOREIGN KEY constraint failed". The config's `credentialId` can go stale, so `PUT /config` checks it
  against `listSshKeys` and the sync checks a new host's credential against core's list before creating it:
  gone, it creates with an empty password login (`passwordWithoutCredential`) or skips with an error.
- Plugin API 2 (2.0.0, Termix 26.11.2+): the backend runs in its own process, so the scheduler's `every`
  carries `id: "auto-sync"`, which must stay listed in the manifest's `sandbox.schedules`. Core's
  `/credentials` is still reached with `ctx.fetch` (core makes the request, so no `network:sockets`). The
  tab runs in a sandboxed frame: the rail and tab icon must be a `lucide-react` component (the shell draws
  it by name), and `tests/frontend/frame.test.tsx` runs `checkFrameApp`/`checkFrameViews`. Backend tests
  use `createMockCtx({ sandbox: true })`.
- Install from GitHub: Tabisch/termix-registry lists this plugin with Tabisch's other plugins and signs the
  releases itself. This repo has no registry of its own any more; its old `registry` branch no longer updates.
