import { fireEvent, render, screen } from '@testing-library/react';
import { expectNoAxeViolations } from '@/test/axe';
import { ToolRuntimeProvider } from '../runtime';
import { FileDrop } from '../ui/file-drop';
import { FileList } from '../ui/file-list';
import { PrivacyBadge } from '../ui/privacy-badge';
import CaseConverterTool from './case-converter';
import ContrastCheckerTool from './contrast-checker';
import JsonFormatterTool from './json-formatter';
import PasswordGeneratorTool from './password-generator';
import UnitConverterTool from './unit-converter';
import WordCounterTool from './word-counter';

function withRuntime(ui: React.ReactNode, onFirstUse = vi.fn(async () => undefined)) {
  return {
    onFirstUse,
    ...render(
      <main>
        <ToolRuntimeProvider batchLimit={1} onFirstUse={onFirstUse}>
          {ui}
        </ToolRuntimeProvider>
      </main>,
    ),
  };
}

describe('tool UIs', () => {
  it.each([
    ['word counter', <WordCounterTool key="w" />],
    ['case converter', <CaseConverterTool key="c" />],
    ['contrast checker', <ContrastCheckerTool key="k" />],
    ['unit converter', <UnitConverterTool key="u" />],
    ['JSON formatter', <JsonFormatterTool key="j" />],
    ['password generator', <PasswordGeneratorTool key="p" />],
  ])('%s has no accessibility violations', async (_name, ui) => {
    const { container } = withRuntime(ui);
    await expectNoAxeViolations(container);
  });

  it('word counter updates as you type and records use once', () => {
    const { onFirstUse } = withRuntime(<WordCounterTool />);
    const box = screen.getByLabelText('Your text');
    fireEvent.change(box, { target: { value: 'One two three.' } });
    fireEvent.change(box, { target: { value: 'One two three four.' } });
    expect(screen.getByText('Words').nextElementSibling).toHaveTextContent('4');
    expect(onFirstUse).toHaveBeenCalledTimes(1);
  });

  it('JSON formatter shows the error location in the field', () => {
    withRuntime(<JsonFormatterTool />);
    fireEvent.change(screen.getByLabelText('JSON input'), { target: { value: '{"a": 1,}' } });
    fireEvent.click(screen.getByRole('button', { name: 'Format' }));
    const input = screen.getByLabelText('JSON input');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription(/Trailing comma.*line 1, column 9/);
  });

  it('unit converter converts and explains bad input', () => {
    withRuntime(<UnitConverterTool />);
    fireEvent.change(screen.getByLabelText('Value'), { target: { value: '10' } });
    expect(screen.getByText('6.213711922')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Value'), { target: { value: 'ten' } });
    expect(screen.getByLabelText('Value')).toHaveAccessibleDescription('Enter a number.');
  });

  it('password generator disables output when no character type is chosen', () => {
    withRuntime(<PasswordGeneratorTool />);
    expect(screen.getByLabelText('Generated password').textContent).toHaveLength(20);
    for (const name of [/Lowercase/, /Uppercase/, /Numbers/, /Symbols/]) {
      fireEvent.click(screen.getByLabelText(name));
    }
    expect(screen.getByLabelText('Generated password')).toHaveTextContent(
      'Choose at least one character type.',
    );
    expect(screen.getByRole('button', { name: /New password/ })).toBeDisabled();
  });
});

describe('shared tool UI', () => {
  it('file picker, file list and privacy badge are accessible', async () => {
    const files = [
      new File(['a'], 'a.pdf', { type: 'application/pdf' }),
      new File(['bb'], 'b.pdf', { type: 'application/pdf' }),
    ];
    const { container } = render(
      <main>
        <PrivacyBadge handlesFiles />
        <FileDrop accept=".pdf" multiple label="Choose PDFs" hint="Up to 2" onFiles={() => {}} />
        <FileList files={files} onChange={() => {}} reorderable />
      </main>,
    );
    expect(screen.getByLabelText(/Choose PDFs/)).toHaveAttribute('type', 'file');
    expect(screen.getByText(/files never uploaded/)).toBeInTheDocument();
    await expectNoAxeViolations(container);
  });

  it('file list reorders with buttons, not only drag and drop', () => {
    const files = [new File(['a'], 'a.pdf'), new File(['b'], 'b.pdf')];
    const onChange = vi.fn();
    render(<FileList files={files} onChange={onChange} reorderable />);
    expect(screen.getByRole('button', { name: 'Move a.pdf up' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Move a.pdf down' }));
    expect(onChange.mock.calls[0]?.[0].map((f: File) => f.name)).toEqual(['b.pdf', 'a.pdf']);
    fireEvent.click(screen.getByRole('button', { name: 'Remove b.pdf' }));
    expect(onChange.mock.calls[1]?.[0].map((f: File) => f.name)).toEqual(['a.pdf']);
  });
});
