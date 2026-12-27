/**
 * E2E server entry: runs the game server (serving the built client) on a
 * dedicated port with a throwaway database.
 */
process.env.PORT = '3099';
process.env.DB_PATH = 'e2e/.tmp/e2e.sqlite';
const { ipLimiter } = await import('../server/src/index.js');
// E2E drives many joins from localhost (one IP); lift the per-IP join budget
// well above the production default so the suite never trips the limiter.
ipLimiter.limit = 1000;
