export interface NoteDoc {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly createdAtMs: number;
  readonly updatedAtMs: number;
  readonly sourceBotId?: string;
  readonly hasFaultDump?: boolean;
}

export interface FaultDumpPayload {
  readonly line: number;
  readonly trace: string;
  readonly memorySnapshot: unknown;
  readonly capturedAtMs: number;
}

export interface NoteDocPatch {
  readonly title?: string;
  readonly body?: string;
}
