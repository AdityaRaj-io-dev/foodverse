import fs from 'fs/promises';
import path from 'path';
import { DATA_DIR, UPLOADS_DIR } from '../config.js';

// Per-file promise queue to prevent concurrent read-modify-write race conditions
const fileLocks = new Map();

async function ensureDirectories() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.mkdir(path.join(UPLOADS_DIR, 'complaints'), { recursive: true });
  await fs.mkdir(path.join(UPLOADS_DIR, 'menu'), { recursive: true });
  await fs.mkdir(path.join(UPLOADS_DIR, 'avatars'), { recursive: true });
}

function getFilePath(filename) {
  return path.join(DATA_DIR, filename);
}

async function withLock(filename, fn) {
  const previous = fileLocks.get(filename) || Promise.resolve();
  let release;
  const current = new Promise((resolve) => {
    release = resolve;
  });
  fileLocks.set(filename, previous.then(() => current));

  await previous;
  try {
    return await fn();
  } finally {
    release();
    if (fileLocks.get(filename) === current) {
      fileLocks.delete(filename);
    }
  }
}

export async function readJson(filename, fallback = []) {
  await ensureDirectories();
  const filePath = getFilePath(filename);
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(raw);
  } catch (err) {
    if (err.code === 'ENOENT') {
      await writeJsonAtomic(filename, fallback);
      return structuredClone(fallback);
    }
    throw err;
  }
}

async function writeJsonAtomic(filename, data) {
  await ensureDirectories();
  const filePath = getFilePath(filename);
  const tempPath = `${filePath}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`;
  const payload = JSON.stringify(data, null, 2);
  await fs.writeFile(tempPath, payload, 'utf-8');
  await fs.rename(tempPath, filePath);
}

export async function writeJson(filename, data) {
  return withLock(filename, () => writeJsonAtomic(filename, data));
}

export async function updateJson(filename, fallback, updater) {
  return withLock(filename, async () => {
    const current = await readJson(filename, fallback);
    const updated = await updater(current);
    await writeJsonAtomic(filename, updated);
    return updated;
  });
}

export { ensureDirectories };
