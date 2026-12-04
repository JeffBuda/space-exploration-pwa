import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Screen } from './Screen';

describe('Screen shell', () => {
  it('titles the HUD from hudTitle and shows the location beside it', () => {
    render(
      <Screen hudTitle="Landing Approach" systemName="Sol" credits={42} energy={7}>
        <p>content</p>
      </Screen>
    );
    const hud = screen.getByTestId('top-hud-bar');
    expect(hud).toHaveTextContent('Landing Approach');
    expect(hud).toHaveTextContent('Sol');
    expect(hud).toHaveTextContent('42');
    expect(screen.getByText('content')).toBeInTheDocument();
  });

  it('falls back to the system name as the title and hides the HUD when asked', () => {
    const { rerender } = render(
      <Screen systemName="Sol">
        <p>content</p>
      </Screen>
    );
    expect(screen.getByTestId('top-hud-bar')).toHaveTextContent('Sol');
    rerender(
      <Screen showStatusBar={false}>
        <p>content</p>
      </Screen>
    );
    expect(screen.queryByTestId('top-hud-bar')).not.toBeInTheDocument();
  });

  it('renders the action dock directly above the bottom drawer, only when provided', () => {
    const { rerender } = render(
      <Screen actionDock={<button type="button">Go</button>}>
        <p>content</p>
      </Screen>
    );
    const dock = screen.getByTestId('screen-action-dock');
    const drawer = screen.getByTestId('bottom-drawer');
    expect(dock).toContainElement(screen.getByRole('button', { name: 'Go' }));
    expect(dock.nextElementSibling).toBe(drawer);
    rerender(
      <Screen>
        <p>content</p>
      </Screen>
    );
    expect(screen.queryByTestId('screen-action-dock')).not.toBeInTheDocument();
  });

  it('hides the middle content when the drawer is fullscreen', () => {
    render(
      <Screen drawerState="fullscreen">
        <p>content</p>
      </Screen>
    );
    expect(screen.queryByText('content')).not.toBeInTheDocument();
    expect(screen.getByTestId('bottom-drawer')).toBeInTheDocument();
  });

  it('opening the drawer notifies the shell and hands the viewport to the drawer', async () => {
    const onDrawerStateChange = vi.fn();
    render(
      <Screen onDrawerStateChange={onDrawerStateChange}>
        <p>content</p>
      </Screen>
    );
    await userEvent.click(screen.getByRole('button', { name: 'Expand drawer, Nav tab' }));
    expect(onDrawerStateChange).toHaveBeenCalledTimes(1);
    expect(onDrawerStateChange).toHaveBeenCalledWith('fullscreen');
    expect(screen.queryByText('content')).not.toBeInTheDocument();
  });
});
