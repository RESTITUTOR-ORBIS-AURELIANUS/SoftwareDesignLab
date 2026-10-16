import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Tokenizer } from '../src/cli/Tokenizer.js';
import { CommandDispatcher } from '../src/cli/CommandDispatcher.js';
import { EditorApi } from '../src/application/EditorApi.js';
import { XmlSvgCodec } from '../src/infrastructure/XmlSvgCodec.js';
import { MemoryStore } from './MemoryStore.js';

const project = fileURLToPath(new URL('../', import.meta.url));

test('tokenizer preserves quoted spaces, empty text, escapes, colors and literal in', () => {
  const tokenizer = new Tokenizer();
  assert.deepEqual(tokenizer.parse('  # comment'), []);
  assert.deepEqual(tokenizer.parse('create text t 1 2 "in" in g').slice(-3), [{ value: 'in', quoted: true }, { value: 'in', quoted: false }, { value: 'g', quoted: false }]);
  assert.deepEqual(tokenizer.parse('"a \\" b" "" #abc').map(t => t.value), ['a " b', '', '#abc']);
  assert.deepEqual(tokenizer.parse('"C:\\tmp"').map(t => t.value), ['C:\\tmp']);
  assert.throws(() => tokenizer.parse('"unfinished'), /unclosed/);
});

test('CLI handles all creation schemas, set types, errors, comments and query formatting', async () => {
  const api = new EditorApi(new MemoryStore(), new XmlSvgCodec()), cli = new CommandDispatcher(api);
  assert.match((await cli.execute('move x 1 2'))[0]!, /^error: no document/);
  assert.match((await cli.execute('help'))[0]!, /^init/);
  assert.deepEqual(await cli.execute('init'), ['canvas 800x600 created']);
  assert.deepEqual(await cli.execute('create g g'), ['g#g created']);
  for (const command of ['create rect r -1 2 3 4 #abc in g', 'create circle c 1 2 3 red in g', 'create ellipse e 1 2 3 4 in g', 'create line l 1 2 3 4 black in g', 'create text t 1 2 "in" in g']) {
    assert.doesNotMatch((await cli.execute(command)).join('\n'), /error:/);
  }
  assert.deepEqual(await cli.execute('set t text "开始 <&>"'), ['text#t updated: text="开始 <&>"']);
  assert.match((await cli.execute('show t')).join('\n'), /parent=g#g/);
  assert.match((await cli.execute('tree')).join('\n'), /rect#r.*x=-1.*w=3.*fill=#abc/);
  assert.deepEqual(await cli.execute('create box x 1 2 3 4 title'), ['error: unknown shape type: box (is the plugin loaded?)']);
  assert.deepEqual(await cli.execute('set g x bad'), ['error: unknown attribute: x']);
  assert.deepEqual(await cli.execute('create circle n 0 0 1 in missing'), ['error: no such container: missing']);
  assert.deepEqual(await cli.execute('create circle n 0 0 1 in c'), ['error: not a container: c']);
  const before = await api.getTree();
  for (const line of ['canvas 100', 'move c 1', 'move c 1 2 extra', 'create rect bad 0 0 2', 'create text bad 0 0 "oops', 'create g bad in', 'unknown', 'set c r NaN']) {
    assert.match((await cli.execute(line))[0]!, /^error:/, line);
    assert.deepEqual(await api.getTree(), before);
  }
  assert.deepEqual(await cli.execute('# comment'), []); assert.deepEqual(await cli.execute('  '), []);
  assert.deepEqual(await api.getTree(), before);
});

test('assignment section 6 transcript replays with only its two deliberate errors', async () => {
  const store = new MemoryStore(); store.files.set('examples/other.svg', readFileSync(join(project, 'examples/other.svg'), 'utf8'));
  const api = new EditorApi(store, new XmlSvgCodec()), cli = new CommandDispatcher(api);
  const lines: string[] = [];
  for (const command of readFileSync(join(project, 'examples/session.commands'), 'utf8').split('\n')) lines.push(...await cli.execute(command));
  assert.deepEqual(lines.filter(line => line.startsWith('error:')), [
    'error: cannot group a container into its own descendant: markers', 'error: undo not allowed after io command',
  ]);
  assert.ok(lines.includes('warning: assigned id rect1 to unnamed <rect>'));
  assert.ok(lines.includes('read examples/other.svg (7 elements)'));
  const saved = new XmlSvgCodec().decode(store.files.get('demo.svg')!).document;
  assert.equal(saved.find('c1').attributes.cx, 130);
  assert.equal(saved.find('title').attributes.text, 'My Diagram');
  assert.deepEqual(saved.find('markers').children.map(child => child.id), ['c1', 'box']);
});

test('assignment flowchart produces eight elements with the expected geometry and Chinese label', async () => {
  const store = new MemoryStore(), cli = new CommandDispatcher(new EditorApi(store, new XmlSvgCodec()));
  const lines: string[] = [];
  for (const command of readFileSync(join(project, 'examples/flowchart.commands'), 'utf8').split('\n')) lines.push(...await cli.execute(command));
  assert.deepEqual(lines.filter(line => line.startsWith('error:')), []);
  assert.ok(lines.includes('saved to flowchart.svg (8 elements)'));
  const result = new XmlSvgCodec().decode(store.files.get('flowchart.svg')!).document;
  assert.equal(result.info(null).elementCount, 8);
  assert.equal(result.find('process').attributes.y, 100);
  assert.equal(result.find('process-label').attributes.text, '处理数据 v2');
});

test('actual npm CLI handles piped input and exits cleanly at EOF', () => {
  const directory = mkdtempSync(join(tmpdir(), 'svg-cli-'));
  try {
    const cli = spawnSync(process.execPath, [join(project, 'node_modules/tsx/dist/cli.mjs'), join(project, 'src/bootstrap/main.ts')], {
      cwd: directory, input: 'init\ncreate circle c 1 2 3 red\nmove c 4 5\nundo\nredo\nshow c\nsave result.svg\n', encoding: 'utf8', timeout: 10000,
    });
    assert.equal(cli.error, undefined); assert.equal(cli.status, 0, cli.stderr);
    assert.equal(cli.stderr, ''); assert.doesNotMatch(cli.stdout, /error:/);
    assert.match(cli.stdout, /cx=5/); assert.match(cli.stdout, /cy=7/);
    assert.equal(existsSync(join(directory, 'result.svg')), true);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});
