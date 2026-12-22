import { mkdir, readFile, writeFile, rename, stat, unlink } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(await readFile(resolve(root, 'media-manifest.json'), 'utf8'));
const raw = 'https://raw.githubusercontent.com/MadisonLucey33/glitterblog';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const sleep = ms => new Promise(done => setTimeout(done, ms));
const counters = { existing: 0, restored: 0, localEdits: 0, unavailable: 0 };
const queue = [...manifest];
const failures = [];

async function restore(asset) {
  const destination = resolve(root, asset.path);
  try {
    const info = await stat(destination);
    if (info.isFile()) {
      const bytes = await readFile(destination);
      if (bytes.length === asset.size && digest(bytes) === asset.sha256) counters.existing++;
      else counters.localEdits++;
      return;
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  const path = asset.path.split('/').map(encodeURIComponent).join('/');
  let lastError;
  for (let attempt = 0; attempt < 4; attempt++) {
    const commit = asset.commits[attempt % asset.commits.length];
    try {
      const response = await fetch(raw + '/' + commit + '/' + path, {
        signal: AbortSignal.timeout(60000),
        headers: { Accept: 'application/octet-stream' }
      });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length !== asset.size || digest(bytes) !== asset.sha256) {
        throw new Error('Image data differs from the approved copy');
      }
      await mkdir(dirname(destination), { recursive: true });
      const temporary = destination + '.recovering';
      try {
        await writeFile(temporary, bytes);
        await rename(temporary, destination);
      } finally {
        await unlink(temporary).catch(() => {});
      }
      counters.restored++;
      if (counters.restored % 25 === 0) console.log('Restored ' + counters.restored + ' original photographs.');
      return;
    } catch (error) {
      lastError = error;
      if (attempt < 3) await sleep(500 * 2 ** attempt);
    }
  }
  throw lastError || new Error('No historical source available');
}

async function worker() {
  while (queue.length) {
    const asset = queue.pop();
    try { await restore(asset); }
    catch (error) {
      counters.unavailable++;
      failures.push(asset.path + ': ' + error.message);
    }
  }
}

await Promise.all(Array.from({ length: 10 }, worker));
console.log('Media recovery:', JSON.stringify(counters));
if (counters.localEdits) console.log('Existing local changes were retained.');
if (failures.length) {
  console.warn('Some historic media could not be recovered at this time:\n' + failures.join('\n'));
}
