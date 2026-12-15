#!/usr/bin/env node
/**
 * Render a CaseToForensicReconstruction scene graph to an MP4 exhibit.
 *
 * Usage:
 *   node scripts/render_case.mjs --scene <path> [--verify <path>] --out <mp4_path>
 *
 * Optional flags:
 *   --browser <path>     Chromium/Chrome executable to use
 *   --gl <renderer>      OpenGL backend: swangle (default), angle, egl, swiftshader, vulkan, angle-egl
 *   --concurrency <n>    Number of browser tabs rendering in parallel (default: auto)
 *   --crf <n>            H.264 quality, lower is better (default: 18)
 *   --scale <n>          Render scale 0.1-1 (default: 1)
 *   --frames <a-b>       Render only a frame range, e.g. 0-119
 *   --still <frame>      Render a single frame as a PNG instead of a video
 *   --log <level>        verbose | info | warn | error (default: info)
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { bundle } from '@remotion/bundler';
import {
  ensureBrowser,
  renderMedia,
  renderStill,
  selectComposition,
} from '@remotion/renderer';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const COMPOSITION_ID = 'CaseExhibit';

/* ------------------------------------------------------------------ */
/* CLI                                                                 */
/* ------------------------------------------------------------------ */

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--help' || token === '-h') {
      args.help = true;
      continue;
    }
    if (!token.startsWith('--')) continue;
    const trimmed = token.slice(2);
    const eq = trimmed.indexOf('=');
    if (eq !== -1) {
      args[trimmed.slice(0, eq)] = trimmed.slice(eq + 1);
      continue;
    }
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith('--')) {
      args[trimmed] = next;
      i += 1;
    } else {
      args[trimmed] = true;
    }
  }
  return args;
}

function usage() {
  console.log(`Render a forensic scene graph to an MP4 exhibit.

  node scripts/render_case.mjs --scene <path> [--verify <path>] --out <mp4_path>

Options:
  --scene <path>       SceneGraph JSON (required)
  --verify <path>      verify.json citation report (optional)
  --out <path>         Output MP4 path (required; .png path when --still is used)
  --browser <path>     Chromium/Chrome executable to use
  --gl <renderer>      OpenGL backend (default: swangle)
  --concurrency <n>    Parallel browser tabs (default: auto)
  --crf <n>            H.264 CRF quality (default: 18)
  --scale <n>          Render scale 0.1-1 (default: 1)
  --frames <a-b>       Render only a frame range
  --still <frame>      Render one frame as PNG instead of a video
  --log <level>        verbose | info | warn | error (default: info)
`);
}

function fail(message) {
  console.error(`\n[render_case] ERROR: ${message}\n`);
  process.exit(1);
}

function readJson(filePath, label) {
  const resolved = path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(resolved)) fail(`${label} file not found: ${resolved}`);
  try {
    return JSON.parse(fs.readFileSync(resolved, 'utf8'));
  } catch (error) {
    fail(`could not parse ${label} JSON at ${resolved}: ${error.message}`);
  }
}

/* ------------------------------------------------------------------ */
/* Browser resolution                                                  */
/* ------------------------------------------------------------------ */

/** Remotion's own Chrome Headless Shell, if it was already downloaded into this project. */
function findRemotionBrowser() {
  const base = path.join(projectRoot, 'node_modules', '.remotion', 'chrome-headless-shell');
  if (!fs.existsSync(base)) return null;
  try {
    for (const version of fs.readdirSync(base)) {
      const versionDir = path.join(base, version);
      for (const platform of fs.readdirSync(versionDir)) {
        const platformDir = path.join(versionDir, platform);
        if (!fs.statSync(platformDir).isDirectory()) continue;
        for (const arch of fs.readdirSync(platformDir)) {
          const candidate = path.join(platformDir, arch, 'headless_shell');
          if (fs.existsSync(candidate)) return candidate;
        }
      }
    }
  } catch {
    return null;
  }
  return null;
}

