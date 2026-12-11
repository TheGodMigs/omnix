import { formatJson, lineColumn } from './json';

describe('formatJson', () => {
  it('pretty-prints and minifies', () => {
    expect(formatJson('{"a":[1,2]}', 'pretty')).toEqual({
      ok: true,
      output: '{\n  "a": [\n    1,\n    2\n  ]\n}',
    });
    expect(formatJson('{ "a" : 1 }', 'minify')).toEqual({ ok: true, output: '{"a":1}' });
    expect(formatJson('{"a":1}', 'pretty', 'tab')).toEqual({ ok: true, output: '{\n\t"a": 1\n}' });
  });

  it('reports where a syntax error is', () => {
    const result = formatJson('{\n  "a": 1,\n  "b": }', 'pretty');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.line).toBe(3);
      expect(result.column).toBeGreaterThan(0);
    }
  });

  it('rejects empty input', () => {
    expect(formatJson('  ', 'pretty')).toMatchObject({
      ok: false,
      message: 'Paste some JSON first.',
    });
  });

  it('converts offsets to line and column', () => {
    expect(lineColumn('ab\ncd', 4)).toEqual({ line: 2, column: 2 });
  });
});

describe('findJsonError messages', () => {
  it.each([
    ['{"a": 1,}', 'Trailing comma before “}”', 1, 9],
    ['[1, 2,]', 'Trailing comma before “]”', 1, 7],
    ["{'a': 1}", 'Keys must use double quotes', 1, 2],
    ['{"a" 1}', 'Expected “:”', 1, 6],
    ['{"a": tru}', 'Expected a value', 1, 7],
    ['{"a": "x', 'Unterminated string', 1, 9],
    ['{"a": 1} x', 'Unexpected content after the JSON value', 1, 10],
    ['{"a": 01}', 'Expected “,” or “}”', 1, 8],
  ])('%j', (input, message, line, column) => {
    const result = formatJson(input, 'pretty');
    expect(result).toMatchObject({ ok: false, line, column });
    if (!result.ok) expect(result.message).toContain(message);
  });

  it('never echoes the input back in the message', () => {
    const result = formatJson('{"secret": "hunter2", }', 'pretty');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).not.toContain('hunter2');
  });
});
