// Processes pending decision files: validate -> apply -> render -> measure -> export -> status.json.
// Usage: node pipeline/run-round.mjs [--round N]
// Exit 0: every pending round was processed (accepted or rejected, both write status.json).
// Exit 1: infrastructure failure (browser crash, bad GLB). status.json is still written.
// @node: F3.1
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { chromium } from 'playwright';
import { ROOT, loadJson, pad, processDecision, roundDir } from './protocol.mjs';

const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json',
  '.css': 'text/css', '.png': 'image/png', '.txt': 'text/plain',
};
const SERVED = ['studio', 'model'];

function startServer() {
  const server = createServer((req, res) => {
    try {
      const url = new URL(req.url, 'http://x');
      const rel = normalize(decodeURIComponent(url.pathname)).replace(/^[/\\]+/, '');
      const top = rel.split(sep)[0];
      const full = join(ROOT, rel);
      if (!SERVED.includes(top) || !full.startsWith(ROOT + sep) || !existsSync(full)) {
        res.writeHead(404).end('not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': MIME[extname(full)] || 'application/octet-stream' });
      res.end(readFileSync(full));
    } catch {
      res.writeHead(400).end('bad request');
    }
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

function readState() {
  let lastOk = null;
  let stopped = false;
  const dir = join(ROOT, 'renders');
  if (existsSync(dir)) {
    for (const name of readdirSync(dir).sort()) {
      const m = /^round-(\d{3})$/.exec(name);
      const f = join(dir, name, 'status.json');
      if (!m || !existsSync(f)) continue;
      const st = JSON.parse(readFileSync(f, 'utf8'));
      if (st.ok) {
        lastOk = Number(m[1]);
        stopped = st.stop === true;
      }
    }
  }
  return { lastOk, stopped };
}

function pendingRounds(only) {
  const dir = join(ROOT, 'brain');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .map((f) => /^round-(\d{3})\.json$/.exec(f))
    .filter(Boolean)
    .map((m) => Number(m[1]))
    .filter((n) => !existsSync(join(ROOT, roundDir(n), 'status.json')))
    .filter((n) => only === null || n === only)
    .sort((a, b) => a - b);
}

function checkGlb(buf, expectedMeshes) {
  const errs = [];
  if (buf.length < 20) return ['GLB too small'];
  if (buf.toString('ascii', 0, 4) !== 'glTF') errs.push('GLB magic is not "glTF"');
  if (buf.readUInt32LE(4) !== 2) errs.push('GLB version is not 2');
  if (buf.readUInt32LE(8) !== buf.length) errs.push('GLB length header does not match file size');
  try {
    const jsonLen = buf.readUInt32LE(12);
    const json = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
    const meshes = json.meshes?.length ?? 0;
    if (meshes !== expectedMeshes) errs.push(`GLB has ${meshes} meshes, expected ${expectedMeshes}`);
  } catch (e) {
    errs.push(`GLB JSON chunk unreadable: ${e.message}`);
  }
  return errs;
}

async function renderRound(page, model, decision, config, outDir) {
  const views = decision.render?.views ?? config.default_views;
  const modes = decision.render?.modes ?? config.default_modes;
  await page.evaluate((m) => window.studio.loadModel(m), model);

  const grid = await page.evaluate(
    (opts) => window.studio.captureGrid(opts),
    { views, modes, columns: 4 },
  );
  const png = Buffer.from(grid.dataUrl.split(',')[1], 'base64');
  writeFileSync(join(outDir, 'grid.png'), png);

  const measure = await page.evaluate(() => window.studio.measure());
  writeFileSync(join(outDir, 'measure.json'), `${JSON.stringify(measure, null, 2)}\n`);
  const meshErrors = measure.parts
    .filter((p) => !(p.signed_volume > 0))
    .map((p) => `part "${p.id}" has signed_volume ${p.signed_volume}: faces point inward or the mesh is degenerate`);

  const glb = Buffer.from(await page.evaluate(() => window.studio.exportGLB()), 'base64');
  writeFileSync(join(outDir, 'model.glb'), glb);
  const glbErrors = checkGlb(glb, model.parts.length);

  return {
    errors: [...meshErrors, ...glbErrors],
    outputs: {
      grid: { file: 'grid.png', columns: grid.cols, rows: grid.rows, bytes: png.length, tiles: grid.tiles },
      measure: { file: 'measure.json' },
      glb: { file: 'model.glb', bytes: glb.length },
    },
  };
}

async function main() {
  const argIdx = process.argv.indexOf('--round');
  const only = argIdx > -1 ? Number(process.argv[argIdx + 1]) : null;
  const config = loadJson('config.json');
  const todo = pendingRounds(only);
  if (!todo.length) {
    console.log('no pending decision files');
    return 0;
  }

  let browser = null;
  let page = null;
  let server = null;
  let port = 0;
  const pageProblems = [];
  let exitCode = 0;

  const ensureBrowser = async () => {
    if (page) return;
    ({ server, port } = await startServer());
    browser = await chromium.launch({
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    });
    page = await browser.newPage({ viewport: { width: 900, height: 700 } });
    page.on('pageerror', (e) => pageProblems.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') pageProblems.push(`console.error: ${m.text()}`); });
    await page.goto(`http://127.0.0.1:${port}/studio/index.html`);
    await page.waitForFunction('window.studioReady === true || window.studioError', null, { timeout: 30000 });
    const err = await page.evaluate(() => window.studioError || null);
    if (err) throw new Error(`studio failed to start: ${err}`);
  };

  try {
    for (const n of todo) {
      const outDir = join(ROOT, roundDir(n));
      mkdirSync(outDir, { recursive: true });
      const status = { round: n, ok: false, stop: false, errors: [], warnings: [] };
      const finish = () => {
        writeFileSync(join(outDir, 'status.json'), `${JSON.stringify(status, null, 2)}\n`);
        console.log(`round ${n}: ${status.ok ? 'ACCEPTED' : 'REJECTED'}`);
        for (const e of status.errors) console.log(`  error: ${e}`);
      };

      let decision;
      try {
        decision = JSON.parse(readFileSync(join(ROOT, 'brain', `round-${pad(n)}.json`), 'utf8'));
      } catch (e) {
        status.errors.push(`decision file is not valid JSON: ${e.message}`);
        finish();
        console.log(`::warning::round ${n} rejected: invalid JSON`);
        continue;
      }

      const model = loadJson('model/model.json');
      const state = { ...readState(), fileRound: n };
      const res = processDecision(decision, model, state, config);
      status.author = decision.author ?? null;
      if (!res.ok) {
        status.errors.push(...res.errors);
        finish();
        console.log(`::warning::round ${n} rejected: ${res.errors.length} error(s), see status.json`);
        continue;
      }

      try {
        await ensureBrowser();
        pageProblems.length = 0;
        const out = await renderRound(page, res.model, decision, config, outDir);
        status.errors.push(...out.errors, ...pageProblems);
        status.outputs = out.outputs;
      } catch (e) {
        status.errors.push(`render failed: ${e.message}`);
      }

      if (status.errors.length) {
        status.ok = false;
        exitCode = 1;
        finish();
        continue;
      }

      writeFileSync(join(ROOT, 'model/model.json'), `${JSON.stringify(res.model, null, 2)}\n`);
      writeFileSync(join(outDir, 'model.json'), `${JSON.stringify(res.model, null, 2)}\n`);
      status.ok = true;
      status.stop = decision.stop === true;
      status.applied_edits = res.applied;
      status.locked_parts = res.model.parts.filter((p) => p.locked).map((p) => p.id);
      status.fit = decision.fit?.run
        ? { requested: true, executed: false, note: 'fitting is not implemented yet (planned step 3)' }
        : { requested: false, executed: false };
      if (decision.note) status.note = decision.note;
      if (process.env.GITHUB_RUN_ID) status.github_run_id = process.env.GITHUB_RUN_ID;
      finish();
    }
  } catch (e) {
    console.error(`fatal: ${e.message}`);
    exitCode = 1;
  } finally {
    if (browser) await browser.close();
    if (server) server.close();
  }
  return exitCode;
}

process.exitCode = await main();
