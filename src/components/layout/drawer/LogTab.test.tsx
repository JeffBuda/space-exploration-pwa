import React from 'react';
import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LogTab } from './LogTab';
import * as logStorage from '@/lib/logStorage';
import * as featureFlags from '@/lib/featureFlags';
import * as logFormat from './logFormat';
import type { LogEntry } from './logFormat';

// Mock dependencies
vi.mock('@/lib/logStorage');
vi.mock('@/lib/featureFlags');
vi.mock('./logFormat');

describe('LogTab', () => {
  const mockLogEntries = [
    { timestamp: Date.now() - 10000, phase: 'STAR_SYSTEM_HUB', message: 'Action: TICK' },
    { timestamp: Date.now() - 5000, phase: 'IN_TRANSIT', message: 'Action: TIME_SKIP_CLICK' },
    { timestamp: Date.now(), phase: 'SPACEPORT_WELCOME', message: 'Action: ENTER_MARKET' },
  ];

  const mockLogStorageSnapshot = {
    entries: [
      {
        timestampMs: Date.now() - 10000,
        fromPhase: 'STAR_SYSTEM_HUB',
        toPhase: 'STAR_SYSTEM_HUB',
        action: { type: 'TICK', payload: { deltaMs: 1000 } },
      },
      {
        timestampMs: Date.now() - 5000,
        fromPhase: 'STAR_SYSTEM_HUB',
        toPhase: 'IN_TRANSIT',
        action: { type: 'TIME_SKIP_CLICK', payload: { comboTier: 1 } },
      },
      {
        timestampMs: Date.now(),
        fromPhase: 'IN_TRANSIT',
        toPhase: 'SPACEPORT_WELCOME',
        action: { type: 'ARRIVE_AT_DESTINATION' },
      },
    ],
    errors: [],
    initialSnapshot: {},
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (logStorage.logStorage.getLogSnapshotSync as Mock).mockReturnValue(mockLogStorageSnapshot);
    (featureFlags.isControlEnabled as Mock).mockReturnValue(true);
    (logFormat.formatLogEntry as Mock).mockImplementation(
      (entry: {
        timestampMs: number;
        fromPhase: string;
        toPhase: string;
        action?: { type: string };
      }) =>
        `[${new Date(entry.timestampMs).toLocaleTimeString()}] ${entry.fromPhase} -> ${entry.toPhase}: ${entry.action?.type}`
    );
  });

  it('renders "Debug Log" heading', () => {
    render(<LogTab logEntries={mockLogEntries} />);
    expect(screen.getByText('Debug Log')).toBeInTheDocument();
  });

  it('renders "Log Empty" when no log entries', () => {
    render(<LogTab logEntries={[]} />);
    expect(screen.getByText('Log Empty')).toBeInTheDocument();
  });

  it('does not render Copy Logs button when logEntries is empty', () => {
    render(<LogTab logEntries={[]} />);
    expect(screen.queryByRole('button', { name: /copy logs/i })).not.toBeInTheDocument();
  });

  it('renders Copy Logs button when logEntries exist and feature flag enabled', () => {
    render(<LogTab logEntries={mockLogEntries} />);
    expect(screen.getByRole('button', { name: 'Copy Logs' })).toBeInTheDocument();
  });

  it('does not render Copy Logs button when feature flag disabled', () => {
    (featureFlags.isControlEnabled as Mock).mockReturnValue(false);
    render(<LogTab logEntries={mockLogEntries} />);
    expect(screen.queryByRole('button', { name: /copy logs/i })).not.toBeInTheDocument();
  });

  it('calls copyTextSyncSafe with formatted logs when Copy Logs clicked', async () => {
    const copySpy = vi.spyOn(logStorage, 'copyTextSyncSafe').mockImplementation(() => {});
    render(<LogTab logEntries={mockLogEntries} />);
    await userEvent.click(screen.getByRole('button', { name: 'Copy Logs' }));
    expect(logStorage.copyTextSyncSafe).toHaveBeenCalled();
    expect(logFormat.formatLogEntry).toHaveBeenCalledTimes(mockLogStorageSnapshot.entries.length);
    copySpy.mockRestore();
  });

  it('shows "Copied!" feedback when clicked', async () => {
    render(<LogTab logEntries={mockLogEntries} />);
    const button = screen.getByRole('button', { name: 'Copy Logs' });
    await userEvent.click(button);
    // Button shows "Copied!" immediately after click
    expect(button).toHaveTextContent('Copied!');
  });

  it('renders log entries in reverse chronological order', () => {
    render(<LogTab logEntries={mockLogEntries} />);
    const logItems = screen.getAllByText(/Action:/);
    // Should be reversed - newest first
    expect(logItems[0]).toHaveTextContent('Action: ENTER_MARKET');
    expect(logItems[1]).toHaveTextContent('Action: TIME_SKIP_CLICK');
    expect(logItems[2]).toHaveTextContent('Action: TICK');
  });

  it('sorts newest first by timestamp regardless of input order, without mutating the input', () => {
    const shuffled = [
      { timestamp: 2000, phase: 'A → A', message: 'Action: MIDDLE' },
      { timestamp: 3000, phase: 'A → A', message: 'Action: NEWEST' },
      { timestamp: 1000, phase: 'A → A', message: 'Action: OLDEST' },
    ];
    const snapshot = shuffled.map((entry) => ({ ...entry }));
    render(<LogTab logEntries={shuffled} />);
    const messages = screen.getAllByText(/Action:/).map((el) => el.textContent);
    expect(messages).toEqual(['Action: NEWEST', 'Action: MIDDLE', 'Action: OLDEST']);
    expect(shuffled).toEqual(snapshot);
  });

  it('keeps later-logged entries first when timestamps tie', () => {
    const tied = [
      { timestamp: 5000, phase: 'A → A', message: 'Action: FIRST' },
      { timestamp: 5000, phase: 'A → A', message: 'Action: SECOND' },
    ];
    render(<LogTab logEntries={tied} />);
    const messages = screen.getAllByText(/Action:/).map((el) => el.textContent);
    expect(messages).toEqual(['Action: SECOND', 'Action: FIRST']);
  });

  it('renders timestamp for each log entry', () => {
    render(<LogTab logEntries={mockLogEntries} />);
    const timestamps = screen.getAllByText(/\d{1,2}:\d{2}:\d{2}/);
    expect(timestamps.length).toBe(mockLogEntries.length);
  });

  it('renders phase badge for each log entry', () => {
    render(<LogTab logEntries={mockLogEntries} />);
    expect(screen.getByText('STAR_SYSTEM_HUB')).toBeInTheDocument();
    expect(screen.getByText('IN_TRANSIT')).toBeInTheDocument();
    expect(screen.getByText('SPACEPORT_WELCOME')).toBeInTheDocument();
  });

  it('applies correct styling to log entry containers', () => {
    render(<LogTab logEntries={mockLogEntries} />);
    const containers = screen.getAllByText(/Action:/).map((el) => el.closest('div'));
    containers.forEach((container) => {
      expect(container).toHaveClass('rounded-lg');
      expect(container).toHaveClass('border');
      expect(container).toHaveClass('bg-muted/30');
    });
  });

  it('uses ScrollableList with max-h-[300px]', () => {
    render(<LogTab logEntries={mockLogEntries} />);
    const scrollableList = document.querySelector(
      '[style*="max-height: 300px"], [style*="max-h-[300px]"], .max-h-\\[300px\\]'
    );
    expect(scrollableList).toBeInTheDocument();
  });
});
