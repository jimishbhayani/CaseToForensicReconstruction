#!/usr/bin/env node
/**
 * Mirrors ../examples/*.scene.json, *.verify.json and *.snap.json into
 * public/examples/ and writes an index.json manifest so the app can
 * auto-discover cases.
 *
 * Runs automatically before `npm run dev` and `npm run build`.
 */
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const webDir = resolve(here, '..');
const examplesDir = resolve(webDir, '..', 'examples');
const outDir = join(webDir, 'public', 'examples');

if (!existsSync(examplesDir)) {
  console.warn(`[sync-examples] no examples directory at ${examplesDir}; writing empty manifest`);
  mkdirSync(outDir, { recursive: true });
  writeFileSync(
    join(outDir, 'index.json'),
    JSON.stringify({ generated_at: new Date().toISOString(), cases: [] }, null, 2) + '\n',
  );
  process.exit(0);
}

mkdirSync(outDir, { recursive: true });

const allFiles = readdirSync(examplesDir).sort();
const sceneFiles = allFiles.filter((name) => name.endsWith('.scene.json'));
const verifyFiles = new Set(allFiles.filter((name) => name.endsWith('.verify.json')));
const snapFiles = new Set(allFiles.filter((name) => name.endsWith('.snap.json')));

const cases = [];
const mirrored = new Set(['index.json']);

for (const sceneFile of sceneFiles) {
  const scenePath = join(examplesDir, sceneFile);
  let scene;
  try {
    scene = JSON.parse(readFileSync(scenePath, 'utf8'));
  } catch (error) {
    console.warn(`[sync-examples] skipping ${sceneFile}: ${error.message}`);
    continue;
  }

  const stem = sceneFile.slice(0, -'.scene.json'.length);
  const verifyFile = `${stem}.verify.json`;
  const hasVerify = verifyFiles.has(verifyFile);
  const snapFile = `${stem}.snap.json`;
  const hasSnap = snapFiles.has(snapFile);

  copyFileSync(scenePath, join(outDir, sceneFile));
  mirrored.add(sceneFile);
  if (hasVerify) {
    mirrored.add(verifyFile);
  }
  if (hasSnap) {
    mirrored.add(snapFile);
  }

  const meta = scene.case_meta ?? {};
  cases.push({
    case_id: meta.case_id ?? stem,
    title: meta.title ?? stem,
    scene: sceneFile,
    verify: hasVerify ? verifyFile : null,
    snap: hasSnap ? snapFile : null,
    accident_date: meta.accident_date ?? null,
    location: meta.location ?? null,
    stats: scene.stats ?? {},
  });
}

// Keep the public mirror exactly in sync with ../examples.
for (const verifyFile of verifyFiles) {
  copyFileSync(join(examplesDir, verifyFile), join(outDir, verifyFile));
  mirrored.add(verifyFile);
}

for (const snapFile of snapFiles) {
  copyFileSync(join(examplesDir, snapFile), join(outDir, snapFile));
  mirrored.add(snapFile);
}

for (const name of readdirSync(outDir)) {
  if (!mirrored.has(name)) rmSync(join(outDir, name), { recursive: true, force: true });
}

const manifest = {
  generated_at: new Date().toISOString(),
  cases,
};
writeFileSync(join(outDir, 'index.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(
  `[sync-examples] ${cases.length} case(s), ${sceneFiles.length} scene file(s) -> ${outDir}`,
);
