import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import type { AttemptSnapshot } from '../../src/browser/case-builder.js';
import { CommandLogBuffer } from '../../src/browser/command-log-listener.js';
import { flushCase } from '../../src/browser/queue.js';
import { qualflareCypress, type QualflareCypressOptions } from '../../src/plugin/index.js';
import type { Case, Collect } from '../../src/shared/types.js';

const PASSWORD = 'Planted-Passw0rd!';
const TOKEN = 'planted-token-93af';

/** Records one failed test that handles secrets, sends it through the real
 * plugin and returns the report file's text. */
async function writeReport(options: QualflareCypressOptions = {}): Promise<string> {
  const buffer = new CommandLogBuffer();
  const add = (name: string, message: string, extra: Record<string, unknown> = {}): void =>
    buffer.handleAdded({ name, message, state: 'passed', ...extra });

  add('visit', `https://admin:${PASSWORD}@shop.test/login?token=${TOKEN}#${TOKEN}`);
  add('get', '#password', { consoleProps: () => ({ props: { Yielded: PASSWORD } }) });
  add('type', `${PASSWORD}{enter}`, { consoleProps: { props: { Typed: PASSWORD } } });
  add('request', `POST 200 https://shop.test/api?key=${TOKEN}`, {
    consoleProps: { props: { Request: { body: { password: PASSWORD }, headers: { cookie: TOKEN } } } },
  });
  add('setCookie', `session, ${TOKEN}`);
  add('session', `[admin, ${PASSWORD}]`);
  add('wrap', PASSWORD);
  add('invoke', `.val(${PASSWORD})`);
  add('task', `login, ${PASSWORD}`);
  add('exec', `deploy --key ${TOKEN}`);
  add('login', `admin / ${PASSWORD}`);
  add('contains', PASSWORD);
  add('assert', `expected **<input#password>** to have value **${PASSWORD}**`);
  add('assert', `expected **<input#other>** to have value **not-typed-${TOKEN}**`);
  add('assert', 'expected **<button#go>** to be **visible**');
  const error =
    `AssertionError: Timed out retrying after 4000ms: expected '<input#password>' to have value 'not-typed-${TOKEN}', ` +
    `but the value was '${PASSWORD}'`;
  add('click', '', { state: 'failed', err: { message: error } });

  const requestError =
    '`cy.request()` failed on:\n\nhttps://shop.test/api\n\nThe response we received was:\n\n' +
    `> 401: Unauthorized\n\nThe request that Cypress sent was:\n\nBody: {"password":"${TOKEN}"}`;

  return send(
    buffer,
    [
      { status: 'failed', duration: 1, error: `CypressError: ${requestError}\n    at run (spec.js:1:1)` },
      { status: 'failed', duration: 1, error: `${error}\n    at run (spec.js:1:1)` },
    ],
    options,
  );
}

/** Sends one test's attempts, the last with the buffer's steps, through the
 * real plugin and returns the report file's text. */
async function send(
  buffer: CommandLogBuffer,
  attempts: AttemptSnapshot[],
  options: QualflareCypressOptions = {},
): Promise<string> {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qf-values-'));
  let reported: Case | undefined;
  vi.stubGlobal('cy', { task: (_name: string, testCase: Case) => (reported = testCase) });
  attempts.at(-1)!.steps = buffer.drain();
  flushCase({ title: 'logs in', fullTitle: () => 'login logs in' } as unknown as Mocha.Test, attempts);

  const handlers: Record<string, (...args: unknown[]) => unknown> = {};
  let tasks: Record<string, (arg: unknown) => unknown> = {};
  const on = ((event: string, handler: never) => {
    if (event === 'task') tasks = handler;
    else handlers[event] = handler;
  }) as unknown as Cypress.PluginEvents;
  qualflareCypress(on, {} as Cypress.PluginConfigOptions, { outputDir, branch: null, commit: null, ...options });

  await tasks['qualflareReportCase']!(reported);
  await handlers['after:spec']!({ relative: 'login.cy.ts' }, { stats: { tests: 1 } });
  await handlers['after:run']!();

  const [file] = fs.readdirSync(outputDir);
  const raw = fs.readFileSync(path.join(outputDir, file!), 'utf8');
  fs.rmSync(outputDir, { recursive: true, force: true });
  return raw;
}

