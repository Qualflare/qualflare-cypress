# @qualflare/cypress

[![npm version](https://img.shields.io/npm/v/%40qualflare%2Fcypress.svg)](https://www.npmjs.com/package/@qualflare/cypress)
[![CI](https://github.com/Qualflare/qualflare-cypress/actions/workflows/ci.yml/badge.svg)](https://github.com/Qualflare/qualflare-cypress/actions/workflows/ci.yml)
[![Qualflare](https://api.qualflare.com/p/qualflare-cypress/badge.svg)](https://reports.qualflare.com/p/qualflare-cypress/launches)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](./LICENSE)

A native Cypress reporter for [Qualflare](https://qualflare.com) — captures test results directly
from your Cypress run: suite/test status, per-attempt retry history, screenshots, step-by-step command
traces, and author-facing metadata (labels, links, tags, custom attachments) — and writes them into
a report directory that [`qualflare-cli`](https://github.com/Qualflare/qualflare-cli) uploads. No
post-hoc file parsing, no intermediate report format to hand-roll, no network access needed from
inside your Cypress run.

## Install

```sh
npm install --save-dev @qualflare/cypress
```

Requires Cypress `>=12.0.0` (installed separately as a peer dependency). Node `>=18` for
Cypress 12–14; Cypress 15 itself requires Node `>=20`.

The peer range is deliberately open-ended rather than capped at a known-good major, so a new
Cypress release never hard-blocks `npm install` for you. Every major from 12 through 15 is
exercised in CI against a real `cypress run`; majors newer than that are untested but not
refused — please [open an issue](https://github.com/Qualflare/qualflare-cypress/issues) if
one misbehaves.

(Contributors: the repo itself now develops against Cypress 15, which requires Node `>=20.1`.
The `>=18` floor above is the *consumer* requirement and still holds for Cypress 12–14.)

## Quickstart

```ts
// cypress.config.ts
import { defineConfig } from 'cypress';
import { qualflareCypress } from '@qualflare/cypress/plugin';

export default defineConfig({
  e2e: {
    setupNodeEvents(on, config) {
      return qualflareCypress(on, config, {
        environment: 'staging',
      });
    },
  },
});
```

```ts
// cypress/support/e2e.ts
import '@qualflare/cypress';
```

Run your tests as usual — every `cypress run` writes a Collect report (JSON, plus any video
attachments) into `./qualflare-results` by default. No token or network access is needed for this
step; the reporter itself never makes a network call:

```sh
npx cypress run
```

Then, in the same CI job, hand that directory to `qualflare-cli` — the step that actually uploads
results, required after every run, sharded or not:

```sh
npm install -g @qualflare/cli
qf login my-project "$QUALFLARE_TOKEN" --force
qf my-project collect ./qualflare-results
```

> **Requires `@qualflare/cli` v0.1.24 or newer.** Screenshots are written into `outputDir` and
> referenced by name (`localImagePath`) instead of being base64-inlined into the report, the same
> way videos already were. An older CLI does not read the field, and because such an attachment
> carries neither content nor a storage key the server records it from its name alone — an
> undownloadable placeholder. Upgrade the CLI before upgrading this reporter.
>
> **Videos are opt-in; screenshots are not.** `collect` uploads the report and the screenshots
> always, but a video only when asked: `--upload-artifacts=video` (or `QF_UPLOAD_ARTIFACTS=video`).
> Named kinds are *added* to that default, so asking for video does not turn screenshots off;
> `--upload-artifacts=none` declines everything, screenshots included. Nothing is dropped silently —
> `collect` prints how many it skipped and the exact flag to include them.

That's it — suite/test results, retries, and automatic-on-failure screenshots show up as one Launch
once `qualflare-cli collect` runs. [`examples/basic/`](./examples/basic) has a runnable project
demonstrating the same flow end to end, including the `qualflare.*` metadata API.

## What is sent about your commands

Each Cypress command becomes a step. Test values are often passwords and tokens, so by default the
report carries what you need to follow a test, not what went through it:

| Sent | Not sent |
|---|---|
| Command names, pass/fail and timing | Command parameters: typed text, request and response headers and bodies, cookies and other details Cypress shows in the browser console |
| Selectors, paths, aliases and URLs (`get #password`, `visit /login`) | Values in a URL's query or credentials (`?token=••••••`) |
| Assertions, with their elements and states (`expected **<input>** to be **visible**`) | The values an assertion compares (`to have value **••••••**`) |
| Errors and their stack lines | The text of `type`, `request`, `setCookie`, `session`, `task`, `exec`, `wrap`, `select`, `log`, custom commands and other commands not listed on the left |

Text your test entered with `type`, `select` or `setCookie` (three characters or more) also shows as
`••••••` if a selector, an assertion or an error repeats it. Errors from `cy.request`, `cy.exec`,
`cy.task` and `cy.setCookie` are shortened, so the request or command line is not repeated.

To send everything as Cypress records it, for instance with test data that is not secret:

```ts
qualflareCypress(on, config, { includeCommandValues: true });
```

or set `QUALFLARE_INCLUDE_COMMAND_VALUES=true`.

What this does not cover:

- A value your test did not enter with those three commands can still appear if it is part of a
  selector, a URL path, or an error written by your app or your own code. An unquoted number in an
  assertion error stays too.
- `select` with options records the chosen option's value, not its visible text.
- Screenshots and videos show whatever was on screen.
- Test titles and everything you pass to `qualflare.*` are sent as written. Use
  `{ masked: true }` for a secret parameter.
- To keep a command out of the report altogether, give it `{ log: false }`:
  `cy.get('#password').type(password, { log: false })`. Its errors can still be reported.

## Enriching your tests

```ts
import { qualflare } from '@qualflare/cypress';

it('logs in with valid credentials', () => {
  qualflare.label('epic', 'Authentication');
  qualflare.tag('smoke');

  qualflare.step('fill in credentials', () => {
    cy.get('#email').type('user@example.com');
    cy.get('#password').type('correct-horse-battery-staple');
  });

  qualflare.step('submit and verify redirect', () => {
    cy.get('#submit').click();
    cy.url().should('include', '/dashboard');
  });
});
```

See [`docs/METADATA-API.md`](./docs/METADATA-API.md) for the full reference (labels, links, tags,
description, priority, parameters, custom attachments, nested steps).

## Configuration

Every option can be set either as a plugin option (`qualflareCypress(on, config, options)`) or via a
`QUALFLARE_*` environment variable. Full table, precedence rules, and auto-detection behavior (git
branch/commit, CI provider/build/PR, browser/OS) in [`docs/CONFIGURATION.md`](./docs/CONFIGURATION.md).

One option is worth calling out because it fails late: `environment` is matched against the
environment's **uid (slug)**, not its display name, so **Staging** in the UI is `staging` here. A
wrong value cannot fail at run time — this package makes no network calls — so the run succeeds and
`collect` 404s afterwards. See
[the note in the configuration docs](./docs/CONFIGURATION.md#environment-is-matched-by-uid-not-display-name).

## Test reports

This plugin is tested with itself. `e2e/` is a Cypress suite covering this package's own
behaviour — the metadata API, nested steps, image attachments and per-attempt retry history — run by
this plugin and uploaded to Qualflare on every merge to `main`. The results below are that suite's,
reported through the code this README documents:

[![Qualflare](https://api.qualflare.com/p/qualflare-cypress/banner.svg)](https://reports.qualflare.com/p/qualflare-cypress/launches)

Every case there is meant to pass, so a red run is a real regression rather than a fixture that fails
on purpose. Deliberately-failing cases live in `test/integration/`, which is never uploaded.

## Known limitations

- **Retries carry per-attempt errors, but everything else is the final attempt** — `Case.attempts`
  records each attempt's status, duration and error; steps, labels, links, tags, priority,
  properties and attachments come from the last attempt only, so an abandoned attempt's step trace
  is discarded rather than replayed alongside the final one.

Full details in [`docs/LIMITATIONS.md`](./docs/LIMITATIONS.md).

## Development

```sh
npm run typecheck   # tsc --noEmit
npm run lint        # eslint .
npm run build       # tsup — dual ESM+CJS, .d.ts
npm test            # unit tests (vitest)
npm run test:integration   # spawns a real cypress run against a fixture project, asserts on its outputDir report
```

Release process: see [`RELEASING.md`](./RELEASING.md).

## License

Apache-2.0
