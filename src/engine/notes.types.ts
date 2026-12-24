export interface NoteDoc {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly createdAtMs: number;
  readonly updatedAtMs: number;
  readonly sourceBotId?: string;
  readonly hasFaultDump?: boolean;
}

export interface NoteDocPatch {
  readonly title?: string;
  readonly body?: string;
}
