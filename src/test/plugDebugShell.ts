import { DEBUG_SHELL } from '@/lib/debugShell';
import { plugInDebugShell } from '@/lib/debugShellSlot';

/** Tests run the chat with the debug shell already loaded, as it is after the first debug line in the app. */
plugInDebugShell(DEBUG_SHELL);
