import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
} from './dialog';

describe('Dialog', () => {
  it('renders Dialog root with children', () => {
    render(
      <Dialog open={true}>
        <DialogPortal>
          <DialogOverlay />
          <DialogContent>
            <div>Dialog Content</div>
          </DialogContent>
        </DialogPortal>
      </Dialog>
    );
    expect(screen.getByText('Dialog Content')).toBeInTheDocument();
  });

  it('renders DialogOverlay with open state classes', () => {
    render(
      <Dialog open={true}>
        <DialogPortal>
          <DialogOverlay className="test-overlay" />
          <DialogContent>
            <div>Content</div>
          </DialogContent>
        </DialogPortal>
      </Dialog>
    );
    const overlay = document.querySelector('.test-overlay');
    expect(overlay).toBeInTheDocument();
    expect(overlay).toHaveClass('fixed');
    expect(overlay).toHaveClass('inset-0');
    expect(overlay).toHaveClass('z-50');
    expect(overlay).toHaveClass('bg-black/80');
    expect(overlay).toHaveClass('data-[state=open]:animate-in');
  });

  it('renders DialogContent with default classes', () => {
    render(
      <Dialog open={true}>
        <DialogPortal>
          <DialogOverlay />
          <DialogContent>
            <div>Dialog Content</div>
          </DialogContent>
        </DialogPortal>
      </Dialog>
    );
    const content = screen.getByText('Dialog Content').closest('[role="dialog"]');
    expect(content).toBeInTheDocument();
    expect(content).toHaveClass('fixed');
    expect(content).toHaveClass('left-1/2');
    expect(content).toHaveClass('top-1/2');
    expect(content).toHaveClass('max-h-[90vh]');
    expect(content).toHaveClass('max-w-md');
    expect(content).toHaveClass('shadow-lg');
  });

  it('renders DialogHeader with flex-col layout', () => {
    render(
      <Dialog open={true}>
        <DialogPortal>
          <DialogOverlay />
          <DialogContent>
            <DialogHeader>
              <div>Header Content</div>
            </DialogHeader>
          </DialogContent>
        </DialogPortal>
      </Dialog>
    );
    expect(screen.getByText('Header Content')).toBeInTheDocument();
    const header = screen.getByText('Header Content').closest('.flex.flex-col');
    expect(header).toBeInTheDocument();
    expect(header).toHaveClass('space-y-1.5');
  });

  it('renders DialogFooter with flex-col-reverse layout', () => {
    render(
      <Dialog open={true}>
        <DialogPortal>
          <DialogOverlay />
          <DialogContent>
            <DialogFooter>
              <button>Action</button>
            </DialogFooter>
          </DialogContent>
        </DialogPortal>
      </Dialog>
    );
    expect(screen.getByRole('button', { name: 'Action' })).toBeInTheDocument();
    const footer = screen.getByRole('button', { name: 'Action' }).closest('.flex.flex-col-reverse');
    expect(footer).toBeInTheDocument();
    expect(footer).toHaveClass('sm:flex-row');
    expect(footer).toHaveClass('sm:justify-end');
  });

  it('renders DialogTitle with correct styling', () => {
    render(
      <Dialog open={true}>
        <DialogPortal>
          <DialogOverlay />
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Dialog Title</DialogTitle>
            </DialogHeader>
          </DialogContent>
        </DialogPortal>
      </Dialog>
    );
    const title = screen.getByText('Dialog Title');
    expect(title).toHaveClass('text-lg');
    expect(title).toHaveClass('font-semibold');
    expect(title).toHaveClass('leading-none');
    expect(title).toHaveClass('tracking-tight');
  });

  it('renders DialogDescription with correct styling', () => {
    render(
      <Dialog open={true}>
        <DialogPortal>
          <DialogOverlay />
          <DialogContent>
            <DialogHeader>
              <DialogDescription>Dialog Description</DialogDescription>
            </DialogHeader>
          </DialogContent>
        </DialogPortal>
      </Dialog>
    );
    const description = screen.getByText('Dialog Description');
    expect(description).toHaveClass('text-sm');
    expect(description).toHaveClass('text-muted-foreground');
  });

  it('DialogClose component renders with X icon and sr-only label', () => {
    render(
      <Dialog open={true}>
        <DialogPortal>
          <DialogOverlay />
          <DialogContent>
            <DialogClose>
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
              <span className="sr-only">Close</span>
            </DialogClose>
          </DialogContent>
        </DialogPortal>
      </Dialog>
    );
    // The DialogClose renders a button with the X icon and sr-only label
    const closeButtons = screen.getAllByRole('button', { name: /close/i });
    // Should have at least 2 close buttons (one from DialogContent, one from DialogClose)
    expect(closeButtons.length).toBeGreaterThanOrEqual(2);
    // The custom DialogClose should have the X icon
    const customClose = closeButtons.find((btn) => btn.querySelector('svg path[d*="M18 6L6 18"]'));
    expect(customClose).toBeInTheDocument();
  });

  it('DialogContent includes DialogPrimitive.Close button', () => {
    render(
      <Dialog open={true}>
        <DialogPortal>
          <DialogOverlay />
          <DialogContent>
            <div>Content</div>
          </DialogContent>
        </DialogPortal>
      </Dialog>
    );
    // The DialogContent includes a DialogPrimitive.Close button
    const closeButton = screen.getByRole('button', { name: /close/i });
    expect(closeButton).toBeInTheDocument();
    expect(closeButton).toHaveClass('absolute');
    expect(closeButton).toHaveClass('right-4');
    expect(closeButton).toHaveClass('top-4');
  });

  it('applies custom className to DialogOverlay', () => {
    render(
      <Dialog open={true}>
        <DialogPortal>
          <DialogOverlay className="custom-overlay" />
          <DialogContent>
            <div>Content</div>
          </DialogContent>
        </DialogPortal>
      </Dialog>
    );
    const overlay = document.querySelector('.custom-overlay');
    expect(overlay).toBeInTheDocument();
  });

  it('applies custom className to DialogContent', () => {
    render(
      <Dialog open={true}>
        <DialogPortal>
          <DialogOverlay />
          <DialogContent className="custom-content">
            <div>Content</div>
          </DialogContent>
        </DialogPortal>
      </Dialog>
    );
    const content = screen.getByText('Content').closest('.custom-content');
    expect(content).toBeInTheDocument();
  });

  it('applies custom className to DialogHeader', () => {
    render(
      <Dialog open={true}>
        <DialogPortal>
          <DialogOverlay />
          <DialogContent>
            <DialogHeader className="custom-header">
              <div>Header</div>
            </DialogHeader>
          </DialogContent>
        </DialogPortal>
      </Dialog>
    );
    const header = screen.getByText('Header').closest('.custom-header');
    expect(header).toBeInTheDocument();
  });

  it('applies custom className to DialogFooter', () => {
    render(
      <Dialog open={true}>
        <DialogPortal>
          <DialogOverlay />
          <DialogContent>
            <DialogFooter className="custom-footer">
              <button>Action</button>
            </DialogFooter>
          </DialogContent>
        </DialogPortal>
      </Dialog>
    );
    const footer = screen.getByRole('button', { name: 'Action' }).closest('.custom-footer');
    expect(footer).toBeInTheDocument();
  });

  it('applies custom className to DialogTitle', () => {
    render(
      <Dialog open={true}>
        <DialogPortal>
          <DialogOverlay />
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="custom-title">Title</DialogTitle>
            </DialogHeader>
          </DialogContent>
        </DialogPortal>
      </Dialog>
    );
    const title = screen.getByText('Title');
    expect(title).toHaveClass('custom-title');
  });

  it('applies custom className to DialogDescription', () => {
    render(
      <Dialog open={true}>
        <DialogPortal>
          <DialogOverlay />
          <DialogContent>
            <DialogHeader>
              <DialogDescription className="custom-desc">Description</DialogDescription>
            </DialogHeader>
          </DialogContent>
        </DialogPortal>
      </Dialog>
    );
    const description = screen.getByText('Description');
    expect(description).toHaveClass('custom-desc');
  });

  it('DialogOverlay has data-state animation classes', () => {
    render(
      <Dialog open={true}>
        <DialogPortal>
          <DialogOverlay />
          <DialogContent>
            <div>Content</div>
          </DialogContent>
        </DialogPortal>
      </Dialog>
    );
    const overlay = document.querySelector('[class*="bg-black/80"]');
    expect(overlay).toHaveClass('data-[state=open]:animate-in');
    expect(overlay).toHaveClass('data-[state=closed]:animate-out');
    expect(overlay).toHaveClass('data-[state=closed]:fade-out-0');
    expect(overlay).toHaveClass('data-[state=open]:fade-in-0');
  });

  it('DialogContent has duration-200 and rounded classes', () => {
    render(
      <Dialog open={true}>
        <DialogPortal>
          <DialogOverlay />
          <DialogContent>
            <div>Content</div>
          </DialogContent>
        </DialogPortal>
      </Dialog>
    );
    const content = screen.getByText('Content').closest('[role="dialog"]');
    expect(content).toHaveClass('duration-200');
    expect(content).toHaveClass('sm:rounded-lg');
    expect(content).toHaveClass('overscroll-contain');
  });
});
