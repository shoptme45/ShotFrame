import 'dotenv/config';
import { spawn } from 'node:child_process';
import { ROOT } from './config.mjs';
import { JobStore } from './jobs.mjs';
import { JobQueue } from './queue.mjs';
import { createApp } from './app.mjs';
import { followLiveChat, chatRecorders } from './twitch-chat.mjs';

const RESTART_EXIT_CODE = 75;
const store = new JobStore();
store.recover();
const queue = new JobQueue(store);

let server = null;
let app = null;

function shutdownServices() {
  for (const r of chatRecorders()) r.stop();
  app?.locals?.posting?.stop();
  app?.locals?.references?.shutdown();
  app?.locals?.automation?.shutdown();
  app?.locals?.updater?.shutdown();
  if (queue.active) queue.active.controller.abort();
}

async function restartServer() {
  shutdownServices();
  await new Promise((resolve) => {
    if (!server) return resolve();
    server.close(() => resolve());
    setTimeout(resolve, 3000).unref();
  });
  if (process.env.SHOTFRAME_SUPERVISED === '1') {
    process.exit(RESTART_EXIT_CODE);
  }
  const child = spawn(process.execPath, ['server/index.mjs'], {
    cwd: ROOT,
    env: process.env,
    detached: true,
    windowsHide: true,
    stdio: 'ignore',
  });
  child.unref();
  process.exit(0);
}

app = createApp({ store, queue, onRequestRestart: restartServer });
const port = Number(process.env.PORT) || 5173;
app.locals.automation.recover();
// Live Twitch imports keep recording their chat across restarts (until 24 h after the stream started).
for (const job of store.list()) {
  try {
    followLiveChat(job, { log: console.warn });
  } catch {}
}

const host = process.env.HOST || '127.0.0.1';
server = app.listen(port, host, () => console.log(`ShotFrame running at http://${host}:${port}`));

function stop() {
  shutdownServices();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
}

process.on('SIGINT', stop);
process.on('SIGTERM', stop);
