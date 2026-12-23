import { loadConfig } from '../src/config.js';
import { openDb } from '../src/db.js';
import { migrateDown, migrateUp } from '../src/migrate.js';

const db = openDb(loadConfig().dbFile);
if (process.argv[2] === 'down') console.log(`reverted: ${migrateDown(db) ?? 'nothing'}`);
else console.log(`applied: ${migrateUp(db).join(', ') || 'nothing'}`);
