#!/usr/bin/env node
// Runs every automated check and writes the results down, so the numbers for the report are never typed by hand.
//
//   npm run test:report                 (in backend/ or frontend/)   or   node test/test-report.mjs
//
// Options
//   --only=backend | --only=frontend    run one side only (the other side's last numbers are kept in the report)
//   --roles                             also run the role check (needs the backend running with sample data)
//   --roles-url=http://localhost:3001   where the backend is (default http://localhost:3001)
//   --no-write                          print the summary, change no files
//
// Writes (overwritten every run):  docs/test-results/latest.md
// Appends (one line per run):      docs/test-results/history.csv
//
// What runs: backend lint, unit tests, e2e tests; frontend lint, tests; optional role check.
// The builds are not run here (CI does that, and the frontend build needs Google Fonts).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'docs', 'test-results');
const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const value = (name) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const only = value('only');
const wantBackend = only !== 'frontend';
const wantFrontend = only !== 'backend';
const wantRoles = flag('roles') && wantBackend;
const rolesUrl = value('roles-url') ?? 'http://localhost:3001';
const write = !flag('no-write');

const tmp = mkdtempSync(path.join(tmpdir(), 'fms-test-report-'));
const isWin = process.platform === 'win32';
const npx = isWin ? 'npx.cmd' : 'npx';
const npm = isWin ? 'npm.cmd' : 'npm';

function run(cmd, cmdArgs, cwd, env = {}) {
  const started = Date.now();
  const r = spawnSync(cmd, cmdArgs, { cwd, env: { ...process.env, CI: '1', FORCE_COLOR: '0', ...env }, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, shell: isWin });
  return { code: r.status ?? 1, out: `${r.stdout ?? ''}${r.stderr ?? ''}`, ms: Date.now() - started };
}

