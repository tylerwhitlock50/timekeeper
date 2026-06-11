// Standalone runner: `npm run migrate`
import '../env.js';
const { migrate } = await import('./migrate.js');
const { pool } = await import('./pool.js');

await migrate();
await pool.end();
console.log('migrations up to date');
