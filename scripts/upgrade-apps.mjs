// Fournée upgrade tool (v1.8, spec C4). Finds the apps that carry a copy of Fournée, shows how far behind each is,
// and updates the ones you pick, each on a new branch in its own git worktree, then runs the app's tests. Never pushes,
// never touches an app's main checkout or its uncommitted files.
//
//   node scripts/upgrade-apps.mjs              list, then ask which numbers to update (Enter for none)
//   node scripts/upgrade-apps.mjs --list       list only (read-only)
//   node scripts/upgrade-apps.mjs --dry-run    list, ask, then print what would run, without doing it
//   options: --root <dir> (where to look, default: the folder Fournée's own checkout sits in)   --pick 1,3 | all (answer the question up front)
//            --worktrees <dir> (where worktrees go, default <temp>/fournee-upgrade)
//
// An app says how it updates in its package.json:  "fournee": { "update": "npm run theme:update", "test": "npm test" }
// (root or web/), or, with no package.json, in a fournee.json at its root: { "update": "…", "test": "…" }. Without that, a "theme:update" script in the root or web/ package.json is used, with that package's
// "test" script as the test. Commands run in the worktree with FOURNEE_DIR and FOURNEE set to this Fournée checkout.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const FOURNEE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const VERSION_FILES = ['FOURNEE_VERSION', 'FOURNEE-VERSION.txt'];
const SKIP_DIRS = new Set(['node_modules', '.git', 'worktrees', '.worktrees', 'bower_components', '__pycache__', '.venv', 'venv']);
const MAX_DEPTH = 5;
const COAUTHOR = 'Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>';

// folders below an app (up to 3 deep) with their own package-lock.json and no node_modules yet: tool packages the tests use
function nestedLocks(dir, depth = 0, out = []) {
  if (depth > 3) return out;
  let names = [];
  try { names = readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const d of names) {
    if (!d.isDirectory() || SKIP_DIRS.has(d.name) || d.name.startsWith('.')) continue;
    const sub = join(dir, d.name);
    if (existsSync(join(sub, 'package-lock.json')) && !existsSync(join(sub, 'node_modules'))) out.push(sub);
    nestedLocks(sub, depth + 1, out);
  }
  return out;
}

// ── args ──
function parseArgs(argv) {
  const a = { root: join(dirname(fileURLToPath(import.meta.url)), '..', '..'), list: false, dryRun: false, pick: null, worktrees: join(tmpdir(), 'fournee-upgrade'), help: false };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--list') a.list = true;
    else if (k === '--dry-run') a.dryRun = true;
    else if (k === '--root') a.root = argv[++i];
    else if (k === '--pick') a.pick = argv[++i] ?? '';
    else if (k === '--worktrees') a.worktrees = argv[++i];
    else if (k === '-h' || k === '--help') a.help = true;
    else { console.error(`Unknown option: ${k}`); process.exit(2); }
  }
  a.root = resolve(a.root);
  a.worktrees = resolve(a.worktrees);
  return a;
}

// ── child processes (always hidden on Windows) ──
function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], ...opts });
  return { ok: r.status === 0, status: r.status, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() || (r.error ? String(r.error.message) : '') };
}
const git = (dir, args) => run('git', ['--no-optional-locks', '-C', dir, ...args]);
function shell(command, cwd, env) {
  const r = spawnSync(command, { cwd, env, shell: true, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
  return { ok: r.status === 0, status: r.status, out: ((r.stdout || '') + (r.stderr || '')).trim() };
}

// ── Fournée itself ──
function fourneeNow() {
  const version = JSON.parse(readFileSync(join(FOURNEE, 'package.json'), 'utf8')).version;
  const commit = git(FOURNEE, ['rev-parse', '--short', 'HEAD']).out || 'unknown';
  const dirty = git(FOURNEE, ['status', '--porcelain', '--', 'frosting', 'fontdant', 'kitchen', 'delivery']).out;
  return { version, commit, dirty };
}

/** "1.8.0 77d0b5a", "77d0b5a", "Built from Fournee commit 77d0b5a…", a full sha → { version, commit, raw }. */
export function parseStamp(text) {
  const raw = String(text || '').trim().split(/\r?\n/)[0].trim();
  const v = /(?:^|\s)v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)(?=\s|$|\+)/.exec(raw);
  const c = /(?:^|[\s:])([0-9a-f]{7,40})(?=\+dirty|\s|$|\.)/i.exec(raw);
  return { version: v ? v[1] : null, commit: c ? c[1].toLowerCase() : null, dirty: /\+dirty/.test(raw), raw };
}

/** How many Fournée commits the app's commit is behind HEAD: a number, or null when Fournée doesn't know the commit. */
function behind(commit) {
  if (!commit) return null;
  if (!git(FOURNEE, ['cat-file', '-e', `${commit}^{commit}`]).ok) return null;
  const r = git(FOURNEE, ['rev-list', '--count', `${commit}..HEAD`]);
  return r.ok ? Number(r.out) : null;
}

// ── scan ──
function* walk(dir, depth) {
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    if (e.isFile() && VERSION_FILES.includes(e.name)) yield join(dir, e.name);
  }
  if (depth >= MAX_DEPTH) return;
  for (const e of entries) {
    if (!e.isDirectory() || SKIP_DIRS.has(e.name) || e.name.startsWith('.')) continue;
    const sub = join(dir, e.name);
    if (resolve(sub) === FOURNEE) continue;
    // a folder whose .git is a file is a linked worktree or submodule checkout: not an app's own copy
    try { if (statSync(join(sub, '.git')).isFile()) continue; } catch { /* no .git: fine */ }
    yield* walk(sub, depth + 1);
  }
}

