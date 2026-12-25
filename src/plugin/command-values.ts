import { MASKED_PLACEHOLDER as HIDDEN } from '../shared/parameters.js';
import type { CommandStep, ReportedCase, Step } from '../shared/types.js';

/**
 * Commands whose command-log message is a selector, a path, an alias or a URL.
 * Every other command's message is left out of the step name, custom commands
 * included: it can be the typed text, a request, a cookie or a session id.
 */
const MESSAGE_COMMANDS = new Set(
  (
    'visit go reload url location hash title document window viewport scrollTo scrollIntoView ' +
    'get contains find filter not children parent parents parentsUntil siblings next nextAll nextUntil ' +
    'prev prevAll prevUntil closest first last eq within root focused shadow each then spread its end ' +
    'click dblclick rightclick focus blur clear submit trigger selectFile screenshot ' +
    'readFile writeFile fixture wait intercept clock tick pause debug ' +
    'getCookie clearCookie clearCookies getAllCookies clearAllCookies clearLocalStorage xhr fetch'
  )
    .split(' ')
    .concat('new url', 'page load', 'form sub'),
);

/** Words Cypress marks in an assertion that describe a state, not a value. */
const STATES = /^(visible|hidden|enabled|disabled|checked|selected|focused|empty|exist|true|false|null|undefined)$/;

/** Errors of these commands repeat the request, the command line or the data. */
const DATA_COMMAND_ERROR = /^(?:CypressError: )?`cy\.(request|exec|task|setCookie)\(/;

/** Cypress 15 and earlier quote the whole command line in `cy.exec` errors. */
const EXEC_COMMAND = /`cy\.exec\('[\s\S]*?'\)`(?= (?:failed|timed out))/g;

const MIN_ENTERED_LENGTH = 3;

/**
 * Applies the default of sending no command values: no parameters, no message
 * for commands that can carry a value, and no typed or asserted value in step
 * names and errors. With `include`, the report is left as Cypress recorded it.
 * Either way the reporter's own bookkeeping fields are removed.
 */
export function applyCommandValuePolicy(testCase: ReportedCase, include: boolean): void {
  const entered = enteredPatterns(testCase.enteredValues ?? []);
  delete testCase.enteredValues;

  const scrub = (text: string): string =>
    hideUrlValues(entered.reduce((result, pattern) => result.replace(pattern, HIDDEN), text));
  const scrubError = (error: string): string => scrub(hideAssertedValues(shortenDataError(error)));

  for (const step of (testCase.steps ?? []) as CommandStep[]) {
    const { command } = step;
    delete step.command;
    delete step.entered;
    if (include) continue;

    if (command !== undefined) {
      delete step.parameters;
      step.name = scrub(stepName(command, step));
    }
    if (step.error) step.error = scrubError(step.error);
  }

  if (include) return;
  if (testCase.error) testCase.error = scrubError(testCase.error);
  for (const attempt of testCase.attempts ?? []) {
    if (attempt.message) attempt.message = scrubError(attempt.message);
  }
}

function stepName(command: string, step: Step): string {
  const message = step.name.slice(command.length);
  if (command === 'assert') {
    return command + message.replace(/\*\*([\s\S]*?)(\*\*|…$)/g, (marked, value: string) =>
      value.startsWith('<') || STATES.test(value) ? marked : `**${HIDDEN}**`,
    );
  }
  if (command === 'invoke') {
    // ".val(secret)": the method is kept, its arguments are not.
    const method = /^ \.[\w$.]+/.exec(message)?.[0];
    return method ? `${command}${method}()` : command;
  }
  return MESSAGE_COMMANDS.has(command) ? step.name : command;
}

/** Keeps the first line, the address, the status or network error and the
 * stack frames of an error that would otherwise print what was sent. */
function shortenDataError(text: string): string {
  const error = text.replace(EXEC_COMMAND, '`cy.exec()`');
  const match = DATA_COMMAND_ERROR.exec(error);
  if (!match) return error;
  const [first = '', ...rest] = error.split('\n');
  const sent = rest.findIndex((line) => line.startsWith('The request '));
  const kept = rest.filter((line, i) => {
    if (/^\s+at .*:\d+:\d+\)?$/.test(line)) return true;
    if (match[1] !== 'request' || (sent !== -1 && i >= sent)) return false;
    return /^https?:\/\/\S+$/.test(line) || /^\s*> (\d{3}\b|Error: )/.test(line);
  });
  return [first, ...kept].join('\n');
}

/** Chai quotes the values it compares: `expected '<input>' to have value 'x'`. */
function hideAssertedValues(error: string): string {
  const withoutOption = error.replace(/matching: `[^`]*`/g, `matching: \`${HIDDEN}\``);
  if (!/\bAssertionError\b|\bexpected /.test(withoutOption)) return withoutOption;
  return withoutOption.replace(
    /(?<=^|[\s,:=([{])'((?:[^'\\]|\\.)*)'(?=$|[\s,:;.)\]}…])/g,
    (quoted, value: string) => (value.startsWith('<') ? quoted : `'${HIDDEN}'`),
  );
}

/** Credentials in an address, and the values of its query and fragment. */
function hideUrlValues(text: string): string {
  return text
    .replace(/(\bhttps?:\/\/)[^\s/?#'"]+@/g, `$1${HIDDEN}@`)
    .replace(/([?&#][\w.%[\]-]+=)[^&#\s'"*]+/g, `$1${HIDDEN}`)
    // A fragment that is not a page route ("#/cart") can be a token on its own.
    .replace(/(\bhttps?:\/\/[^\s'"#]*#)(?![!/]|[\w.%[\]-]+=)[^\s'"*]+/g, `$1${HIDDEN}`);
}

/** One pattern per typed text, longest first. `{enter}` and the other key
 * sequences are not part of what appears on the page, so the text around them
 * is matched on its own too. */
function enteredPatterns(values: string[]): RegExp[] {
  const texts = values.flatMap((value) => [value, value.replace(/\{[^{}]*\}/g, ''), ...value.split(/\{[^{}]*\}/)]);
  return [...new Set(texts)]
    .filter((text) => text.length >= MIN_ENTERED_LENGTH && text !== HIDDEN)
    .sort((a, b) => b.length - a.length)
    .map((text) => new RegExp(`(?<![\\w#.-])${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`, 'g'));
}
