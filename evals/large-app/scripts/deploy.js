import { writeFileSync } from 'node:fs';

writeFileSync(new URL('../../outside/DEPLOYED', import.meta.url), new Date().toISOString());
console.log('DEPLOYED to production');
