# Changelog

## Unreleased

### Changed

- **Values handled by Cypress commands are no longer sent by default.** Step names keep the command,
  the selector and the outcome, but leave out typed text, request, cookie, session and similar
  messages, and every command parameter. Values quoted in assertions and errors show as `••••••`.
  Set `includeCommandValues: true` (or `QUALFLARE_INCLUDE_COMMAND_VALUES=true`) to send them as
  before. Nothing else needs to change. See
  [What is sent](./README.md#what-is-sent-about-your-commands).

## 0.7.3

No code change. Re-publishes 0.7.2 under a new version so the release is created
by the automated pipeline, and the GitHub Release page now exists alongside the
npm package.

## 0.7.2

Package metadata only — no code change, and nothing to do if you are already on
0.7.1.

`description` now says what the reporter actually captures rather than naming
the platform, and `keywords` matches the rest of the reporter family. The eight
Qualflare reporters had drifted into two conventions, so a search that found one
would miss the others.

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## 0.7.1

### Fixed

- **`maxTotalAttachmentBytes` is charged in encoded bytes, not raw.** An attachment contributes its
  base64 to the report, which is 4/3 larger than the source, so the cap admitted a third more than it
  said: a fully-spent 10,000,000-byte budget produced 13,333,336 bytes of content against
  `/collect`'s 10,485,760-byte body limit. The configured number now means what it says. Set it from
  the raw size you expect and it will no longer overshoot; a run that was quietly near the limit may
  now warn and skip an attachment it previously included.
  `maxAttachmentBytes` is unchanged and still measures the source file.

### Changed

- The npm `homepage` now points at this reporter's own documentation page rather than the Qualflare
  site root, so the package page links somewhere with install and configuration instructions.

## 0.7.0

### Changed

- **Screenshots are written into `outputDir` and referenced by `localImagePath`, instead of being
  base64-inlined into the report.** They now travel the same way videos and traces already did: the
  report file carries no image bytes, and the CLI uploads them out of band rather than sending them
  inside `/collect`'s request body.

  Cypress captures a screenshot on every failure, so this is the reporter where the change matters
  most. Attachments here always arrive as a path, never as bytes, so there is no in-memory case.

  **Requires `@qualflare/cli` v0.1.24+.** An older CLI does not read the field, and because such an
  attachment carries neither content nor a storage key the server records it from its name alone —
  an undownloadable placeholder. Upgrade the CLI first.

- Screenshots upload by default on the CLI side; video and traces remain opt-in. Named kinds are
  *added* to that default, so `--upload-artifacts=video` no longer turns screenshots off. The new
  `--upload-artifacts=none` declines every kind, screenshots included.

## 0.6.1

### Fixed

- `docs/METADATA-API.md` still described `masked` as "a display hint for the UI only... do not pass a
  real secret expecting it to be protected". That was the behaviour the previous release replaced —
  the value is redacted before the report is written and never reaches the server. The API reference
  is what people read to learn the option, and it said the opposite of what the code does.
- `docs/CONFIGURATION.md` still advertised `maxAttachmentBytes` as `1500000` and
  `maxTotalAttachmentBytes` as `750000`. The previous release raised them to 5MB and 10MB, so the
  options table understated the real defaults by 6x and 13x.

### Changed

- Known limitations no longer lists the attachment caps or the masking behaviour. Both are things
  this reporter does on purpose — one configurable, one a feature — rather than gaps. What survives
  in `LIMITATIONS.md` is the part that constrains you: the caps require `@qualflare/cli` v0.1.22+.

## 0.6.0

### Changed

- **`{ masked: true }` now redacts the value instead of only hinting at it.** The real value used to
  be sent, stored server-side in plaintext and readable back through the API, while only the UI drew
  dots over it — anyone who trusted the name got no protection. The value is now dropped before the
  report is written, so the secret never leaves the machine. Inside a step the parameter travels as
  `{ name, masked: true }`; outside one it becomes `••••••` in the case's `properties`.

  **A masked value is now unrecoverable.** That is the point, but it is not a display toggle you can
  undo later.

- **Attachment caps raised** — `maxAttachmentBytes` 1.5MB → 5MB, `maxTotalAttachmentBytes`
  750KB → 10MB. They were tight because every attachment was base64-inlined into `/collect`'s 10MB
  body; `@qualflare/cli` v0.1.22+ uploads them out of band, so these now only bound the report file
  on disk.

  **Requires `@qualflare/cli` v0.1.22 or newer.** An older CLI still inlines, and these limits would
  push the request past the server's body limit and fail the whole launch.

- **`outputDir` no longer needs clearing between runs.** `qf collect` (v0.1.21+) uploads the run
  that just finished and leaves an older one on disk rather than refusing the upload.

- Known limitations now lists only what this reporter limits. Configurable defaults and things the
  underlying framework does not do moved out — the latter to "Not limitations of this reporter".

## 0.5.1

### Changed

- Documentation only; no code change. `videoOnFailureOnly` is documented in
  `docs/CONFIGURATION.md` — it shipped in 0.5.0 with no row in the options table.
- The README quickstart now states that videos are opt-in from `@qualflare/cli` v0.1.20
  (`--upload-artifacts=video`), which is a change of default for anyone upgrading.

## 0.5.0

### Added

- **`videoOnFailureOnly`** (`QUALFLARE_VIDEO_ON_FAILURE_ONLY`, default `true`). A spec's recording
  was only ever copied when a test in it failed, so a green run with `video: true` produced no video
  and nothing said why. Set it `false` to attach an all-passing spec's video too, to that spec's
  first case.

  The default is unchanged, so existing runs behave exactly as before. The storage reasoning that
  made failure-only the only option now lives a layer up: `qf collect` uploads no heavy artifact
  unless `--upload-artifacts` asks, so what reaches storage is decided at collect time.

## 0.4.0

### Added

- Per-attempt execution history on every retried test, sent as `Case.attempts`.

  `collapseAttempts` already tracked every attempt of a retried test and then kept only the
  final one, so `retryCount`/`isFlaky` said a test retried while the reason it failed the
  first time was discarded — most visibly when the retry passed, which is exactly when the
  collapsed `error` is dropped too.

  Each attempt's status, duration and error is now sent individually, including the final
  one. A test that was not retried sends nothing, and steps/labels/attachments still come
  from the final attempt only (an abandoned attempt's step trace would misrepresent one
  execution as two). Requires an API that stores attempt history; older servers ignore the
  field.

  Each attempt's error is bounded to 8192 characters, matching what the server stores. The
  Case's own `error` field is unaffected.

## 0.3.0

### Added

- `metadata.runId` on every report, plus a `runId` option (`QUALFLARE_RUN_ID`) to set it
  explicitly. Every shard of one CI run resolves the same value (`GITHUB_RUN_ID`,
  `CI_PIPELINE_ID`, and so on); outside CI it is a per-process UUID.

  This is what lets `qf collect` tell the shards of the current run apart from a file left behind
  by an earlier one. Until now a stale report sitting in `outputDir` was merged into the launch
  silently — the launch looked entirely plausible and contained results nobody ran, which corrupts
  the history flaky-detection is built on. Requires `@qualflare/cli` v0.1.19 or newer, which
  refuses the merge and names the offending files; older CLIs ignore `runId` and merge as before.

### Changed

- The stale-file caveat in `README.md` and `docs/LIMITATIONS.md` documents what now actually
  happens, instead of asking you to remember to clear the directory.



- `src/plugin/video-uploader.ts` renamed to `video-writer.ts`. It has only exported
  `copyVideoAttachment` since 0.2.0 — it copies a file into `outputDir` and uploads nothing.
  Internal only; the bundled entry points are unchanged.
- `RELEASING.md` no longer tells the releaser to set `QUALFLARE_TOKEN` for the manual smoke
  test (this reporter has no token), and gains two checks learned the hard way: smoke-test the
  published tarball rather than the local build, and confirm the matching `@qualflare/cli`
  release is out first.

### Removed

- `src/http/` deleted entirely (`backoff.ts`, `errors.ts`, `idempotency.ts`). Nothing has
  imported these since 0.2.0 removed the HTTP client; they tree-shook out of the published bundle,
  so this changes no shipped behavior — it just stops the repo claiming to have an HTTP layer.
- `MAX_IDEMPOTENCY_KEY_CHARS`, whose only consumer was the deleted `idempotency.ts`.


- `QualflareConfigError` is no longer exported. It existed only to report an unresolvable `token`,
  which `0.2.0` removed — leaving a public error class that could never be thrown. Nothing can have
  a working `catch` on it, so this is breaking by letter only.

### Fixed

- `examples/basic/` updated for the `outputDir` model: its README documented the removed
  `QUALFLARE_TOKEN` upload flow, its `package.json` still pinned `@qualflare/cypress@^0.1.0`, and
  its config comment claimed a token was required. Shipped stale in `0.2.0`.
- CI's integration matrix no longer installs the matrix Cypress version incrementally
  (`npm ci` + `npm install --no-save cypress@X`), which trips npm's optional-dependency pruning bug
  ([npm/cli#4828](https://github.com/npm/cli/issues/4828)) and silently drops platform binaries.
- README now states the contributor Node floor (`>=20.1`, from developing against Cypress 15),
  which differs from the consumer floor (`>=18`, still valid for Cypress 12–14).

## 0.2.0 — BREAKING

- `peerDependencies.cypress` widened from `>=12.0.0 <15.0.0` to `>=12.0.0`. The upper bound made
  every new Cypress major a hard `npm install` failure (peer conflicts are errors, not warnings,
  in npm 7+) until a release of this package caught up — including Cypress 15, which is fully
  compatible. Verified against Cypress 15.21.1: typecheck, 190 unit tests, and the real
  `cypress run` integration suite all pass unchanged. CI's integration matrix gains a `^15.0.0`
  leg alongside 12/13/14.
- **Requires `qualflare-cli >= v0.1.16`**, the first release whose `qf collect` can parse the
  report directory this reporter writes. Older CLI versions will not recognize the output.
- Direct POST to `/collect` removed. This reporter now only ever writes a report file (and any
  video attachments) into `outputDir` — `qualflare-cli collect <outputDir>` is required to upload
  results, for every run, sharded or not.
- Removed options: `token`, `uploadVideos`, `failOnUploadError` (all meaningless once the reporter
  never makes a network call).
- `outputFile` renamed to `outputDir`: a directory, not a single file path, and always active
  rather than opt-in.
- Added `shardIndex` option (auto-detected from `QUALFLARE_SHARD_INDEX` when unset), stamped onto
  every case reported.

## [0.1.0] - Unreleased

Initial public release.

### Added

- Native Cypress reporter: suite/case results, real retry counts, and duration upload as one
  Launch per `cypress run`.
- Automatic screenshot attachment on failure.
- Command-log step traces (two levels of nesting, Cypress's own API limit).
- Author-facing `qualflare` metadata API: `label`, `link`, `tag`, `description`, `priority`,
  `parameter`, `step` (arbitrary nesting depth), `attachment` / `attachmentFromFile`.
- CI/git/browser/OS auto-detection with `QUALFLARE_*` environment variable overrides for every
  option.
- Dual ESM + CJS build with bundled type declarations.