const log = (msg) => console.log(msg);
const ms = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1)} s` : `${Math.round(n)} ms`);

// ---------------------------------------------------------------- vitest
function vitest(label, cwd, configArgs = []) {
  log(`  running ${label} ...`);
  const file = path.join(tmp, `${label.replace(/\W+/g, '-')}.json`);
  const r = run(npx, ['vitest', 'run', '--reporter=json', `--outputFile=${file}`, ...configArgs], cwd);
  if (!existsSync(file)) {
    return { label, ok: false, crashed: true, total: 0, passed: 0, failed: 0, skipped: 0, files: [], slowest: [], failures: [], ms: r.ms, note: r.out.split('\n').slice(-15).join('\n') };
  }
  const j = JSON.parse(readFileSync(file, 'utf8'));
  const files = [];
  const all = [];
  const failures = [];
  for (const f of j.testResults ?? []) {
    const rel = path.relative(cwd, f.name).split(path.sep).join('/');
    const tests = f.assertionResults ?? [];
    const passed = tests.filter((t) => t.status === 'passed').length;
    const failed = tests.filter((t) => t.status === 'failed').length;
    files.push({ file: rel, total: tests.length, passed, failed });
    for (const t of tests) {
      all.push({ file: rel, name: t.fullName ?? t.title, ms: t.duration ?? 0 });
      if (t.status === 'failed') failures.push({ file: rel, name: t.fullName ?? t.title, message: (t.failureMessages ?? []).join('\n').split('\n').slice(0, 6).join('\n') });
    }
    if (f.status === 'failed' && tests.length === 0) failures.push({ file: rel, name: '(the file could not run)', message: String(f.message ?? '').split('\n').slice(0, 6).join('\n') });
  }
  all.sort((a, b) => b.ms - a.ms);
  files.sort((a, b) => a.file.localeCompare(b.file));
  const failedFiles = (j.testResults ?? []).filter((f) => f.status === 'failed' && (f.assertionResults ?? []).length === 0).length;
  return {
    label,
    ok: j.success === true,
    total: j.numTotalTests ?? 0,
    passed: j.numPassedTests ?? 0,
    failed: (j.numFailedTests ?? 0) + failedFiles,
    skipped: (j.numPendingTests ?? 0) + (j.numTodoTests ?? 0),
    files,
    slowest: all.slice(0, 5),
    failures,
    ms: r.ms,
  };
}

function lint(label, cwd) {
  log(`  running ${label} ...`);
  const r = run(npm, ['run', 'lint', '--silent'], cwd);
  const issues = r.out.split('\n').filter((l) => /error|warning/i.test(l) && !/^\s*$/.test(l)).slice(0, 8);
  return { label, ok: r.code === 0, ms: r.ms, note: r.code === 0 ? '' : issues.join('\n') };
}

// ---------------------------------------------------------------- role check
async function reachable(url) {
  try {
    const res = await fetch(`${url}/health`, { signal: AbortSignal.timeout(3000) });
    return res.ok;
  } catch {
    return false;
  }
}

async function roleCheck() {
  log('  running role check ...');
  if (!(await reachable(rolesUrl))) return { ran: false, why: `no backend answered at ${rolesUrl}/health` };
  const r = run(process.execPath, ['scripts/role-check.mjs'], path.join(ROOT, 'backend'), { BASE_URL: rolesUrl });
  const m = /(\d+) passed, (\d+) failed, (\d+) skipped \((\d+) checks\)/.exec(r.out);
  if (!m) return { ran: false, why: 'the role check stopped before it finished', note: r.out.split('\n').slice(-8).join('\n') };
  const failures = [];
  const at = r.out.indexOf('Failed checks:');
  if (at >= 0) failures.push(...r.out.slice(at).split('\n').slice(1).filter(Boolean).slice(0, 12));
  const t = /median (\d+) ms, slowest (\d+) ms/.exec(r.out);
  return { ran: true, passed: +m[1], failed: +m[2], skipped: +m[3], checks: +m[4], median: t ? +t[1] : null, slowest: t ? +t[2] : null, failures, ms: r.ms };
}

// ---------------------------------------------------------------- previous run (kept for the side that did not run)
function previousRow() {
  const csv = path.join(OUT_DIR, 'history.csv');
  if (!existsSync(csv)) return null;
  const lines = readFileSync(csv, 'utf8').trim().split('\n');
  if (lines.length < 2) return null;
  const head = lines[0].split(',');
  const row = lines.at(-1).split(',');
  return Object.fromEntries(head.map((h, i) => [h, row[i]]));
}

const git = (...a) => {
  const r = spawnSync('git', a, { cwd: ROOT, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : '';
};

// ---------------------------------------------------------------- main
async function main() {
  log('FMS test report');
  const res = { backendLint: null, unit: null, e2e: null, frontendLint: null, frontend: null, roles: null };
  if (wantBackend) {
    res.backendLint = lint('backend lint', path.join(ROOT, 'backend'));
    res.unit = vitest('backend unit', path.join(ROOT, 'backend'));
    res.e2e = vitest('backend e2e', path.join(ROOT, 'backend'), ['--config', './vitest.config.e2e.ts']);
  }
  if (wantFrontend) {
    res.frontendLint = lint('frontend lint', path.join(ROOT, 'frontend'));
    res.frontend = vitest('frontend', path.join(ROOT, 'frontend'));
  }
  if (wantRoles) res.roles = await roleCheck();

  const now = new Date();
  const bangkok = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Bangkok', dateStyle: 'short', timeStyle: 'medium' }).format(now);
  const commit = git('rev-parse', '--short', 'HEAD') || 'unknown';
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD') || 'unknown';
  const dirty = git('status', '--porcelain') !== '';

  const frac = (r) => (r ? `${r.passed}/${r.total}` : '');
  const failedCount =
    (res.unit?.failed ?? 0) + (res.e2e?.failed ?? 0) + (res.frontend?.failed ?? 0) + (res.roles?.ran ? res.roles.failed : 0) +
    [res.backendLint, res.frontendLint].filter((l) => l && !l.ok).length;
  const prev = previousRow();
  const keep = (mine, col) => (mine !== '' && mine !== null && mine !== undefined ? mine : (prev?.[col] ?? ''));
  const row = {
    date: bangkok,
    commit: `${commit}${dirty ? '+' : ''}`,
    branch,
    backend_unit: keep(frac(res.unit), 'backend_unit'),
    backend_e2e: keep(frac(res.e2e), 'backend_e2e'),
    backend_roles: keep(res.roles?.ran ? `${res.roles.passed}/${res.roles.checks}` : '', 'backend_roles'),
    frontend: keep(frac(res.frontend), 'frontend'),
    lint: [res.backendLint, res.frontendLint].filter(Boolean).every((l) => l.ok) ? 'ok' : 'FAIL',
    failures: failedCount,
  };

  // ---- console summary
  log('');
  const line = (name, r) => log(`  ${r.ok ? 'PASS' : 'FAIL'}  ${name.padEnd(14)} ${r.total !== undefined ? `${r.passed}/${r.total} tests` : ''} (${ms(r.ms)})`);
  for (const r of [res.backendLint, res.frontendLint]) if (r) log(`  ${r.ok ? 'PASS' : 'FAIL'}  ${r.label.padEnd(14)} (${ms(r.ms)})`);
  for (const r of [res.unit, res.e2e, res.frontend]) if (r) line(r.label, r);
  if (res.roles) log(res.roles.ran ? `  ${res.roles.failed ? 'FAIL' : 'PASS'}  role check     ${res.roles.passed}/${res.roles.checks} checks (${res.roles.skipped} skipped)` : `  SKIP  role check     ${res.roles.why}`);
  log(failedCount === 0 ? '\nAll green.' : `\n${failedCount} problem(s). See the report for details.`);

  if (!write) return failedCount === 0 ? 0 : 1;

  // ---- latest.md
  const md = [];
  md.push('# Latest test results', '');
  md.push(`Written by \`node test/test-report.mjs\`. Every run overwrites this file; \`history.csv\` keeps one line per run.`, '');
  md.push(`| | |`, `| --- | --- |`);
  md.push(`| Run at | ${bangkok} (Bangkok) |`, `| Commit | \`${commit}\`${dirty ? ' (with uncommitted changes)' : ''} on \`${branch}\` |`);
  md.push(`| Result | ${failedCount === 0 ? '**All green**' : `**${failedCount} problem(s)**`} |`, '');

  md.push('## Summary', '', '| Check | Result | Time | What it covers |', '| --- | --- | --- | --- |');
  const cover = {
    'backend lint': 'oxlint with type checking on `src/` and `test/`',
    'backend unit': 'services, helpers, DTOs and controllers with the database replaced by stubs',
    'backend e2e': 'real HTTP requests through the whole Nest app (guards, validation, roles), database stubbed',
    'frontend lint': 'eslint (Next.js rules)',
    frontend: 'helpers, the API client (token refresh), components, PDF rendering',
  };
  const sum = (name, r) => md.push(`| ${name} | ${r.ok ? 'PASS' : '**FAIL**'}${r.total !== undefined ? ` ${r.passed}/${r.total}${r.skipped ? `, ${r.skipped} skipped` : ''}` : ''} | ${ms(r.ms)} | ${cover[name] ?? ''} |`);
  if (res.backendLint) sum('backend lint', res.backendLint);
  if (res.unit) sum('backend unit', res.unit);
  if (res.e2e) sum('backend e2e', res.e2e);
  if (res.frontendLint) sum('frontend lint', res.frontendLint);
  if (res.frontend) sum('frontend', res.frontend);
  if (res.roles) {
    md.push(res.roles.ran
      ? `| role check | ${res.roles.failed ? '**FAIL**' : 'PASS'} ${res.roles.passed}/${res.roles.checks}, ${res.roles.skipped} skipped | ${ms(res.roles.ms)} | a live backend as Admin and as User (\`npm run check:roles\`) |`
      : `| role check | not run | | ${res.roles.why} |`);
  } else if (wantBackend) {
    md.push('| role check | not run | | add `--roles` with a backend running on sample data |');
  }
  if (only) md.push('', `> Only the ${only} side ran this time. The other side is not in this report; see the last line of \`history.csv\` for its previous numbers.`);

  for (const r of [res.unit, res.e2e, res.frontend]) {
    if (!r) continue;
    md.push('', `## ${r.label}`, '');
    if (r.crashed) { md.push('The test runner did not produce a result.', '', '```', r.note, '```'); continue; }
    md.push('| File | Tests | Failed |', '| --- | ---: | ---: |');
    for (const f of r.files) md.push(`| \`${f.file}\` | ${f.total} | ${f.failed || ''} |`);
    md.push('', `Slowest tests: ${r.slowest.map((t) => `${t.name.slice(0, 70)} (${ms(t.ms)})`).join('; ') || 'none'}`);
  }
  if (res.roles?.ran) {
    md.push('', '## Role check', '', `${res.roles.passed} passed, ${res.roles.failed} failed, ${res.roles.skipped} skipped.`);
    if (res.roles.median !== null) md.push('', `Response time for \`GET /quotation\` over 15 calls: median ${res.roles.median} ms, slowest ${res.roles.slowest} ms (the spec asks for under 300 ms).`);
  }

  const problems = [res.backendLint, res.frontendLint].filter((l) => l && !l.ok).map((l) => `- **${l.label}**\n\n  \`\`\`\n${l.note.split('\n').map((x) => `  ${x}`).join('\n')}\n  \`\`\``);
  for (const r of [res.unit, res.e2e, res.frontend]) for (const f of r?.failures ?? []) problems.push(`- **${r.label}**: \`${f.file}\` > ${f.name}\n\n  \`\`\`\n${f.message.split('\n').map((x) => `  ${x}`).join('\n')}\n  \`\`\``);
  for (const f of res.roles?.failures ?? []) problems.push(`- **role check**: ${f.trim()}`);
  md.push('', '## Failures', '', problems.length ? problems.join('\n') : 'None.', '');

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(path.join(OUT_DIR, 'latest.md'), md.join('\n'));

  // ---- history.csv
  const csv = path.join(OUT_DIR, 'history.csv');
  const head = Object.keys(row).join(',');
  if (!existsSync(csv)) writeFileSync(csv, `${head}\n`);
  appendFileSync(csv, `${Object.values(row).join(',')}\n`);
  log(`\nWrote docs/test-results/latest.md and added a line to history.csv`);
  return failedCount === 0 ? 0 : 1;
}

main().then((code) => process.exit(code), (err) => { console.error(err); process.exit(2); });
