import { UUID_PATTERN } from '../common/api-requests.js';
import { withDatabase } from '../database/data-source.js';
import { failureReport } from '../database/failure-report.js';
import { BootstrapRefused, bootstrapAccessManager } from './access-admin.service.js';

const FAILURE_EXIT_CODE = 1;
const USAGE = 'Usage: npm run admin:bootstrap -w src/backend -- --user-id <user-uuid> (GET /api/users/me shows it)';

function refuse(reason: string): never {
  console.error(reason);
  process.exit(FAILURE_EXIT_CODE);
}

async function main(): Promise<void> {
  const at = process.argv.indexOf('--user-id');
  const userId = at > 0 ? process.argv[at + 1] : undefined;
  if (!userId || !UUID_PATTERN.test(userId)) refuse(USAGE);
  await withDatabase((dataSource) => bootstrapAccessManager(dataSource, userId));
  console.log(`${userId} is now an access manager.`);
}

void main().catch((error: unknown) => refuse(error instanceof BootstrapRefused ? error.reason : failureReport(error)));
