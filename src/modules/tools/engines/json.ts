export type JsonResult =
  | { ok: true; output: string }
  | { ok: false; message: string; line: number | null; column: number | null };

export const MAX_JSON_CHARS = 5_000_000;

/** Converts an offset into 1-based line/column. */
export function lineColumn(text: string, offset: number): { line: number; column: number } {
  const before = text.slice(0, offset);
  const line = before.split('\n').length;
  const column = offset - before.lastIndexOf('\n');
  return { line, column };
}

export type JsonSyntaxIssue = { offset: number; message: string };

/**
 * Finds the first syntax error in text that JSON.parse rejected. Engines word (and
 * position) their errors differently and some echo the input back, so the tool
 * reports its own message and location instead.
 */
export function findJsonError(text: string): JsonSyntaxIssue {
  let i = 0;
  const fail = (message: string, at = i): never => {
    throw { offset: at, message } satisfies JsonSyntaxIssue;
  };
  const describe = (at: number) =>
    at >= text.length ? 'Unexpected end of input' : `Unexpected character “${text[at]}”`;
  const ws = () => {
    while (i < text.length && ' \t\n\r'.includes(text[i] ?? '')) i += 1;
  };

  const string = () => {
    i += 1; // opening quote
    while (i < text.length) {
      const c = text[i] ?? '';
      if (c === '"') {
        i += 1;
        return;
      }
      if (c === '\\') {
        const next = text[i + 1] ?? '';
        if (next === 'u') {
          if (!/^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6))) fail('Invalid \\u escape', i);
          i += 6;
        } else if ('"\\/bfnrt'.includes(next) && next !== '') {
          i += 2;
        } else {
          fail('Invalid escape in string', i);
        }
        continue;
      }
      if (c < ' ') fail('Line breaks and control characters must be escaped in strings');
      i += 1;
    }
    fail('Unterminated string');
  };

  const number = () => {
    const match = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(i));
    if (!match) fail('Invalid number');
    i += match?.[0].length ?? 0;
  };

  const value = (): void => {
    ws();
    const c = text[i];
    if (c === '{') return object();
    if (c === '[') return array();
    if (c === '"') return string();
    if (c === '-' || (c !== undefined && c >= '0' && c <= '9')) return number();
    for (const word of ['true', 'false', 'null']) {
      if (text.startsWith(word, i)) {
        i += word.length;
        return;
      }
    }
    if (c === "'") fail('Strings must use double quotes');
    fail(c === undefined ? 'Unexpected end of input' : `Expected a value but found “${c}”`);
  };

  const object = () => {
    i += 1;
    ws();
    if (text[i] === '}') {
      i += 1;
      return;
    }
    for (;;) {
      ws();
      if (text[i] !== '"') {
        fail(
          text[i] === '}'
            ? 'Trailing comma before “}”'
            : text[i] === "'"
              ? 'Keys must use double quotes'
              : 'Expected a key in double quotes',
        );
      }
      string();
      ws();
      if (text[i] !== ':') fail(`Expected “:” after the key (${describe(i).toLowerCase()})`);
      i += 1;
      value();
      ws();
      if (text[i] === ',') {
        i += 1;
        continue;
      }
      if (text[i] === '}') {
        i += 1;
        return;
      }
      fail('Expected “,” or “}”');
    }
  };

  const array = () => {
    i += 1;
    ws();
    if (text[i] === ']') {
      i += 1;
      return;
    }
    for (;;) {
      ws();
      if (text[i] === ']') fail('Trailing comma before “]”');
      value();
      ws();
      if (text[i] === ',') {
        i += 1;
        continue;
      }
      if (text[i] === ']') {
        i += 1;
        return;
      }
      fail('Expected “,” or “]”');
    }
  };

  try {
    value();
    ws();
    if (i < text.length) fail(`Unexpected content after the JSON value`);
    // JSON.parse rejected it for a reason the scanner doesn't model.
    return { offset: 0, message: 'Invalid JSON' };
  } catch (issue) {
    if (issue && typeof issue === 'object' && 'offset' in issue) return issue as JsonSyntaxIssue;
    throw issue;
  }
}

export function formatJson(
  text: string,
  mode: 'pretty' | 'minify',
  indent: 2 | 4 | 'tab' = 2,
): JsonResult {
  if (text.length > MAX_JSON_CHARS) {
    return { ok: false, message: 'This JSON is larger than 5 MB.', line: null, column: null };
  }
  if (!text.trim())
    return { ok: false, message: 'Paste some JSON first.', line: null, column: null };
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    const issue = findJsonError(text);
    const { line, column } = lineColumn(text, issue.offset);
    return { ok: false, message: issue.message, line, column };
  }
  const space = mode === 'minify' ? undefined : indent === 'tab' ? '\t' : indent;
  return { ok: true, output: JSON.stringify(value, null, space) };
}
