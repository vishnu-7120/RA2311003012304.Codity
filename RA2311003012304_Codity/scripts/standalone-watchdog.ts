/**
 * Persistent watchdog for the FlowForge standalone server.
 * Restarts the standalone server if it exits for any reason.
 */

import { file } from 'bun';

const STANDALONE_DIR = '/home/z/my-project/.next/standalone';
const LOG_FILE = '/home/z/my-project/dev.log';
const RESTART_LOG = '/tmp/ff-restarts.log';

const env = {
  NODE_ENV: 'production',
  DATABASE_URL: 'file:/home/z/my-project/db/custom.db',
  ENABLE_BACKGROUND_TASKS: '1',
  HOSTNAME: '0.0.0.0',
  PORT: '3000',
  ...process.env,
};

async function appendLog(path: string, line: string) {
  try {
    const f = file(path);
    const existing = await f.exists() ? await f.text() : '';
    await file(path, existing + line + '\n').writer().flush();
  } catch {
    // ignore
  }
}

async function startServer() {
  const ts = new Date().toISOString();
  await appendLog(RESTART_LOG, `[${ts}] Starting standalone server...`);
  console.log(`[watchdog] Starting standalone server...`);

  const logFile = file(LOG_FILE);
  const writer = logFile.writer({ create: true, append: true });

  const proc = Bun.spawn({
    cmd: ['bun', 'server.js'],
    cwd: STANDALONE_DIR,
    env,
    stdout: 'pipe',
    stderr: 'pipe',
  });

  // Stream output to log (fire and forget)
  (async () => {
    try {
      const reader = proc.stdout.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) await writer.write(value);
      }
    } catch (e) { /* ignore */ }
  })();
  (async () => {
    try {
      const reader = proc.stderr.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) await writer.write(value);
      }
    } catch (e) { /* ignore */ }
  })();

  const exitCode = await proc.exited;
  await writer.flush();
  const ts2 = new Date().toISOString();
  await appendLog(RESTART_LOG, `[${ts2}] Standalone exited with code ${exitCode}, restarting in 3s...`);
  console.log(`[watchdog] Server exited with code ${exitCode}, restarting in 3s...`);
  return exitCode;
}

async function main() {
  console.log('[watchdog] Starting FlowForge standalone watchdog...');
  while (true) {
    try {
      await startServer();
    } catch (e) {
      console.error('[watchdog] startServer threw:', e);
      await appendLog(RESTART_LOG, `[${new Date().toISOString()}] startServer error: ${e}`);
    }
    await Bun.sleep(3000);
  }
}

main();
