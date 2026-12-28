// Prints the version of the checked-out commit (npm run version:current).
import { currentVersion } from './derivedVersion.mjs';

try {
  process.stdout.write(`${currentVersion()}\n`);
} catch (error) {
  process.stderr.write(`version:current: ${error instanceof Error ? error.message : error}\n`);
  process.exit(1);
}
