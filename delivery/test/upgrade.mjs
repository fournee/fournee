// scripts/upgrade-apps.mjs against a fake projects folder (--root): two tiny git repos with FOURNEE_VERSION files.
//   --list shows both (behind count from Fournée's history, "unknown commit", uncommitted changes) and changes nothing;
//   --dry-run --pick shows the plan and creates no branch; a real --pick run commits on fournee-<version> in a worktree,
//   runs the app's update and test commands there, and leaves the app's main checkout and its uncommitted file alone.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCRIPT = join(root, 'scripts', 'upgrade-apps.mjs');
const VERSION = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
let fails = 0, checks = 0;
const ok = (cond, msg, detail) => { checks++; if (!cond) { fails++; console.log(`FAIL ${msg}`); if (detail !== undefined) console.log(detail); } };
const sh = (cmd, args, cwd) => spawnSync(cmd, args, { cwd, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
const git = (cwd, ...args) => {
  const r = sh('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...args], cwd);
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr}`);
  return r.stdout.trim();
};
// A CI runner has no git identity, so the script's own commit gets one from the environment.
const gitId = { GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.invalid', GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.invalid', GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'commit.gpgsign', GIT_CONFIG_VALUE_0: 'false' };
const upgrade = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...gitId } });

// a Fournée commit two behind HEAD, if the history has one
const head = git(root, 'rev-parse', '--short', 'HEAD');
let old = null;
try { old = git(root, 'rev-parse', '--short', 'HEAD~2'); } catch { /* shallow clone */ }

const base = mkdtempSync(join(tmpdir(), 'fournee-upgrade-test-'));
const fake = join(base, 'GitHub'), wts = join(base, 'worktrees');
try {
  // app-one: web/package.json with theme:update (writes the new stamp) and a test script; behind by 2
  const a = join(fake, 'app-one');
  mkdirSync(join(a, 'web', 'static', 'theme'), { recursive: true });
  git(base, 'init', '-q', '-b', 'main', a);
  writeFileSync(join(a, 'web', 'package.json'), JSON.stringify({ name: 'app-one', private: true, scripts: {
    'theme:update': 'node update.mjs', test: 'node test.mjs' } }, null, 2));
  writeFileSync(join(a, 'web', 'update.mjs'),
    "import { writeFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process';\n" +
    "const c = execFileSync('git', ['-C', process.env.FOURNEE_DIR, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8', windowsHide: true }).trim();\n" +
    "writeFileSync('static/theme/FOURNEE_VERSION', `" + VERSION + " ${c}\\n`);\n");
  writeFileSync(join(a, 'web', 'test.mjs'), "import { readFileSync } from 'node:fs'; process.exit(readFileSync('static/theme/FOURNEE_VERSION','utf8').startsWith('" + VERSION + "') ? 0 : 1);\n");
  writeFileSync(join(a, 'web', 'static', 'theme', 'FOURNEE_VERSION'), `${old || head}\n`);
  writeFileSync(join(a, '.gitignore'), 'node_modules/\nbuild/\n');
  mkdirSync(join(a, 'web', 'build'), { recursive: true });
  writeFileSync(join(a, 'web', 'build', 'FOURNEE_VERSION'), 'ignored build copy\n');
  git(a, 'add', '-A'); git(a, 'commit', '-q', '-m', 'init');
  writeFileSync(join(a, 'notes.txt'), 'uncommitted work in progress\n');   // must stay untouched and out of the branch

  // app-two: a commit Fournée has never had, no update command, clean
  const b = join(fake, 'nested', 'app-two');
  mkdirSync(join(b, 'vendor'), { recursive: true });
  git(base, 'init', '-q', '-b', 'main', b);
  writeFileSync(join(b, 'vendor', 'FOURNEE-VERSION.txt'), 'Built from Fournee commit deadbee. Re-create with: node build.mjs\n');
  git(b, 'add', '-A'); git(b, 'commit', '-q', '-m', 'init');

  const branchesA = () => git(a, 'branch', '--format=%(refname:short)').split('\n').filter(Boolean);
  const statusA = () => git(a, 'status', '--porcelain');
  const before = { branches: branchesA(), status: statusA(), head: git(a, 'rev-parse', 'HEAD') };

  // --list
  const l = upgrade('--root', fake, '--list');
  ok(l.status === 0, '--list exits 0', l.stderr);
  const out = l.stdout;
  ok(/1\s+app-one\s+web\/static\/theme\/FOURNEE_VERSION/.test(out), '--list shows app-one and its copy', out);
  ok(/2\s+app-two\s+vendor\/FOURNEE-VERSION\.txt/.test(out), '--list shows app-two (legacy FOURNEE-VERSION.txt, nested folder)', out);
  // HEAD~2 is two first-parent steps back; after a merge more commits than that lie between, so count them as git does
  const n = old ? git(root, 'rev-list', '--count', `${old}..HEAD`).trim() : null;
  if (old) ok(new RegExp('app-one.*\\b' + n + ' behind\\b').test(out), `--list says app-one is ${n} Fournée commits behind`, out);
  ok(/app-two.*unknown commit/.test(out), '--list says app-two is on an unknown commit', out);
  ok(/app-one.*yes \(1\)/.test(out), '--list shows app-one has uncommitted changes', out);
  ok(/app-two.*\bno\b.*no update command/.test(out), '--list shows app-two is clean and has no update command', out);
  ok(/npm run theme:update \(in web\/\)/.test(out), '--list finds theme:update in web/package.json', out);
  ok(!/ignored build copy|web\/build/.test(out), '--list skips git-ignored copies', out);
  ok(JSON.stringify(branchesA()) === JSON.stringify(before.branches) && statusA() === before.status, '--list changes nothing');

  // --dry-run
  const d = upgrade('--root', fake, '--dry-run', '--pick', '1', '--worktrees', wts);
  ok(d.status === 0, '--dry-run exits 0', d.stdout + d.stderr);
  ok(new RegExp(`would create branch fournee-${VERSION.replace(/\./g, '\\.')} from main`).test(d.stdout), '--dry-run names the branch', d.stdout);
  ok(/would run: \(in .*web\) npm run theme:update/.test(d.stdout) && /would run: \(in .*web\) npm test/.test(d.stdout), '--dry-run lists the update and test commands', d.stdout);
  ok(JSON.stringify(branchesA()) === JSON.stringify(before.branches) && !existsSync(wts), '--dry-run creates no branch and no worktree');

  // bad answer → nothing
  const bad = upgrade('--root', fake, '--pick', '7', '--worktrees', wts);
  ok(bad.status !== 0 && /there is no app 7/.test(bad.stdout) && !existsSync(wts), 'a number that is not listed does nothing');

  // real run on app-one, and app-two (skipped: no update command)
  const r = upgrade('--root', fake, '--pick', '1,2', '--worktrees', wts);
  const branch = `fournee-${VERSION}`;
  ok(branchesA().includes(branch), `the real run creates branch ${branch}`, r.stdout + r.stderr);
  ok(/tests:\s+passed/.test(r.stdout), 'the app\'s tests ran and passed', r.stdout);
  ok(/app-two[\s\S]*no update command/.test(r.stdout), 'app-two is skipped with a reason', r.stdout);
  if (branchesA().includes(branch)) {
    const msg = git(a, 'log', '-1', '--format=%B', branch);
    ok(msg.startsWith(`chore: Fournée ${VERSION}`), 'commit subject is "chore: Fournée <version>"', msg);
    ok(new RegExp(`-> ${VERSION.replace(/\./g, '\\.')} ${head}`).test(msg), 'commit body lists the version change', msg);
    ok(/\n\nCo-Authored-By: Claude Opus 5\.5 <noreply@anthropic\.com>$/.test(msg), 'commit ends with a blank line and the Co-Authored-By line', msg);
    const changed = git(a, 'diff', '--name-only', 'main', branch);
    ok(changed === 'web/static/theme/FOURNEE_VERSION', 'the branch changes only what the update wrote', changed);
    ok(git(a, 'show', `${branch}:web/static/theme/FOURNEE_VERSION`).startsWith(`${VERSION} ${head}`), 'the branch holds the new stamp');
  }
  ok(git(a, 'rev-parse', 'HEAD') === before.head && git(a, 'rev-parse', '--abbrev-ref', 'HEAD') === 'main', "the app's main checkout stays on main at the same commit");
  ok(statusA() === before.status && readFileSync(join(a, 'notes.txt'), 'utf8').startsWith('uncommitted'), "the app's uncommitted file is untouched");
  ok(readFileSync(join(a, 'web', 'static', 'theme', 'FOURNEE_VERSION'), 'utf8').trim() === (old || head), "the app's own copy is unchanged");
  ok(!/push/i.test(git(a, 'reflog', '--all').toLowerCase()) && git(a, 'remote') === '', 'nothing was pushed (no remote touched)');

  // second run picks a free branch name
  const r2 = upgrade('--root', fake, '--dry-run', '--pick', '1', '--worktrees', wts);
  ok(new RegExp(`would create branch fournee-${VERSION.replace(/\./g, '\\.')}-2`).test(r2.stdout), 'a second run uses a free branch name', r2.stdout);

  // clean the worktrees we made
  for (const line of git(a, 'worktree', 'list', '--porcelain').split('\n')) {
    const p = line.startsWith('worktree ') && line.slice(9);
    if (p && p.replace(/\\/g, '/').toLowerCase() !== a.replace(/\\/g, '/').toLowerCase()) git(a, 'worktree', 'remove', '--force', p);
  }
} catch (e) {
  fails++;
  console.log(`FAIL upgrade test crashed: ${e.stack || e}`);
} finally {
  rmSync(base, { recursive: true, force: true });
}

console.log(fails ? `FAIL: ${fails} of ${checks} upgrade checks` : `PASS: upgrade.mjs - upgrade-apps.mjs --list, --dry-run and a real run on a fake GitHub folder (${checks} checks)`);
process.exit(fails ? 1 : 0);