export function scan(root) {
  const apps = new Map();
  for (const file of walk(root, 0)) {
    const dir = dirname(file);
    const top = git(dir, ['rev-parse', '--show-toplevel']);
    const repo = top.ok ? resolve(top.out) : null;
    if (repo === FOURNEE) continue;
    if (repo && git(repo, ['check-ignore', '-q', relative(repo, file).split(sep).join('/')]).ok) continue; // build output, not the app's copy
    const key = repo || dir;
    if (!apps.has(key)) apps.set(key, { name: basename(key), repo, files: [] });
    const stamp = parseStamp(readFileSync(file, 'utf8'));
    apps.get(key).files.push({ path: file, rel: relative(key, file).split(sep).join('/'), ...stamp, behind: behind(stamp.commit) });
  }
  const list = [...apps.values()].sort((a, b) => a.name.localeCompare(b.name));
  for (const app of list) {
    if (app.repo) {
      const st = git(app.repo, ['status', '--porcelain']);
      app.dirty = st.ok ? st.out.split('\n').filter(Boolean).length : null;
      app.branch = git(app.repo, ['rev-parse', '--abbrev-ref', 'HEAD']).out || '?';
    }
    app.how = updateCommand(app.repo || '');
  }
  return list;
}

/** The app's update and test commands, from package.json "fournee", else a theme:update script (root or web/). */
export function updateCommand(repo) {
  if (!repo) return null;
  // apps without a package.json (Python and the like) can say the same in a fournee.json at their root
  const fj = join(repo, 'fournee.json');
  if (existsSync(fj)) {
    try {
      const f = JSON.parse(readFileSync(fj, 'utf8'));
      if (f.update) return { dir: f.dir || '', update: f.update, test: f.test || null, from: 'fournee.json' };
    } catch { /* unreadable: fall through */ }
  }
  for (const sub of ['', 'web']) {
    const pj = join(repo, sub, 'package.json');
    if (!existsSync(pj)) continue;
    let pkg;
    try { pkg = JSON.parse(readFileSync(pj, 'utf8')); } catch { continue; }
    if (pkg.fournee && pkg.fournee.update) {
      return { dir: sub, update: pkg.fournee.update, test: pkg.fournee.test || null, from: `${sub ? sub + '/' : ''}package.json "fournee"` };
    }
  }
  for (const sub of ['', 'web']) {
    const pj = join(repo, sub, 'package.json');
    if (!existsSync(pj)) continue;
    let pkg;
    try { pkg = JSON.parse(readFileSync(pj, 'utf8')); } catch { continue; }
    const s = pkg.scripts || {};
    if (s['theme:update']) {
      return { dir: sub, update: 'npm run theme:update', test: s.test ? 'npm test' : null, from: `${sub ? sub + '/' : ''}package.json "theme:update"` };
    }
  }
  return null;
}

// ── table ──
function describeFile(f) {
  const on = [f.version, f.commit && f.commit.slice(0, 7)].filter(Boolean).join(' ') || `"${f.raw.slice(0, 40)}"`;
  const b = f.commit == null ? 'no commit recorded' : f.behind == null ? 'unknown commit' : f.behind === 0 ? 'up to date' : `${f.behind} behind`;
  return { on, b };
}

