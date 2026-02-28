import fs from 'node:fs';
import path from 'node:path';
import unzipper from 'unzipper';
import { parseStringPromise } from 'xml2js';
import { ApiError } from '../middleware/error';

export async function safeExtractZip(zipPath: string, outDir: string) {
  await fs.promises.mkdir(outDir, { recursive: true });
  const directory = await unzipper.Open.file(zipPath);
  for (const entry of directory.files) {
    const normalizedEntryPath = entry.path.replace(/\\/g, '/');
    const dest = path.resolve(outDir, normalizedEntryPath);
    if (!dest.startsWith(path.resolve(outDir))) throw new ApiError(400, 'Path traversal detected while extracting zip');
    if (entry.type === 'Directory') {
      await fs.promises.mkdir(dest, { recursive: true });
      continue;
    }
    await fs.promises.mkdir(path.dirname(dest), { recursive: true });
    await new Promise<void>((resolve, reject) => {
      entry.stream().pipe(fs.createWriteStream(dest)).on('finish', () => resolve()).on('error', reject);
    });
  }
}

function findManifest(dir: string): string | null {
  const items = fs.readdirSync(dir, { withFileTypes: true });
  for (const item of items) {
    const p = path.join(dir, item.name);
    if (item.isDirectory()) {
      const nested = findManifest(p);
      if (nested) return nested;
    }
    if (item.isFile() && item.name.toLowerCase() === 'imsmanifest.xml') return p;
  }
  return null;
}

export async function parseScormManifest(extractPath: string) {
  const manifestPath = findManifest(extractPath);
  if (!manifestPath) throw new ApiError(400, 'imsmanifest.xml not found');

  const xml = await fs.promises.readFile(manifestPath, 'utf-8');
  const json = await parseStringPromise(xml, { explicitArray: false });

  const metadata = JSON.stringify(json).toLowerCase();
  const version = metadata.includes('2004') ? 'v2004' : 'v1_2';

  const resources = json.manifest?.resources?.resource;
  const arr = Array.isArray(resources) ? resources : resources ? [resources] : [];
  const launchCandidates = arr.map((r: any) => r?.$?.href).filter(Boolean);

  const manifestDirRelative = path.relative(extractPath, path.dirname(manifestPath)).replace(/\\/g, '/');

  return { manifestPath, manifestJson: json, version, launchCandidates, manifestDirRelative };
}

export function scormTimeToSeconds(time?: string): number {
  if (!time) return 0;
  if (time.startsWith('PT')) {
    const h = Number(time.match(/(\d+)H/)?.[1] ?? 0);
    const m = Number(time.match(/(\d+)M/)?.[1] ?? 0);
    const s = Number(time.match(/(\d+(\.\d+)?)S/)?.[1] ?? 0);
    return Math.round(h * 3600 + m * 60 + s);
  }

  const parts = time.split(':').map(Number);
  if (parts.length === 3 && parts.every((v) => Number.isFinite(v))) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}
