import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { FactList } from './FactList';

describe('FactList', () => {
  it('renders each label with its value as a definition list', () => {
    render(
      <FactList
        ariaLabel="Loan terms"
        facts={[
          { label: 'Principal', value: '500 CR' },
          { label: 'Total owed', value: '600 CR' },
        ]}
      />
    );
    const list = screen.getByLabelText('Loan terms');
    expect(within(list).getByText('Principal')).toBeInTheDocument();
    expect(within(list).getByText('600 CR')).toBeInTheDocument();
  });

  it('colours a toned value and rules off an emphasised total', () => {
    render(
      <FactList
        facts={[
          { label: 'Cash after', value: '-5 CR', tone: 'danger' },
          { label: 'Net worth', value: '10 CR', emphasis: true },
        ]}
      />
    );
    expect(screen.getByText('-5 CR')).toHaveClass('text-danger');
    expect(screen.getByText('Net worth').parentElement).toHaveClass('border-t');
  });
});
