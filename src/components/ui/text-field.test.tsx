import { render, screen } from '@testing-library/react';
import { expectNoAxeViolations } from '@/test/axe';
import { TextField } from './text-field';

describe('TextField', () => {
  it('links label, description and error to the input', () => {
    render(<TextField label="Password" name="p" description="10+ characters" error="Too short" />);
    const input = screen.getByLabelText('Password');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('10+ characters Too short');
  });

  it('has no accessibility violations', async () => {
    const { container } = render(<TextField label="Email" name="email" type="email" />);
    await expectNoAxeViolations(container);
  });
});
