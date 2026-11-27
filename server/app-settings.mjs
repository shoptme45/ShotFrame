import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WORK } from './config.mjs';
import { writeJsonAtomic } from './atomic.mjs';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });

/** OS default Downloads folder used when no custom save directory is configured. */
export function defaultSystemDownloadsDir() {
  return path.join(os.homedir(), 'Downloads');
}

export function appSettingsPath(storeRoot = WORK) {
  return path.join(storeRoot, 'app-settings.json');
}

const DEFAULT_UPDATER_SETTINGS = {
  autoUpdate: false,
  autoCheckIntervalMinutes: 30,
  updateRemote: 'origin',
  updateBranch: '',
};

export function normalizeUpdaterSettings(input = {}, current = DEFAULT_UPDATER_SETTINGS) {
  const autoUpdate =
    input.autoUpdate !== undefined ? Boolean(input.autoUpdate) : Boolean(current.autoUpdate);

  let interval =
    input.autoCheckIntervalMinutes !== undefined
      ? Number(input.autoCheckIntervalMinutes)
      : Number(current.autoCheckIntervalMinutes ?? 30);
  if (!Number.isFinite(interval) || interval < 5 || interval > 1440) {
    if (input.autoCheckIntervalMinutes !== undefined) {
      throw fail('Update check interval must be between 5 and 1440 minutes');
    }
    interval = 30;
  }
  const autoCheckIntervalMinutes = Math.round(interval);

  const remoteRaw =
    input.updateRemote !== undefined
      ? String(input.updateRemote).trim()
      : String(current.updateRemote || 'origin');
  const updateRemote = remoteRaw || 'origin';
  if (!/^[A-Za-z0-9._-]{1,64}$/.test(updateRemote)) {
    throw fail('Git remote name may only use letters, numbers, dots, underscores, or hyphens');
  }

  const branchRaw =
    input.updateBranch !== undefined
      ? String(input.updateBranch).trim()
      : String(current.updateBranch || '');
  if (branchRaw && (!/^[A-Za-z0-9._/-]{1,120}$/.test(branchRaw) || branchRaw.startsWith('-') || branchRaw.includes('..'))) {
    throw fail('Target branch name contains invalid characters');
  }

  return {
    autoUpdate,
    autoCheckIntervalMinutes,
    updateRemote,
    updateBranch: branchRaw,
  };
}

/** Expand ~ and validate a local folder path for storing edited files. */
export function normalizeSaveDir(raw) {
  if (raw === undefined || raw === null) return defaultSystemDownloadsDir();
  if (typeof raw !== 'string') throw fail('Default save folder must be a folder path');
  const trimmed = raw.trim();
  if (!trimmed) return defaultSystemDownloadsDir();
  if (trimmed.includes('\0') || trimmed.length > 400) {
    throw fail('Default save folder path is invalid');
  }
  const expanded =
    trimmed === '~'
      ? os.homedir()
      : trimmed.startsWith('~/') || trimmed.startsWith('~\\')
        ? path.join(os.homedir(), trimmed.slice(2))
        : trimmed;
  return path.resolve(expanded);
}

/** Read workspace save and updater settings, falling back cleanly to defaults. */
export function loadAppSettings(storeRoot = WORK) {
  const systemDownloadsDir = defaultSystemDownloadsDir();
  const file = appSettingsPath(storeRoot);
  if (!fs.existsSync(file)) {
    return {
      defaultSaveDir: systemDownloadsDir,
      systemDownloadsDir,
      configured: false,
      updater: { ...DEFAULT_UPDATER_SETTINGS },
    };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    const defaultSaveDir = normalizeSaveDir(parsed?.defaultSaveDir);
    const updater = normalizeUpdaterSettings(parsed?.updater || {}, DEFAULT_UPDATER_SETTINGS);
    return {
      defaultSaveDir,
      systemDownloadsDir,
      configured: true,
      updater,
    };
  } catch {
    return {
      defaultSaveDir: systemDownloadsDir,
      systemDownloadsDir,
      configured: false,
      updater: { ...DEFAULT_UPDATER_SETTINGS },
    };
  }
}

/** Validate, create if absent, and persist the workspace save and updater settings. */
export function saveAppSettings(storeRoot = WORK, input = {}) {
  const current = loadAppSettings(storeRoot);
  const systemDownloadsDir = defaultSystemDownloadsDir();
  const rawDir =
    input?.defaultSaveDir !== undefined ? input.defaultSaveDir : current.defaultSaveDir;
  const defaultSaveDir = normalizeSaveDir(rawDir);
  if (fs.existsSync(defaultSaveDir) && !fs.statSync(defaultSaveDir).isDirectory()) {
    throw fail('Default save folder must point to a folder, not an existing file');
  }
  try {
    fs.mkdirSync(defaultSaveDir, { recursive: true });
  } catch (err) {
    throw fail(`Cannot create save folder "${defaultSaveDir}": ${err?.message || 'permission denied'}`);
  }
  const updater = normalizeUpdaterSettings(input?.updater || input || {}, current.updater);
  const payload = {
    defaultSaveDir,
    updater,
    updatedAt: new Date().toISOString(),
  };
  writeJsonAtomic(appSettingsPath(storeRoot), payload);
  return {
    defaultSaveDir,
    systemDownloadsDir,
    configured: true,
    updater,
  };
}

/**
 * Copy a saved/rendered output file into the user's configured default save folder.
 * Ephemeral temporary JobStores only auto-save externally once settings are explicitly saved,
 * keeping isolated unit tests from cluttering the real Downloads directory.
 */
export function mirrorToSaveFolder(sourceFile, targetFilename, storeRoot = WORK) {
  if (!sourceFile || !fs.existsSync(sourceFile) || !fs.statSync(sourceFile).isFile()) {
    return null;
  }
  const current = loadAppSettings(storeRoot);
  const isWorkspaceRoot = path.resolve(storeRoot) === path.resolve(WORK);
  if (!current.configured && !isWorkspaceRoot) {
    return null;
  }
  const safeBase =
    path
      .basename(String(targetFilename || path.basename(sourceFile)))
      .replace(/[<>:"/\\|?*\x00-\x1f]+/g, '_')
      .trim() || path.basename(sourceFile);

  fs.mkdirSync(current.defaultSaveDir, { recursive: true });
  const dest = path.join(current.defaultSaveDir, safeBase);
  if (path.resolve(sourceFile) !== path.resolve(dest)) {
    fs.copyFileSync(sourceFile, dest);
  }
  return dest;
}
