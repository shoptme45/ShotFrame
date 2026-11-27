import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { ROOT, PYTHON, WORK, localEnv } from './config.mjs';
import { loadAppSettings, saveAppSettings } from './app-settings.mjs';

const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

/**
 * Execute an external command without ever prompting interactively on stdin.
 * Accepts injectable overrides for clean unit testing.
 */
export function execCommand(cmd, args, { cwd = ROOT, env = localEnv(), timeout = 180000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd,
      env: {
        ...env,
        GIT_TERMINAL_PROMPT: '0',
        GCM_INTERACTIVE: 'never',
        GIT_ASKPASS: '',
      },
      windowsHide: true,
      shell: process.platform === 'win32' && /\.(cmd|bat)$/i.test(cmd),
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const timer = timeout > 0
      ? setTimeout(() => {
          timedOut = true;
          child.kill('SIGTERM');
        }, timeout)
      : null;
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.on('error', (err) => {
      if (timer) clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      if (timer) clearTimeout(timer);
      if (timedOut) {
        return reject(new Error(`${cmd} timed out after ${Math.round(timeout / 1000)}s`));
      }
      if (code !== 0) {
        const detail = (stderr || stdout || `exit code ${code}`).trim();
        return reject(Object.assign(new Error(detail), { code, stdout, stderr }));
      }
      resolve({ stdout, stderr, code });
    });
  });
}

function formatGitError(err, targetRemote) {
  const msg = String(err?.message || 'Git command failed').trim();
  if (/terminal prompts disabled|Cannot prompt|Authentication failed|could not read Username/i.test(msg)) {
    return `Git CLI cannot access private remote "${targetRemote}" without credentials. Sign in once with "git fetch ${targetRemote}" in terminal, or set Git remote to "github-desktop" when pulling with GitHub Desktop.`;
  }
  return msg;
}

function readPackageVersion(rootDir) {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
    return String(pkg.version || '0.3.0');
  } catch {
    return '0.3.0';
  }
}

export class AppUpdater extends EventEmitter {
  constructor({
    root = ROOT,
    storeRoot = WORK,
    exec = execCommand,
    getBusyReason = () => '',
    onRequestRestart = null,
    autoSchedule = process.env.UPDATER_AUTO !== '0',
  } = {}) {
    super();
    this.root = root;
    this.storeRoot = storeRoot;
    this.exec = exec;
    this.getBusyReason = getBusyReason;
    this.onRequestRestart = onRequestRestart;
    this.bootId = randomUUID();
    this.reloadToken = null;
    this.state = 'idle';
    this.phase = '';
    this.error = '';
    this.lastCheckedAt = null;
    this.lastUpdatedAt = null;
    this.deferredApply = false;
    this.activePromise = null;
    this.logs = [];
    this.cachedRepo = null;
    this.timer = null;
    this.initialTimer = null;

    if (autoSchedule) {
      this.scheduleAuto();
    }
  }

  log(message) {
    const entry = { time: new Date().toISOString(), message };
    this.logs = [...this.logs, entry].slice(-40);
    return entry;
  }

  emitStatus() {
    this.emit('update', this.status());
  }

  settings() {
    return loadAppSettings(this.storeRoot).updater;
  }

  updateSettings(patch = {}) {
    const saved = saveAppSettings(this.storeRoot, { updater: patch });
    this.scheduleAuto();
    this.emitStatus();
    return saved.updater;
  }

  scheduleAuto() {
    if (this.initialTimer) {
      clearTimeout(this.initialTimer);
      this.initialTimer = null;
    }
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    const cfg = this.settings();
    if (!cfg.autoUpdate) return;

    const ms = Math.max(5, cfg.autoCheckIntervalMinutes || 30) * 60 * 1000;
    this.initialTimer = setTimeout(() => {
      this.runAutoCycle().catch(() => {});
    }, 12000);
    this.initialTimer.unref?.();

    this.timer = setInterval(() => {
      this.runAutoCycle().catch(() => {});
    }, ms);
    this.timer.unref?.();
  }

