import { render, screen } from '@testing-library/react';
import { expectNoAxeViolations } from '@/test/axe';
import { Badge } from './badge';
import { Button, ButtonLink } from './button';
import { Readout } from './readout';
import { RegisterMark } from './register-mark';

describe('UI primitives', () => {
  it('Button defaults to type="button" so it never submits forms by accident', () => {
    render(<Button>Save</Button>);
    expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('type', 'button');
  });

  it('ButtonLink renders a real link', () => {
    render(<ButtonLink href="/pricing">Pricing</ButtonLink>);
    expect(screen.getByRole('link', { name: 'Pricing' })).toHaveAttribute('href', '/pricing');
  });

  it('RegisterMark is hidden from assistive tech unless titled', () => {
    const { container, rerender } = render(<RegisterMark />);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    rerender(<RegisterMark title="OMNIX" />);
    expect(screen.getByRole('img', { name: 'OMNIX' })).toBeInTheDocument();
  });

  it('has no accessibility violations', async () => {
    const { container } = render(
      <main>
        <Button>Primary</Button>
        <Button variant="secondary" disabled>
          Disabled
        </Button>
        <Badge tone="accent">New</Badge>
        <dl>
          <Readout label="Credits" value="600" />
        </dl>
      </main>,
    );
    await expectNoAxeViolations(container);
  });
});
