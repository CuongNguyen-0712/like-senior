import { writeFileSync } from 'node:fs';
import { openDb } from '../src/db.js';
import { dumpSchema, migrateUp } from '../src/migrate.js';

const db = openDb();
migrateUp(db);
writeFileSync(new URL('../schema.sql', import.meta.url), dumpSchema(db));
console.log('schema.sql updated');
