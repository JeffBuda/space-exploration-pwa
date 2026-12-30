import { describe, expect, it } from 'vitest';
import { speechChunksFor, speechTextFor, spokenReplyText, SPOKEN_CARD_ROWS } from './speechText';

describe('speechTextFor', () => {
  it('drops the bold markers StarBot puts around a proposal', () => {
    expect(speechTextFor('I understood: **Take off**. Proceed?')).toBe(
      'I understood: Take off. Proceed?'
    );
  });

  it.each([
    ['Pay 1,000 CR upfront.', 'Pay 1,000 credits upfront.'],
    ['It costs 1 CR.', 'It costs 1 credit.'],
    ['Paying about 48 CR/hr.', 'Paying about 48 credits per hour.'],
    ['Total: 3.1 LY.', 'Total: 3.1 light years.'],
    ['That is 1 LY away.', 'That is 1 light year away.'],
    ['You have 80 EN.', 'You have 80 energy.'],
  ])('spells the unit in %j', (written, spoken) => {
    expect(speechTextFor(written)).toBe(spoken);
  });

  it('leaves a capitalised word that is not a unit after a number alone', () => {
    expect(speechTextFor('Sector 7 EN route')).toBe('Sector 7 energy route');
    expect(speechTextFor('Pick the EN option')).toBe('Pick the EN option');
  });

  it.each([
    ['A trip of 6m.', 'A trip of 6 minutes.'],
    ['Wait 1m 40s.', 'Wait 1 minute 40 seconds.'],
    ['Back in 2h 5m.', 'Back in 2 hours 5 minutes.'],
    ['Done in 1s.', 'Done in 1 second.'],
  ])('spells the duration in %j', (written, spoken) => {
    expect(speechTextFor(written)).toBe(spoken);
  });

  it('leaves a number inside a star name alone', () => {
    expect(speechTextFor('Head to Kepler-186s now.')).toBe('Head to Kepler-186s now.');
  });

  it('reads a ratio as "of", not as a date', () => {
    expect(speechTextFor('Cargo 12/20.')).toBe('Cargo 12 of 20.');
  });

  it('turns arrows, dots and dashes into pauses and words', () => {
    expect(speechTextFor('1. Sol → Hawking · 3.1 LY · 7 EN · 3m')).toBe(
      '1. Sol to Hawking, 3.1 light years, 7 energy, 3 minutes'
    );
    expect(speechTextFor('Take off first — then fly to Europa.')).toBe(
      'Take off first, then fly to Europa.'
    );
    expect(speechTextFor('A 5–15 CR base')).toBe('A 5 to 15 credits base');
    expect(speechTextFor('Hold on…')).toBe('Hold on.');
    expect(speechTextFor('2 × 3')).toBe('2 times 3');
  });

  it('removes quote marks and emoji but keeps apostrophes', () => {
    expect(speechTextFor('Say “help” 💩 if you can’t decide.')).toBe(
      'Say help if you can’t decide.'
    );
  });

  it('pauses between lines and drops bullets', () => {
    expect(speechTextFor('Colonies:\n• Mars: 12%\n• Titan: 3%')).toBe(
      'Colonies: Mars: 12%. Titan: 3%'
    );
  });

  it('is empty for blank text', () => {
    expect(speechTextFor('  \n ')).toBe('');
  });
});

describe('speechChunksFor', () => {
  it('splits into sentences and keeps a decimal point inside its number', () => {
    expect(speechChunksFor('Mars is 1.5 AU away. Go now! Ready?')).toEqual([
      'Mars is 1.5 AU away.',
      'Go now!',
      'Ready?',
    ]);
  });

  it('has no chunks for blank text', () => {
    expect(speechChunksFor('')).toEqual([]);
  });

  it('splits a sentence that is too long for one utterance at its commas', () => {
    const clause = 'burn fourteen units of fuel across the long dark gap';
    const sentence = `First ${Array.from({ length: 9 }, () => clause).join(', ')}.`;
    const chunks = speechChunksFor(sentence);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) expect(chunk.length).toBeLessThan(260);
    expect(chunks.join(' ')).toBe(sentence);
  });

  it('keeps one long clause with no commas whole rather than cutting a word', () => {
    const sentence = `${'word '.repeat(60).trim()}.`;
    expect(speechChunksFor(sentence)).toEqual([sentence]);
  });
});

describe('spokenReplyText', () => {
  const status = {
    text: 'Ship status:',
    card: {
      title: 'Ship status',
      rows: [
        { label: 'Screen', value: 'Star System Hub' },
        { label: 'Location', value: 'Kepler-186' },
        { label: 'Credits', value: '16,573 CR' },
        { label: 'Energy', value: '100 / 100 EN' },
        { label: 'Route', value: 'None plotted' },
        { label: 'Cargo', value: 'He × 43' },
      ],
    },
  };

  it('reads the top rows of a card after its text, and leaves the rest on the screen', () => {
    expect(SPOKEN_CARD_ROWS).toBe(4);
    expect(speechTextFor(spokenReplyText(status))).toBe(
      'Ship status: Screen: Star System Hub. Location: Kepler-186. Credits: 16,573 credits. Energy: 100 of 100 energy'
    );
  });

  it('reads a short card whole', () => {
    const short = {
      text: 'Probe 1:',
      card: { title: 'Probe 1', rows: status.card.rows.slice(0, 2) },
    };
    expect(spokenReplyText(short)).toBe('Probe 1:\nScreen: Star System Hub\nLocation: Kepler-186');
  });

  it('reads a reply with no card as its text', () => {
    expect(spokenReplyText({ text: 'Docked at Sol.' })).toBe('Docked at Sol.');
  });
});

describe('a slash between two numbers', () => {
  it.each([
    ['Energy: 100 / 100 EN', 'Energy: 100 of 100 energy'],
    ['Codex: 4 / 118', 'Codex: 4 of 118'],
    ['Codex: 4/118', 'Codex: 4 of 118'],
  ])('is read as "of" in %j', (written, spoken) => {
    expect(speechTextFor(written)).toBe(spoken);
  });
});
