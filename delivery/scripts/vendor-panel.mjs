// Copies Fournée's four-step panel into an app, from the one list Fournée owns (delivery/panel-files.json):
//   node delivery/scripts/vendor-panel.mjs <outDir>
// The folder is emptied and refilled. It also gets:
//   FOURNEE_VERSION    "<version> <short commit>", e.g. "1.8.0 77d0b5a" (a trailing "+dirty" if Fournée had uncommitted panel changes)
//   panel-files.json   the copied names in load order, which load-panel.js reads, so an app never lists Fournée's files itself
// Never edit the copies; change Fournée and run this again.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const FOURNEE = resolve(here, '../..');
export const MANIFEST = JSON.parse(readFileSync(join(FOURNEE, 'delivery/panel-files.json'), 'utf8'));
export const ALL = [...MANIFEST.scripts, ...MANIFEST.styles, ...MANIFEST.extras];

const git = (args) => {
  try { return execFileSync('git', ['-C', FOURNEE, ...args], { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }).trim(); }
  catch { return ''; }
};

/** Which build makes a missing file, so the error can say what to run. */
function buildFor(path) {
  if (path.startsWith('frosting/dist/')) return 'npm --prefix frosting run build';
  if (path.startsWith('fontdant/dist/')) return 'npm --prefix fontdant run build';
  if (path.startsWith('delivery/dist/')) return 'npm --prefix delivery run build';
  return null;
}

/** Files the manifest lists that are not there, each with the build that makes it (or null for a source file). */
export function missing(root = FOURNEE) {
  return ALL.filter(([from]) => !existsSync(join(root, from))).map(([from]) => ({ from, build: buildFor(from) }));
}

export function version() {
  return JSON.parse(readFileSync(join(FOURNEE, 'package.json'), 'utf8')).version;
}

/** Copies the panel into outDir. Returns { version, commit, dirty, files }. Throws with a readable message when files are missing. */
export function vendor(outDir) {
  const gone = missing();
  if (gone.length) {
    const builds = [...new Set(gone.map((g) => g.build).filter(Boolean))];
    const lines = gone.map((g) => `  ${g.from}${g.build ? `  (made by: ${g.build})` : '  (source file missing from Fournée)'}`);
    throw new Error(`Fournée is missing ${gone.length} panel file(s):\n${lines.join('\n')}` +
      (builds.length ? `\nRun in ${FOURNEE}:\n  ${builds.join('\n  ')}` : ''));
  }
  const out = resolve(outDir);
  const up = relative(out, FOURNEE);
  if (!up || (!up.startsWith('..') && !isAbsolute(up))) {
    throw new Error(`Refusing to empty ${out}: it contains Fournée itself.`);
  }
  const dirty = git(['status', '--porcelain', '--', 'frosting', 'fontdant', 'kitchen', 'delivery']);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const [from, as] of ALL) copyFileSync(join(FOURNEE, from), join(out, as));
  const v = version(), commit = git(['rev-parse', '--short', 'HEAD']) || 'unknown';
  const stamp = `${v} ${commit}${dirty ? '+dirty' : ''}`;
  writeFileSync(join(out, 'FOURNEE_VERSION'), `${stamp}\n`);
  const names = (list) => list.map(([, as]) => as);
  writeFileSync(join(out, 'panel-files.json'), JSON.stringify({
    fournee: stamp,
    scripts: names(MANIFEST.scripts),
    styles: names(MANIFEST.styles),
    extras: names(MANIFEST.extras),
  }, null, 2) + '\n');
  return { version: v, commit, dirty, files: ALL.length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const outDir = process.argv[2];
  if (!outDir) {
    console.error('Usage: node delivery/scripts/vendor-panel.mjs <outDir>');
    process.exit(2);
  }
  try {
    const r = vendor(outDir);
    if (r.dirty) console.warn(`Warning: Fournée has uncommitted changes under frosting/, fontdant/, kitchen/ or delivery/; the copy is marked "+dirty":\n${r.dirty}`);
    console.log(`panel: ${MANIFEST.scripts.length} scripts, ${MANIFEST.styles.length} styles, ${MANIFEST.extras.length} extras from Fournée ${r.version} ${r.commit} into ${resolve(outDir)}`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
