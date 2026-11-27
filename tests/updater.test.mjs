import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AppUpdater } from '../server/updater.mjs';
import { loadAppSettings, saveAppSettings } from '../server/app-settings.mjs';
import { JobStore } from '../server/jobs.mjs';
import { JobQueue } from '../server/queue.mjs';
import { createApp } from '../server/app.mjs';

function makeFakeRepoRoot(root) {
  fs.mkdirSync(path.join(root, '.git'), { recursive: true });
  fs.mkdirSync(path.join(root, 'web', 'dist'), { recursive: true });
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'shotframe', version: '0.3.0' }));
  fs.writeFileSync(path.join(root, 'web', 'dist', 'index.html'), '<!doctype html>');
}

test('updater settings persist safely alongside defaultSaveDir and validate inputs', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-upset-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const customSave = path.join(root, 'clips-out');
  saveAppSettings(root, { defaultSaveDir: customSave });
  saveAppSettings(root, {
    updater: {
      autoUpdate: true,
      autoCheckIntervalMinutes: 15,
      updateRemote: 'upstream',
      updateBranch: 'main',
    },
  });

  const loaded = loadAppSettings(root);
  assert.equal(loaded.defaultSaveDir, customSave);
  assert.equal(loaded.updater.autoUpdate, true);
  assert.equal(loaded.updater.autoCheckIntervalMinutes, 15);
  assert.equal(loaded.updater.updateRemote, 'upstream');
  assert.equal(loaded.updater.updateBranch, 'main');

  assert.throws(() => saveAppSettings(root, { updater: { autoCheckIntervalMinutes: 1 } }), /5 and 1440/);
  assert.throws(() => saveAppSettings(root, { updater: { updateBranch: '--exec=bad' } }), /invalid/i);
});

test('AppUpdater checks updates, guards busy work, and live-reloads frontend-only pulls', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-up-fe-'));
  const storeRoot = path.join(root, 'work');
  fs.mkdirSync(storeRoot, { recursive: true });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  makeFakeRepoRoot(root);

  let busyReason = 'Active clip processing';
  let behindCount = 2;
  let headSha = '1111111111111111111111111111111111111111';
  let dirty = true;
  let restarts = 0;
  const calls = [];

  const exec = async (cmd, args) => {
    calls.push([cmd, ...args]);
    if (cmd === 'git') {
      if (args[0] === 'rev-parse' && args[1] === '--abbrev-ref' && args[2] === 'HEAD') return { stdout: 'master\n' };
      if (args[0] === 'rev-parse' && args[1] === 'HEAD') return { stdout: `${headSha}\n` };
      if (args[0] === 'rev-parse' && args[1] === '--short') return { stdout: `${headSha.slice(0, 7)}\n` };
      if (args[0] === 'log' && args[1] === '-1' && args[2]?.includes('%s%n%cI')) return { stdout: 'feat: initial\n2026-11-27T00:00:00Z\n' };
      if (args[0] === 'status') return { stdout: dirty ? ' M web/src/App.tsx\n' : '' };
      if (args[0] === 'remote') return { stdout: 'https://github.com/example/open-clip-editor.git\n' };
      if (args[0] === 'rev-parse' && args[1] === '--abbrev-ref' && args[2] === '@{u}') return { stdout: 'origin/master\n' };
      if (args[0] === 'rev-parse' && args[1] === '--verify') return { stdout: '2222222222\n' };
      if (args[0] === 'rev-list') return { stdout: `0\t${behindCount}\n` };
      if (args[0] === 'log' && args[1] === '-1') return { stdout: 'fix: frontend polish\n' };
      if (args[0] === 'log') return { stdout: '2222222\tfix: ui spacing\t2m ago\n' };
      if (args[0] === 'fetch') return { stdout: '' };
      if (args[0] === 'stash' && args[1] === 'push') {
        dirty = false;
        return { stdout: 'Saved working directory' };
      }
      if (args[0] === 'merge' && args[1] === '--ff-only') {
        headSha = '2222222222222222222222222222222222222222';
        behindCount = 0;
        return { stdout: 'Fast-forward' };
      }
      if (args[0] === 'stash' && args[1] === 'pop') {
        dirty = true;
        return { stdout: 'Dropped refs/stash@{0}' };
      }
      if (args[0] === 'diff') return { stdout: 'web/src/App.tsx\n' };
    }
    return { stdout: 'ok\n' };
  };

  const updater = new AppUpdater({
    root,
    storeRoot,
    exec,
    getBusyReason: () => busyReason,
    onRequestRestart: () => { restarts++; },
    autoSchedule: false,
  });
  t.after(() => updater.shutdown());

  let reloadEvents = 0;
  updater.on('reload', () => { reloadEvents++; });

  const checked = await updater.check();
  assert.equal(checked.updateAvailable, true);
  assert.equal(checked.repo.behind, 2);
  assert.equal(checked.repo.pendingCommits.length, 1);

  await assert.rejects(() => updater.apply({ mode: 'pull' }), /Waiting for active work/);
  assert.equal(updater.status().deferredApply, true);

  busyReason = '';
  const applied = await updater.apply({ mode: 'pull' });
  assert.equal(applied.pulled, true);
  assert.equal(applied.reloaded, true);
  assert.equal(applied.restarted, false);
  assert.equal(reloadEvents, 1);
  assert.equal(restarts, 0);
  assert.ok(calls.some((c) => c[0] === 'git' && c[1] === 'stash' && c[2] === 'push'));
  assert.ok(calls.some((c) => c[0] === 'git' && c[1] === 'stash' && c[2] === 'pop'));
  assert.ok(calls.some((c) => c[1] === 'run' && c[2] === 'build'));
});

