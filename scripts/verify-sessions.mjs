import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('../', import.meta.url));
const transcript = join(project, 'doc/transcript');
const temp = await mkdtemp(join(tmpdir(), 'svg-transcripts-'));
const cwd = join(temp, 'session');
const baseline = join(temp, 'final');
const git = (...args) => execFileSync('git', args, { cwd: project });
const compiled = [join(project, 'dist/src/bootstrap/main.js')];
const source = ['--import', import.meta.resolve('tsx'), join(project, 'src/bootstrap/main.ts')];
const phase1 = ['--import', import.meta.resolve('tsx'), join(baseline, 'src/bootstrap/main.ts')];
const config = ['--config', join(project, 'plugins.config.json')];
const bare = ['--config', join(transcript, 'base.config.json')];

async function makeBaseline() {
  const paths = git('ls-tree', '-r', '--name-only', 'final', 'src', 'package.json', 'tsconfig.json').toString().trim().split('\n');
  for (const file of paths) {
    const target = join(baseline, file);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, git('show', 'final:' + file));
  }
  await symlink(join(project, 'node_modules'), join(baseline, 'node_modules'), 'junction');
}

async function reset(session) {
  await rm(cwd, { recursive: true, force: true });
  await mkdir(cwd);
  if (session === 'cli-plugins') {
    for (const name of ['docs','plugins']) await mkdir(join(cwd, name));
    for (const name of ['.hidden','demo.svg','package.json']) await writeFile(join(cwd, name), '');
  } else if (session === 'cli-1') {
    await mkdir(join(cwd, 'examples'));
    await writeFile(join(cwd,'examples/other.svg'), await readFile(join(transcript, 'fixtures/other.svg')));
  }
}

async function replay(session, inputPath, outputFile, launches) {
  const input = await readFile(inputPath);
  const expected = await readFile(join(transcript, session + '.expected'));
  let saved;
  for (const [name, argv] of launches) {
    await reset(session);
    const output = execFileSync(process.execPath, argv, { cwd, input });
    assert.deepEqual(output.toString(), expected.toString(), session + ' stdout: ' + name);
    if (outputFile) {
      const svg = await readFile(join(cwd, outputFile));
      if (saved) assert.deepEqual(svg, saved, session + ' SVG: ' + name);
      saved = svg;
    }
  }
  console.log(session + ' ✓ ' + launches.map(([name]) => name).join(', '));
}

const baseRuns = [['final',phase1],['A/base',[...compiled,'--base']],['B/base',[...compiled,...bare]]];
const fullRuns = [['A/JS',compiled],['B/JS',[...compiled,...config]],['A/TS',source],['B/TS',[...source,...config]]];
try {
  await makeBaseline();
  await replay('cli-1', join(transcript,'cli-1.txt'),'demo.svg',baseRuns);
  await replay('flowchart',join(project,'examples/flowchart.commands'),'flowchart.svg',baseRuns);
  await replay('cli-box',join(transcript,'cli-box.txt'),'flowchart-box.svg',fullRuns);
  await replay('cli-plugins',join(transcript,'cli-plugins.txt'),undefined,fullRuns);
  await replay('box-only',join(transcript,'cli-box.txt'),'flowchart-box.svg',
    [['B/box only',[...compiled,'--config',join(transcript,'box.config.json')]]]);
} finally { await rm(temp,{recursive:true,force:true}); }
