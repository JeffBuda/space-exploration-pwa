export type PaneId =
  'editor' | 'scriptView' | 'engineTruth' | 'check' | 'console' | 'memory' | 'log' | 'reference';

export interface PaneHelp {
  readonly title: string;
  readonly what: string;
  readonly how: string;
  readonly why: string;
}

export const PANE_HELP: Readonly<Record<PaneId, PaneHelp>> = Object.freeze({
  editor: {
    title: 'Script editor',
    what: 'Where you write the Python that flies your ship. Each open script is a tab above it. The text is checked as you type, and mistakes are underlined.',
    how: 'Type your script, then use Check to validate it, Trial run to see what it would do without changing the game, or Step to run it once for real against the test game. Press Ctrl+S (Cmd+S on a Mac) or Save to keep your changes. The dot on a tab means it has unsaved changes.',
    why: 'You can try an idea in seconds against a safe copy of the game, and fix it before it ever flies your real ship.',
  },
  scriptView: {
    title: 'What the script sees',
    what: 'The exact information your script receives each time it runs: your ship, the system you are in, and only the part of the map you have discovered.',
    how: 'Read it to learn what you can use in your code, and to check that a value is what you expect before you write an if-statement around it. It updates after every Step.',
    why: 'A script can only act on what it can see. Comparing this pane with Engine truth shows you why a script made a choice, or why it could not.',
  },
  engineTruth: {
    title: 'Engine truth',
    what: 'The full state of the test game, including things your script is not allowed to see, such as the whole universe and every system id.',
    how: 'Use it as a reference while you design: it shows where things really are, how much time has passed, and what the engine will do next. It is read-only.',
    why: 'When the script behaves oddly, the truth here tells you whether the script is wrong or it was simply missing information.',
  },
  check: {
    title: 'Check',
    what: 'The list of problems found in the open script: syntax mistakes, unsupported features, and names that are not imported.',
    how: 'Each line gives the line and column of the problem and a link to the rule. Fix them in the editor; the list refreshes as you type, and Check forces a refresh.',
    why: 'A script with problems will not run in the game. Catching them here is faster than discovering them when the ship is in flight.',
  },
  console: {
    title: 'Console',
    what: 'The result of the last Trial run or Step: the command the script chose, the game actions it planned, how many instructions it used, and any print output or fault.',
    how: 'Run a Trial run to preview without changing the game, or a Step to apply the result. If the script faults, read the message and call stack, and use Copy dump to share it.',
    why: 'This is how you see what your script actually did, not what you meant it to do, and how much of its instruction budget it spent.',
  },
  memory: {
    title: 'Memory',
    what: 'The notes your script saved with notes.write. They survive from one run to the next, like a notebook.',
    how: 'After a Trial run it shows what memory would hold afterwards (marked Trial preview). After a Step it shows what the script really stored.',
    why: 'Scripts that act over many turns rely on memory to remember what they were doing. Watching it change is the quickest way to debug that.',
  },
  log: {
    title: 'Game log',
    what: 'The same Log as Comms in the game: travel, mining, trading, exploration, probes and AutoPylot events from the test game, stamped with simulated time.',
    how: 'Pick a type in the filter to narrow it down, and use Copy to take the visible lines with you. New lines appear after each Step. Pick PythonVM to see the last five Trial runs and Steps, and press Show on one to read every instruction the VM ran for it.',
    why: 'It shows the effect of each step on the game in plain words, so you can confirm that your script did what you intended, and the PythonVM runs show where its instructions went.',
  },
  reference: {
    title: 'Reference',
    what: 'A searchable guide to the commands and helpers your script can use.',
    how: 'Search for a name, read what it does and what it needs, then write it into your script.',
    why: 'You do not have to leave the IDE to look up how something works.',
  },
});