  shutdown() {
    if (this.initialTimer) {
      clearTimeout(this.initialTimer);
      this.initialTimer = null;
    }
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async inspectRepo() {
    const version = readPackageVersion(this.root);
    const gitDir = path.join(this.root, '.git');
    if (!fs.existsSync(gitDir)) {
      this.cachedRepo = {
        gitAvailable: false,
        version,
        branch: '',
        commit: '',
        shortCommit: '',
        commitMessage: '',
        commitDate: '',
        remote: '',
        remoteUrl: '',
        targetRef: '',
        dirtyCount: 0,
        dirtyFiles: [],
        ahead: 0,
        behind: 0,
        remoteCommit: '',
        remoteMessage: '',
        pendingCommits: [],
      };
      return this.cachedRepo;
    }

    const runGit = async (args) =>
      this.exec('git', args, { cwd: this.root, timeout: 10000 }).then((r) => r.stdout.trim());

    const cfg = this.settings();
    const [branch, commit, shortCommit, headLog, dirtyRaw] = await Promise.all([
      runGit(['rev-parse', '--abbrev-ref', 'HEAD']).catch(() => ''),
      runGit(['rev-parse', 'HEAD']).catch(() => ''),
      runGit(['rev-parse', '--short', 'HEAD']).catch(() => ''),
      runGit(['log', '-1', '--format=%s%n%cI']).catch(() => ''),
      runGit(['status', '--porcelain', '-uno']).catch(() => ''),
    ]);

    const [commitMessage = '', commitDate = ''] = headLog.split('\n');
    const dirtyFiles = dirtyRaw
      ? dirtyRaw.split('\n').map((l) => l.trim()).filter(Boolean)
      : [];

    const remote = cfg.updateRemote || 'origin';
    const remoteUrl = await runGit(['remote', 'get-url', remote]).catch(() => '');
    const tracking = await runGit(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']).catch(
      () => '',
    );

    const explicitRef = cfg.updateBranch ? `${remote}/${cfg.updateBranch}` : '';
    const candidateRef =
      explicitRef ||
      tracking ||
      (branch && branch !== 'HEAD' ? `${remote}/${branch}` : `${remote}/master`);

    const targetExists = candidateRef
      ? await runGit(['rev-parse', '--verify', candidateRef]).then(
          () => true,
          () => false,
        )
      : false;
    const targetRef = targetExists ? candidateRef : '';

    let ahead = 0;
    let behind = 0;
    let remoteCommit = '';
    let remoteMessage = '';
    let pendingCommits = [];

    if (targetRef && commit) {
      const counts = await runGit(['rev-list', '--left-right', '--count', `HEAD...${targetRef}`]).catch(
        () => '0\t0',
      );
      const [aStr, bStr] = counts.split(/\s+/);
      ahead = Number(aStr) || 0;
      behind = Number(bStr) || 0;

      remoteCommit = await runGit(['rev-parse', '--short', targetRef]).catch(() => '');
      remoteMessage = await runGit(['log', '-1', '--format=%s', targetRef]).catch(() => '');
      if (behind > 0) {
        const logOut = await runGit([
          'log',
          '--format=%h%x09%s%x09%cr',
          '-n',
          '15',
          `HEAD..${targetRef}`,
        ]).catch(() => '');
        pendingCommits = logOut
          .split('\n')
          .filter(Boolean)
          .map((line) => {
            const [hash, subject, relativeDate] = line.split('\t');
            return { hash, subject, relativeDate };
          });
      }
    }

    this.cachedRepo = {
      gitAvailable: Boolean(commit),
      version,
      branch,
      commit,
      shortCommit,
      commitMessage,
      commitDate,
      remote,
      remoteUrl,
      targetRef: targetRef || candidateRef,
      targetResolved: targetExists,
      dirtyCount: dirtyFiles.length,
      dirtyFiles: dirtyFiles.slice(0, 12),
      ahead,
      behind,
      remoteCommit,
      remoteMessage,
      pendingCommits,
    };
    return this.cachedRepo;
  }

  status() {
    const repo = this.cachedRepo || {
      gitAvailable: fs.existsSync(path.join(this.root, '.git')),
      version: readPackageVersion(this.root),
      branch: '',
      commit: '',
      shortCommit: '',
      commitMessage: '',
      commitDate: '',
      remote: 'origin',
      remoteUrl: '',
      targetRef: '',
      targetResolved: false,
      dirtyCount: 0,
      dirtyFiles: [],
      ahead: 0,
      behind: 0,
      remoteCommit: '',
      remoteMessage: '',
      pendingCommits: [],
    };
    const busyReason = String(this.getBusyReason() || '');
    return {
      bootId: this.bootId,
      reloadToken: this.reloadToken,
      supervised: process.env.SHOTFRAME_SUPERVISED === '1',
      desktopApp: process.env.SHOTFRAME_DESKTOP === '1',
      state: this.state,
      phase: this.phase,
      error: this.error,
      updateAvailable: repo.behind > 0,
      canRestart: !busyReason,
      busyReason,
      deferredApply: this.deferredApply,
      lastCheckedAt: this.lastCheckedAt,
      lastUpdatedAt: this.lastUpdatedAt,
      settings: this.settings(),
      repo,
      logs: this.logs,
    };
  }

  async refreshStatus() {
    await this.inspectRepo();
    return this.status();
  }

  async check({ remote, branch } = {}) {
    if (this.activePromise) {
      throw Object.assign(new Error('An update check or install is already running'), { status: 409 });
    }
    this.activePromise = (async () => {
      try {
        if (remote !== undefined || branch !== undefined) {
          saveAppSettings(this.storeRoot, {
            updater: {
              ...(remote !== undefined ? { updateRemote: remote } : {}),
              ...(branch !== undefined ? { updateBranch: branch } : {}),
            },
          });
        }
        const before = await this.inspectRepo();
        if (!before.gitAvailable) {
          throw Object.assign(new Error('No Git repository found in application folder'), { status: 400 });
        }
        const cfg = this.settings();
        const targetRemote = cfg.updateRemote || 'origin';
        const targetBranch = cfg.updateBranch || (before.branch && before.branch !== 'HEAD' ? before.branch : 'master');
        if (!before.remoteUrl) {
          throw Object.assign(new Error(`Git remote "${targetRemote}" is not configured`), { status: 400 });
        }

        this.state = 'checking';
        this.error = '';
        this.phase = `Fetching ${targetRemote}/${targetBranch}…`;
        this.log(`Checking ${targetRemote}/${targetBranch} for updates`);
        this.emitStatus();

        try {
          await this.exec('git', ['fetch', '--no-tags', '--quiet', targetRemote, targetBranch], {
            cwd: this.root,
            timeout: 30000,
          });
        } catch (err) {
          // If explicit branch fetch failed cleanly because remote only has default ref or offline
          const msg = err?.message || 'Fetch failed';
          if (msg.includes("couldn't find remote ref") && !cfg.updateBranch) {
            this.log(`Remote branch ${targetRemote}/${targetBranch} has no upstream copy yet`);
            await this.inspectRepo();
            this.lastCheckedAt = new Date().toISOString();
            this.state = 'up-to-date';
            this.phase = `Local branch ${targetBranch} is not pushed to ${targetRemote}`;
            this.emitStatus();
            return this.status();
          }
          throw Object.assign(new Error(formatGitError(err, targetRemote)), { status: err?.status || 400 });
        }

        const repo = await this.inspectRepo();
        this.lastCheckedAt = new Date().toISOString();
        this.state = repo.behind > 0 ? 'available' : 'up-to-date';
        this.phase =
          repo.behind > 0
            ? `${repo.behind} new commit${repo.behind === 1 ? '' : 's'} ready on ${repo.targetRef}`
            : 'Already on the latest version';
        this.log(this.phase);
        this.emitStatus();
        return this.status();
      } catch (err) {
        this.state = 'error';
        this.error = err?.message || 'Failed to check for updates';
        this.phase = '';
        this.log(`Check failed: ${this.error}`);
        this.emitStatus();
        throw err;
      } finally {
        this.activePromise = null;
      }
    })();
    return this.activePromise;
  }

  async apply({ mode = 'pull', force = false, remote, branch } = {}) {
    if (!['pull', 'rebuild'].includes(mode)) {
      throw Object.assign(new Error('Update mode must be "pull" or "rebuild"'), { status: 400 });
    }
    if (this.activePromise) {
      throw Object.assign(new Error('An update is already running'), { status: 409 });
    }
    const busyReason = String(this.getBusyReason() || '');
    if (busyReason && !force) {
      this.deferredApply = true;
      this.emitStatus();
      throw Object.assign(
        new Error(`Waiting for active work to finish (${busyReason}) before updating`),
        { status: 409 },
      );
    }

    this.activePromise = (async () => {
      let stashName = '';
      try {
        this.deferredApply = false;
        this.state = 'updating';
        this.error = '';

        if (remote !== undefined || branch !== undefined) {
          saveAppSettings(this.storeRoot, {
            updater: {
              ...(remote !== undefined ? { updateRemote: remote } : {}),
              ...(branch !== undefined ? { updateBranch: branch } : {}),
            },
          });
        }

        let repo = await this.inspectRepo();
        let changedFiles = [];
        let needsServerRestart = false;
        let pulled = false;

        if (mode === 'pull') {
          if (!repo.gitAvailable) {
            throw Object.assign(new Error('No Git repository found in application folder'), { status: 400 });
          }
          const cfg = this.settings();
          const targetRemote = cfg.updateRemote || 'origin';
          const targetBranch = cfg.updateBranch || (repo.branch && repo.branch !== 'HEAD' ? repo.branch : 'master');
          const oldHead = repo.commit;

          this.phase = `Fetching ${targetRemote}/${targetBranch}…`;
          this.log(this.phase);
          this.emitStatus();

          await this.exec('git', ['fetch', '--no-tags', '--quiet', targetRemote, targetBranch], {
            cwd: this.root,
            timeout: 30000,
          }).catch((err) => {
            if (err?.message?.includes("couldn't find remote ref") && !cfg.updateBranch) {
              throw Object.assign(
                new Error(`Branch "${targetBranch}" is local-only on ${targetRemote}. Set Target Branch (e.g. master) or Rebuild UI instead.`),
                { status: 409 },
              );
            }
            throw Object.assign(new Error(formatGitError(err, targetRemote)), { status: err?.status || 409 });
          });

          repo = await this.inspectRepo();
          const mergeTarget = cfg.updateBranch ? `${targetRemote}/${cfg.updateBranch}` : repo.targetRef || `${targetRemote}/${targetBranch}`;

          if (repo.behind > 0) {
            if (repo.dirtyCount > 0) {
              stashName = `shotframe-updater-${Date.now()}`;
              this.phase = `Preserving ${repo.dirtyCount} local file changes…`;
              this.log(this.phase);
              this.emitStatus();
              await this.exec('git', ['stash', 'push', '-m', stashName], { cwd: this.root, timeout: 30000 });
            }

            this.phase = `Pulling ${repo.behind} update commit${repo.behind === 1 ? '' : 's'}…`;
            this.log(this.phase);
            this.emitStatus();

            try {
              await this.exec('git', ['merge', '--ff-only', mergeTarget], { cwd: this.root, timeout: 45000 });
              pulled = true;
            } catch (mergeErr) {
              if (stashName) {
                await this.exec('git', ['stash', 'pop'], { cwd: this.root, timeout: 30000 }).catch(() => {});
                stashName = '';
              }
              throw Object.assign(
                new Error(`Cannot fast-forward cleanly from ${mergeTarget}: ${mergeErr?.message || 'branch diverged'}`),
                { status: 409 },
              );
            }

            if (stashName) {
              this.phase = 'Restoring local workspace changes…';
              this.log(this.phase);
              this.emitStatus();
              await this.exec('git', ['stash', 'pop'], { cwd: this.root, timeout: 30000 }).catch((popErr) => {
                throw Object.assign(
                  new Error(`Updated codebase, but restoring local stash hit a conflict (saved in git stash): ${popErr?.message}`),
                  { status: 409 },
                );
              });
              stashName = '';
            }

            const diffOut = await this.exec(
              'git',
              ['diff', '--name-only', oldHead, 'HEAD'],
              { cwd: this.root, timeout: 15000 },
            ).then((r) => r.stdout.trim());
            changedFiles = diffOut ? diffOut.split('\n').map((f) => f.trim()).filter(Boolean) : [];
          } else {
            this.phase = 'Already on latest commit — verifying web build…';
            this.log(this.phase);
            this.emitStatus();
          }
        }

        const pkgChanged = changedFiles.some((f) => f === 'package.json' || f === 'package-lock.json');
        if (pkgChanged) {
          this.phase = 'Installing updated Node dependencies…';
          this.log(this.phase);
          this.emitStatus();
          await this.exec(npmCmd, ['install', '--no-audit', '--no-fund'], {
            cwd: this.root,
            timeout: 240000,
          });
        }

        const reqChanged = changedFiles.some((f) => f === 'workers/requirements.txt');
        if (reqChanged && fs.existsSync(PYTHON)) {
          this.phase = 'Syncing Python worker packages…';
          this.log(this.phase);
          this.emitStatus();
          await this.exec(PYTHON, ['-m', 'pip', 'install', '-r', 'workers/requirements.txt'], {
            cwd: this.root,
            timeout: 240000,
          });
        }

        const distMissing = !fs.existsSync(path.join(this.root, 'web', 'dist', 'index.html'));
        const webChanged = changedFiles.some(
          (f) => f.startsWith('web/') || f.startsWith('presets/') || f === 'package.json',
        );
        if (mode === 'rebuild' || webChanged || distMissing) {
          this.phase = 'Rebuilding ShotFrame web bundle…';
          this.log(this.phase);
          this.emitStatus();
          await this.exec(npmCmd, ['run', 'build'], { cwd: this.root, timeout: 180000 });
        }

        needsServerRestart =
          changedFiles.some((f) => /^(server|scripts|presets|electron)\//.test(f) || f === 'package.json') ||
          Boolean(force && mode === 'rebuild' && process.env.SHOTFRAME_SUPERVISED === '1');

        repo = await this.inspectRepo();
        this.lastCheckedAt = new Date().toISOString();
        this.lastUpdatedAt = new Date().toISOString();

        if (needsServerRestart && typeof this.onRequestRestart === 'function') {
          this.state = 'restarting';
          this.phase = 'Restarting ShotFrame server with updated modules…';
          this.log(this.phase);
          this.emitStatus();
          const timer = setTimeout(() => {
            Promise.resolve(this.onRequestRestart({ reason: 'update', commit: repo.shortCommit })).catch(
              () => {},
            );
          }, 450);
          timer.unref?.();
          return { ...this.status(), pulled, restarted: true, reloaded: false };
        }

        this.reloadToken = randomUUID();
        this.state = 'up-to-date';
        this.phase = pulled ? `Updated live to ${repo.shortCommit}` : 'UI rebuilt and reloaded cleanly';
        this.log(this.phase);
        this.emit('reload', { reloadToken: this.reloadToken, commit: repo.shortCommit });
        this.emitStatus();
        return { ...this.status(), pulled, restarted: false, reloaded: true };
      } catch (err) {
        if (stashName) {
          await this.exec('git', ['stash', 'pop'], { cwd: this.root, timeout: 30000 }).catch(() => {});
        }
        this.state = 'error';
        this.error = err?.message || 'Update failed';
        this.phase = '';
        this.log(`Update failed: ${this.error}`);
        this.emitStatus();
        throw err;
      } finally {
        this.activePromise = null;
      }
    })();

    return this.activePromise;
  }

  async runAutoCycle() {
    const cfg = this.settings();
    if (!cfg.autoUpdate || this.activePromise) return null;
    try {
      const checked = await this.check();
      if ((checked.updateAvailable || this.deferredApply) && !this.getBusyReason()) {
        return await this.apply({ mode: 'pull' });
      }
      return checked;
    } catch {
      return null;
    }
  }

  /** Called when queues/uploads go idle so any deferred auto-update finishes promptly. */
  maybeApplyDeferred() {
    if (!this.deferredApply || this.activePromise || !this.settings().autoUpdate) return;
    if (this.getBusyReason()) return;
    this.apply({ mode: 'pull' }).catch(() => {});
  }
}