const caseIn = (raw: string): Case => (JSON.parse(raw) as Collect).suites[0]!.cases[0]!;

describe('values handled by Cypress commands', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('are nowhere in the report by default', async () => {
    const raw = await writeReport();
    expect(raw).not.toContain(PASSWORD);
    expect(raw).not.toContain(TOKEN);
  });

  it('keeps command names, selectors and outcomes', async () => {
    const testCase = caseIn(await writeReport());
    const names = testCase.steps!.map((s) => s.name);
    expect(names).toEqual([
      'visit https://••••••@shop.test/login?token=••••••#••••••',
      'get #password',
      'type',
      'request',
      'setCookie',
      'session',
      'wrap',
      'invoke .val()',
      'task',
      'exec',
      'login',
      'contains ••••••',
      'assert expected **<input#password>** to have value **••••••**',
      'assert expected **<input#other>** to have value **••••••**',
      'assert expected **<button#go>** to be **visible**',
      'click',
    ]);
    expect(testCase.steps!.every((s) => s.parameters === undefined)).toBe(true);
    expect(testCase.steps!.at(-1)!.status).toBe('failed');
    expect(testCase.error).toContain("expected '<input#password>' to have value '••••••'");
    expect(testCase.error).toContain('at run (spec.js:1:1)');
    expect(testCase.attempts![0]!.message).toContain('401: Unauthorized');
    expect(Object.keys(testCase)).not.toContain('enteredValues');
    expect(Object.keys(testCase.steps![0]!).sort()).toEqual(['duration', 'name', 'status']);
  });

  it('are sent as before with includeCommandValues', async () => {
    const testCase = caseIn(await writeReport({ includeCommandValues: true }));
    expect(testCase.steps![2]!.name).toBe(`type ${PASSWORD}{enter}`);
    expect(testCase.steps![2]!.parameters).toEqual([{ name: 'Typed', value: PASSWORD }]);
    expect(testCase.error).toContain(PASSWORD);
    expect(Object.keys(testCase)).not.toContain('enteredValues');
    expect(Object.keys(testCase.steps![0]!)).not.toContain('command');
  });

  it('hides entered values when the command has options', async () => {
    const buffer = new CommandLogBuffer();
    const add = (name: string, message: string, props: Record<string, unknown> = {}): void =>
      buffer.handleAdded({ name, message, state: 'passed', consoleProps: () => ({ props }) });
    add('type', 'PlantForce123, {force: true}', { Typed: 'PlantForce123' });
    add('type', 'PlantNoProps1, {delay: 0, force: true}');
    add('select', '{force: true}', { Selected: ['PlantSelect9'] });
    add('setCookie', 'session, PlantCookie77, Object{1}');
    const error = 'Error: rejected PlantForce123 PlantNoProps1 PlantSelect9 PlantCookie77';

    const report = await send(buffer, [{ status: 'failed', duration: 1, error }]);

    expect(caseIn(report).error).toBe('Error: rejected •••••• •••••• •••••• ••••••');
  });

  it.each([
    'failed because the command exited with a non-zero code.\n\nCode: 1',
    'failed with the following error:\n> "spawn ENOENT"',
    'timed out after waiting `100ms`.',
  ])('leaves the command line out of a cy.exec error that %s', async (rest) => {
    const error = `CypressError: \`cy.exec('mysql -u root -pPlantExec1\n-e status')\` ${rest}`;

    const report = await send(new CommandLogBuffer(), [
      { status: 'failed', duration: 1, error: `${error}\n    at run (spec.js:1:1)` },
    ]);

    expect(report).not.toContain('PlantExec1');
    expect(caseIn(report).error).toContain(`\`cy.exec()\` ${rest.split('\n')[0]}`);
    expect(caseIn(report).error).toContain('at run (spec.js:1:1)');
  });

  it('can be turned on with QUALFLARE_INCLUDE_COMMAND_VALUES', async () => {
    vi.stubEnv('QUALFLARE_INCLUDE_COMMAND_VALUES', 'true');
    expect(await writeReport()).toContain(PASSWORD);
  });
});