test('AppUpdater requests server restart when server files change and routes expose updater API', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-up-be-'));
  const jobsRoot = path.join(root, 'jobs');
  fs.mkdirSync(jobsRoot, { recursive: true });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  makeFakeRepoRoot(root);

  let restarts = 0;
  let headSha = 'aaaaaaa';
  let behindCount = 1;
  const exec = async (cmd, args) => {
    if (cmd === 'git') {
      if (args[0] === 'rev-parse' && args[1] === '--abbrev-ref' && args[2] === 'HEAD') return { stdout: 'master\n' };
      if (args[0] === 'rev-parse' && args[1] === 'HEAD') return { stdout: `${headSha}\n` };
      if (args[0] === 'rev-parse' && args[1] === '--short') return { stdout: `${headSha}\n` };
      if (args[0] === 'log' && args[1] === '-1' && args[2]?.includes('%s%n%cI')) return { stdout: 'init\n2026-11-27T00:00:00Z\n' };
      if (args[0] === 'status') return { stdout: '' };
      if (args[0] === 'remote') return { stdout: 'https://github.com/example/open-clip-editor.git\n' };
      if (args[0] === 'rev-parse' && args[1] === '--abbrev-ref' && args[2] === '@{u}') return { stdout: 'origin/master\n' };
      if (args[0] === 'rev-parse' && args[1] === '--verify') return { stdout: 'bbbbbbb\n' };
      if (args[0] === 'rev-list') return { stdout: `0\t${behindCount}\n` };
      if (args[0] === 'log' && args[1] === '-1') return { stdout: 'feat: server update\n' };
      if (args[0] === 'log') return { stdout: 'bbbbbbb\tfeat: server update\t1m ago\n' };
      if (args[0] === 'merge') {
        headSha = 'bbbbbbb';
        behindCount = 0;
        return { stdout: 'Fast-forward\n' };
      }
      if (args[0] === 'diff') return { stdout: 'server/app.mjs\n' };
    }
    return { stdout: '' };
  };

  const updater = new AppUpdater({
    root,
    storeRoot: jobsRoot,
    exec,
    onRequestRestart: () => { restarts++; },
    autoSchedule: false,
  });

  const store = new JobStore(jobsRoot);
  const queue = new JobQueue(store);
  const app = createApp({ store, queue, cacheRoot: path.join(root, 'cache'), updater });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  t.after(() => {
    app.locals.posting.stop();
    app.locals.automation.shutdown();
    updater.shutdown();
    server.close();
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const health = await fetch(`${baseUrl}/api/health`).then((r) => r.json());
  assert.ok(health.bootId);
  assert.equal(health.features.updater, true);

  const settingsRes = await fetch(`${baseUrl}/api/updater/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ autoUpdate: true, autoCheckIntervalMinutes: 15 }),
  });
  assert.equal(settingsRes.status, 200);
  const settingsJson = await settingsRes.json();
  assert.equal(settingsJson.autoUpdate, true);

  const applyRes = await fetch(`${baseUrl}/api/updater/apply`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode: 'pull' }),
  });
  assert.equal(applyRes.status, 200);
  const applyJson = await applyRes.json();
  assert.equal(applyJson.restarted, true);
  assert.equal(applyJson.state, 'restarting');

  await new Promise((r) => setTimeout(r, 550));
  assert.equal(restarts, 1);
});