function table(apps, now) {
  const rows = [['#', 'App', 'Copy', 'On', 'Fournée commits behind', 'Uncommitted', 'Updates with']];
  apps.forEach((app, i) => {
    app.files.forEach((f, j) => {
      const d = describeFile(f);
      rows.push([
        j ? '' : String(i + 1), j ? '' : app.name, f.rel, d.on, d.b,
        j ? '' : app.repo ? (app.dirty ? `yes (${app.dirty})` : app.dirty === 0 ? 'no' : '?') : 'not a git repo',
        j ? '' : app.how ? `${app.how.update}${app.how.dir ? ` (in ${app.how.dir}/)` : ''}` : 'no update command',
      ]);
    });
  });
  const w = rows[0].map((_, c) => Math.max(...rows.map((r) => r[c].length)));
  const line = (r) => r.map((cell, c) => cell.padEnd(w[c])).join('  ').trimEnd();
  return [line(rows[0]), w.map((n) => '-'.repeat(n)).join('  '), ...rows.slice(1).map(line)].join('\n') +
    `\n\nFournée here: ${now.version} ${now.commit}${now.dirty ? ' (with uncommitted changes)' : ''}`;
}

function parsePick(answer, count) {
  const s = String(answer || '').trim().toLowerCase();
  if (!s) return [];
  if (s === 'all') return Array.from({ length: count }, (_, i) => i);
  const picks = new Set();
  for (const part of s.split(/[\s,]+/).filter(Boolean)) {
    const r = /^(\d+)(?:-(\d+))?$/.exec(part);
    if (!r) throw new Error(`"${part}" is not a number`);
    const a = Number(r[1]), b = r[2] ? Number(r[2]) : a;
    for (let n = Math.min(a, b); n <= Math.max(a, b); n++) {
      if (n < 1 || n > count) throw new Error(`there is no app ${n}`);
      picks.add(n - 1);
    }
  }
  return [...picks].sort((x, y) => x - y);
}

function ask(question) {
  return new Promise((res) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question, (ans) => { rl.close(); res(ans); });
  });
}

// ── upgrade one app ──
function freeBranch(repo, base) {
  let name = base;
  for (let n = 2; git(repo, ['rev-parse', '--verify', '--quiet', `refs/heads/${name}`]).ok; n++) name = `${base}-${n}`;
  return name;
}

function plan(app, now, worktreesDir) {
  const branch = freeBranch(app.repo, `fournee-${now.version}`);
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*/, '').replace('T', '-');
  const path = join(worktreesDir, `${app.name}-${now.version}-${stamp}`);
  const cwd = join(path, app.how.dir || '');
  return { branch, path, cwd, from: app.branch };
}