/** Playwright ships Chromium under ~/.cache/ms-playwright. */
function findPlaywrightBrowser() {
  const cache = path.join(os.homedir(), '.cache', 'ms-playwright');
  if (!fs.existsSync(cache)) return null;
  let entries = [];
  try {
    entries = fs.readdirSync(cache);
  } catch {
    return null;
  }
  const ordered = [
    ...entries.filter((entry) => entry.startsWith('chromium_headless_shell-')).sort().reverse(),
    ...entries.filter((entry) => entry.startsWith('chromium-')).sort().reverse(),
  ];
  for (const entry of ordered) {
    const base = path.join(cache, entry);
    let subs = [];
    try {
      subs = fs.readdirSync(base);
    } catch {
      continue;
    }
    for (const sub of subs) {
      const dir = path.join(base, sub);
      for (const binary of ['headless_shell', 'chrome']) {
        const candidate = path.join(dir, binary);
        if (fs.existsSync(candidate)) return candidate;
      }
    }
  }
  return null;
}

function findSystemBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/snap/bin/chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

/**
 * Pick a browser executable. Remotion's own chrome-headless-shell is the
 * supported option, so try that first (ensureBrowser downloads it if needed);
 * on ARM Linux boxes without network we fall back to Playwright Chromium or a
 * system Chrome build.
 */
async function resolveBrowserExecutable(explicit) {
  if (typeof explicit === 'string' && explicit.length > 0) {
    const resolved = path.resolve(process.cwd(), explicit);
    if (!fs.existsSync(resolved)) fail(`--browser executable not found: ${resolved}`);
    console.log(`[render_case] browser: ${resolved} (from --browser)`);
    return resolved;
  }
  if (process.env.REMOTION_BROWSER_EXECUTABLE) {
    const fromEnv = process.env.REMOTION_BROWSER_EXECUTABLE;
    if (fs.existsSync(fromEnv)) {
      console.log(`[render_case] browser: ${fromEnv} (from REMOTION_BROWSER_EXECUTABLE)`);
      return fromEnv;
    }
    console.warn(`[render_case] REMOTION_BROWSER_EXECUTABLE is set but missing: ${fromEnv}`);
  }

  const remotionBrowser = findRemotionBrowser();
  if (remotionBrowser) {
    console.log(`[render_case] browser: Remotion Chrome Headless Shell (${remotionBrowser})`);
    return remotionBrowser;
  }

  try {
    const status = await ensureBrowser({ logLevel: 'warn' });
    if (status.type === 'local-puppeteer-browser') {
      console.log(`[render_case] browser: Remotion-managed Chrome Headless Shell (${status.path})`);
      return null;
    }
    if (status.type === 'user-defined-path') {
      console.log(`[render_case] browser: ${status.path}`);
      return status.path;
    }
    console.warn(`[render_case] Remotion browser unavailable (${status.type}); looking for a local Chromium.`);
  } catch (error) {
    console.warn(`[render_case] Could not prepare Remotion browser: ${error.message}`);
  }

  const playwright = findPlaywrightBrowser();
  if (playwright) {
    console.log(`[render_case] browser: Playwright Chromium fallback (${playwright})`);
    return playwright;
  }
  const system = findSystemBrowser();
  if (system) {
    console.log(`[render_case] browser: system Chromium fallback (${system})`);
    return system;
  }
  console.warn('[render_case] No local browser found; letting Remotion decide.');
  return null;
}

