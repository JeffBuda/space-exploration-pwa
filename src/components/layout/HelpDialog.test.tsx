import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ActionButton } from '@/components/elements/ActionButton';
import { HelpDialog, type HelpTutorialAck } from './HelpDialog';

const CHECK = 'I understand this screen';
const body = <p>Read the screen.</p>;

function tutorialFor(understood: boolean, onUnderstoodChange = vi.fn()): HelpTutorialAck {
  return { understood, onUnderstoodChange };
}

describe('HelpDialog', () => {
  it('offers only OK when there is no tutorial, and OK closes it', async () => {
    const onOpenChange = vi.fn();
    render(
      <HelpDialog open title="Star System" onOpenChange={onOpenChange}>
        {body}
      </HelpDialog>
    );
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('saves a ticked check through OK, then closes', async () => {
    const tutorial = tutorialFor(false);
    const onOpenChange = vi.fn();
    render(
      <HelpDialog open title="Star System" onOpenChange={onOpenChange} tutorial={tutorial}>
        {body}
      </HelpDialog>
    );
    await userEvent.click(screen.getByRole('checkbox', { name: CHECK }));
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(tutorial.onUnderstoodChange).toHaveBeenCalledWith(true);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('closes through OK without saving when the check is left as it was', async () => {
    const tutorial = tutorialFor(false);
    render(
      <HelpDialog open title="Star System" onOpenChange={vi.fn()} tutorial={tutorial}>
        {body}
      </HelpDialog>
    );
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(tutorial.onUnderstoodChange).not.toHaveBeenCalled();
  });

  it('clears an understood screen when its check is unticked and OK is pressed', async () => {
    const tutorial = tutorialFor(true);
    render(
      <HelpDialog open title="Star System" onOpenChange={vi.fn()} tutorial={tutorial}>
        {body}
      </HelpDialog>
    );
    expect(screen.getByRole('checkbox', { name: CHECK })).toBeChecked();
    await userEvent.click(screen.getByRole('checkbox', { name: CHECK }));
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(tutorial.onUnderstoodChange).toHaveBeenCalledWith(false);
  });

  it('starts the check from the saved value each time it opens, not from an unsaved tick', async () => {
    const tutorial = tutorialFor(false);
    function Harness() {
      const [open, setOpen] = useState(true);
      return (
        <>
          <ActionButton variant="outline" onClick={() => setOpen(true)}>
            Reopen
          </ActionButton>
          <HelpDialog open={open} onOpenChange={setOpen} title="Star System" tutorial={tutorial}>
            {body}
          </HelpDialog>
        </>
      );
    }
    render(<Harness />);
    await userEvent.click(screen.getByRole('checkbox', { name: CHECK }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Reopen' }));
    expect(screen.getByRole('checkbox', { name: CHECK })).not.toBeChecked();
    expect(tutorial.onUnderstoodChange).not.toHaveBeenCalled();
  });
});