function upgrade(app, now, worktreesDir, dryRun) {
  const report = { app: app.name, ok: false };
  if (!app.repo) return { ...report, note: 'not a git repo: skipped' };
  if (!app.how) return { ...report, note: 'no update command (add "fournee": { "update": "…", "test": "…" } to its package.json): skipped' };
  const p = plan(app, now, worktreesDir);
  Object.assign(report, { branch: p.branch, worktree: p.path, from: p.from });
  const steps = [
    `git -C "${app.repo}" worktree add -b ${p.branch} "${p.path}" HEAD`,
    `(in ${p.cwd}) ${app.how.update}`,
    app.how.test ? `(in ${p.cwd}) ${app.how.test}` : '(no test command)',
    `git commit -m "chore: Fournée ${now.version}"`,
  ];
  if (dryRun) return { ...report, ok: true, dryRun: true, steps };

  mkdirSync(worktreesDir, { recursive: true });
  const add = git(app.repo, ['worktree', 'add', '-b', p.branch, p.path, 'HEAD']);
  if (!add.ok) return { ...report, note: `git worktree add failed: ${add.err}` };
  const env = { ...process.env, FOURNEE_DIR: FOURNEE, FOURNEE };

  // tests need the app's packages; a fresh worktree has none, so install them from the lockfile (never in the main checkout)
  // (no lockfile: install without writing one, so the branch only carries what the update changed)
  if (app.how.test && existsSync(join(p.cwd, 'package.json')) && !existsSync(join(p.cwd, 'node_modules'))) {
    let pkg = {};
    try { pkg = JSON.parse(readFileSync(join(p.cwd, 'package.json'), 'utf8')); } catch { /* unreadable: skip install */ }
    // npm workspaces keep their packages in the workspace folders, so a root with none of its own still needs the install
    const hasDeps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).length > 0 || !!pkg.workspaces;
    if (hasDeps) {
      const lock = existsSync(join(p.cwd, 'package-lock.json'));
      const cmd = lock ? 'npm ci --no-audit --no-fund' : 'npm install --no-save --no-package-lock --no-audit --no-fund';
      const inst = shell(cmd, p.cwd, env);
      if (!inst.ok) report.installNote = `${cmd} failed (exit ${inst.status}); tests may fail: ${inst.out.slice(-400)}`;
    }
    // a tool folder with its own lockfile (e.g. scripts/look-check) that the tests run: install it the same way
    for (const sub of nestedLocks(p.cwd)) {
      const inst = shell('npm ci --no-audit --no-fund', sub, env);
      if (!inst.ok) report.installNote = (report.installNote ? report.installNote + '\n' : '') + `npm ci in ${relative(p.cwd, sub)} failed (exit ${inst.status}); tests may fail`;
    }
  }

  const up = shell(app.how.update, p.cwd, env);
  if (!up.ok) return { ...report, note: `update command failed (exit ${up.status}):\n${up.out.slice(-1500)}` };

  let tests = 'none';
  if (app.how.test) {
    const t = shell(app.how.test, p.cwd, env);
    tests = t.ok ? 'passed' : 'failed';
    if (!t.ok) report.testOutput = t.out.slice(-1500);
  }
  report.tests = tests;

  // commit only tracked-or-new files that are not ignored (node_modules etc. stay out)
  git(p.path, ['add', '-A']);
  const staged = git(p.path, ['diff', '--cached', '--name-only']).out.split('\n').filter(Boolean);
  if (!staged.length) {
    git(app.repo, ['worktree', 'remove', '--force', p.path]);
    git(app.repo, ['branch', '-D', p.branch]);
    return { ...report, ok: true, note: 'already current: the update changed nothing (worktree and branch removed)', branch: null, worktree: null };
  }
  const was = [...new Set(app.files.map((f) => [f.version, f.commit].filter(Boolean).join(' ') || f.raw))].join(', ');
  const msg = [
    `chore: Fournée ${now.version}`,
    '',
    `Fournée ${was} -> ${now.version} ${now.commit}${now.dirty ? ' (Fournée had uncommitted changes)' : ''}.`,
    `Updated with \`${app.how.update}\`${app.how.dir ? ` in ${app.how.dir}/` : ''}; ${staged.length} file(s) changed.`,
    `Tests: ${tests}${app.how.test ? ` (\`${app.how.test}\`)` : ''}.`,
    '',
    COAUTHOR,
  ].join('\n');
  const c = git(p.path, ['commit', '-q', '-m', msg]);
  if (!c.ok) return { ...report, note: `git commit failed: ${c.err}` };
  report.commit = git(p.path, ['rev-parse', '--short', 'HEAD']).out;
  report.files = staged.length;
  report.ok = tests !== 'failed';
  return report;
}

function printReport(r) {
  const lines = [`\n${r.ok ? 'OK  ' : 'NOTE'} ${r.app}`];
  if (r.dryRun) {
    lines.push(`  would create branch ${r.branch} from ${r.from}, worktree ${r.worktree}`);
    for (const s of r.steps) lines.push(`  would run: ${s}`);
  } else {
    if (r.branch) lines.push(`  branch:   ${r.branch} (from ${r.from})${r.commit ? `, commit ${r.commit}, ${r.files} file(s)` : ''}`);
    if (r.tests) lines.push(`  tests:    ${r.tests}`);
    if (r.worktree) lines.push(`  worktree: ${r.worktree}`);
    if (r.installNote) lines.push(`  ${r.installNote}`);
    if (r.note) lines.push(`  ${r.note.replace(/\n/g, '\n  ')}`);
    if (r.testOutput) lines.push(`  test output (end):\n    ${r.testOutput.replace(/\n/g, '\n    ')}`);
  }
  console.log(lines.join('\n'));
}

// ── main ──
async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n'));
    return;
  }
  const now = fourneeNow();
  console.log(`Looking for apps with a Fournée copy under ${args.root} …\n`);
  const apps = scan(args.root);
  if (!apps.length) { console.log('No FOURNEE_VERSION files found.'); return; }
  console.log(table(apps, now));
  if (now.dirty) console.log('Warning: Fournée has uncommitted changes under frosting/, fontdant/, kitchen/ or delivery/; copies made now will not match a commit.');
  if (args.list) return;

  let picks;
  try {
    const answer = args.pick != null ? args.pick : await ask(`\nWhich apps should get Fournée ${now.version} ${now.commit}? Numbers (e.g. 1 3), "all", or Enter for none: `);
    picks = parsePick(answer, apps.length);
  } catch (e) {
    console.log(`Nothing done: ${e.message}.`);
    process.exitCode = 2;
    return;
  }
  if (!picks.length) { console.log('Nothing chosen; nothing changed.'); return; }

  const results = picks.map((i) => upgrade(apps[i], now, args.worktrees, args.dryRun));
  results.forEach(printReport);
  const done = results.filter((r) => r.commit).length;
  console.log(args.dryRun
    ? `\nDry run: nothing was changed.`
    : `\n${done} app(s) committed on a new branch. Nothing was pushed. Review each worktree, then merge the branch in the app and remove the worktree (git worktree remove <path>).`);
  if (results.some((r) => !r.ok)) process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(e.stack || String(e)); process.exit(1); });
}