/* ------------------------------------------------------------------ */
/* Main                                                                */
/* ------------------------------------------------------------------ */

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    usage();
    return;
  }
  if (!args.scene || args.scene === true) fail('--scene <path> is required');
  if (!args.out || args.out === true) fail('--out <path> is required');

  const scene = readJson(args.scene, 'scene');
  if (!scene || !scene.case_meta || !scene.map_bounds || !Array.isArray(scene.entities)) {
    fail('scene JSON does not look like a SceneGraph (missing case_meta / map_bounds / entities)');
  }
  const verify = args.verify && args.verify !== true ? readJson(args.verify, 'verify') : null;

  const outPath = path.resolve(process.cwd(), args.out);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const inputProps = { scene, verify };
  const browserExecutable = await resolveBrowserExecutable(args.browser);
  const chromiumOptions = { gl: typeof args.gl === 'string' ? args.gl : 'swangle' };
  const logLevel = typeof args.log === 'string' ? args.log : 'info';

  console.log(`[render_case] case: ${scene.case_meta.case_id ?? 'unknown'} (${scene.case_meta.title ?? 'untitled'})`);
  console.log(`[render_case] output: ${outPath}`);

  console.log('[render_case] bundling…');
  let lastProgress = -1;
  const serveUrl = await bundle({
    entryPoint: path.join(projectRoot, 'src/index.ts'),
    onProgress: (progress) => {
      const pct = Math.floor(progress <= 1 ? progress * 100 : progress);
      if (pct >= lastProgress + 20 || pct === 100) {
        lastProgress = pct;
        console.log(`[render_case] bundle ${pct}%`);
      }
    },
  });
  console.log(`[render_case] bundle ready: ${serveUrl}`);

  const composition = await selectComposition({
    serveUrl,
    id: COMPOSITION_ID,
    inputProps,
    browserExecutable,
    chromiumOptions,
    logLevel,
  });
  console.log(
    `[render_case] composition ${composition.id}: ${composition.width}x${composition.height} @ ${composition.fps}fps, ${composition.durationInFrames} frames`,
  );

  if (args.still !== undefined) {
    const frame = Number(args.still);
    if (!Number.isFinite(frame)) fail(`--still expects a frame number, got ${args.still}`);
    await renderStill({
      composition,
      serveUrl,
      output: outPath,
      frame,
      inputProps,
      browserExecutable,
      chromiumOptions,
      scale: args.scale ? Number(args.scale) : 1,
      logLevel,
    });
    console.log(`[render_case] still frame ${frame} written to ${outPath}`);
    return;
  }

  let frameRange = null;
  if (typeof args.frames === 'string') {
    const match = /^(\d+)-(\d+)$/.exec(args.frames);
    if (!match) fail(`--frames expects <start>-<end>, got ${args.frames}`);
    frameRange = [Number(match[1]), Number(match[2])];
  }

  let lastReported = -1;
  const started = Date.now();
  await renderMedia({
    composition,
    serveUrl,
    codec: 'h264',
    outputLocation: outPath,
    inputProps,
    browserExecutable,
    chromiumOptions,
    concurrency: args.concurrency ? Number(args.concurrency) : null,
    crf: args.crf ? Number(args.crf) : 18,
    pixelFormat: 'yuv420p',
    imageFormat: 'jpeg',
    jpegQuality: 90,
    frameRange,
    scale: args.scale ? Number(args.scale) : 1,
    overwrite: true,
    logLevel,
    onProgress: ({ progress, renderedFrames, encodedFrames }) => {
      const pct = Math.floor(progress * 100);
      if (pct >= lastReported + 5 || pct === 100) {
        lastReported = pct;
        const elapsed = ((Date.now() - started) / 1000).toFixed(0);
        console.log(
          `[render_case] ${pct}% · rendered ${renderedFrames} · encoded ${encodedFrames} · ${elapsed}s`,
        );
      }
    },
  });
  const sizeMb = (fs.statSync(outPath).size / (1024 * 1024)).toFixed(1);
  console.log(`[render_case] done: ${outPath} (${sizeMb} MB) in ${((Date.now() - started) / 1000).toFixed(0)}s`);
}

main().catch((error) => {
  console.error('[render_case] render failed:', error);
  process.exit(1);
});
