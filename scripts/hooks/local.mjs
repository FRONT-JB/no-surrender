import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';

export const hash = value => createHash('sha256').update(value).digest('hex');
export const nonce = () => randomBytes(6).toString('hex');
export const week = 7 * 24 * 60 * 60 * 1000;

// Never accept a storage path from a model, a hook payload or a project file.
export function folder(name, create = false) {
  let dir = fs.realpathSync(os.homedir());
  for (const part of ['.no-surrender', name]) {
    dir = path.join(dir, part);
    if (create && !fs.existsSync(dir)) fs.mkdirSync(dir, { mode: 0o700 });
    if (!fs.existsSync(dir)) return;
    const stat = fs.lstatSync(dir);
    if (!stat.isDirectory() || stat.uid !== process.getuid() ||
        (part === name ? (stat.mode & 0o777) !== 0o700 : stat.mode & 0o022)) {
      throw new Error('Unsafe local directory');
    }
  }
  return dir;
}

export function ownerFile(file) {
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.uid !== process.getuid() || stat.nlink !== 1 || (stat.mode & 0o077)) {
    throw new Error('Unsafe local file');
  }
  return stat;
}

export function read(file, limit) {
  if (ownerFile(file).size > limit) throw new Error('Oversize record');
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export function write(file, data) {
  const tmp = file + '.' + nonce() + '.tmp';
  try {
    fs.writeFileSync(tmp, JSON.stringify(data) + '\n', { mode: 0o600, flag: 'wx' });
    fs.renameSync(tmp, file);
  } finally {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
  }
}

export function scope(cwd) {
  if (!path.isAbsolute(cwd)) throw new Error('Missing working directory');
  const root = fs.realpathSync(cwd);
  const home = fs.realpathSync(os.homedir());
  const storage = path.join(home, '.no-surrender');
  if (fs.existsSync(path.join(home, '.git')) || storage === root ||
      (root !== home && storage.startsWith(path.join(root, path.sep)))) throw new Error('Storage inside project');
  const { dev, ino } = fs.statSync(root);
  return hash(JSON.stringify([root, dev, ino])).slice(0, 24);
}
