import { describe, expect, it } from 'vitest';
import { fakeIndexedDb } from '@/test/fakeIndexedDb';
import { createCopilotPrefsStore } from './copilotPrefsStore';

describe('createCopilotPrefsStore', () => {
  it('asks for confirmation until the player turns it off', async () => {
    expect(await createCopilotPrefsStore(fakeIndexedDb()).readConfirmations()).toBe(true);
  });

  it('remembers that confirmations were turned off, and on again', async () => {
    const store = createCopilotPrefsStore(fakeIndexedDb());
    await store.saveConfirmations(false);
    expect(await store.readConfirmations()).toBe(false);
    await store.saveConfirmations(true);
    expect(await store.readConfirmations()).toBe(true);
  });

  it('keeps nothing, and reads the default, without IndexedDB', async () => {
    const store = createCopilotPrefsStore(undefined);
    await store.saveConfirmations(false);
    expect(await store.readConfirmations()).toBe(true);
  });
});
