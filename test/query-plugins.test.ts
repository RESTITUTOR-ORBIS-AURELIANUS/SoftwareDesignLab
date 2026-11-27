import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DirCommand } from '../plugins/dir/index.js';
import { NodeDirectoryReader } from '../plugins/dir/DirectoryReader.js';
import { StatsCommand } from '../plugins/stats/index.js';
import { createEditor } from '../src/bootstrap/base.js';
import { CommandDispatcher } from '../src/cli/CommandDispatcher.js';
import { MemoryStore } from './MemoryStore.js';

test('dir sorts mixed and hidden entries deterministically, handles empty and failed reads', async () => {
  const entries = ['z','B/','.hidden','a/','.','..'].map(name => ({
    name: name.replace(/\/$/, ''), directory: name.endsWith('/')
  }));
  const reader = { path: '/fixture', entries: async () => [...entries] };
  const dir = new DirCommand(reader);
  const expected = ['[DIR]  B','[DIR]  a','[FILE]  .hidden','[FILE]  z'];
  assert.deepEqual(await dir.execute([]), expected);
  entries.reverse();
  assert.deepEqual(await dir.execute([]), expected);
  entries.length = 0;
  assert.deepEqual(await dir.execute([]), ['(empty directory)']);
  reader.entries = async () => { throw Error('read failed'); };
  assert.deepEqual(await dir.execute([]), ['error: cannot read directory: /fixture']);
});

test('Node directory adapter reads only direct children and never follows symbolic links', async () => {
  const path = await mkdtemp(join(tmpdir(), 'svg-dir-'));
  try {
    await mkdir(join(path,'sub'));
    await writeFile(join(path,'sub','nested'),'');
    await writeFile(join(path,'.secret'),'');
    await symlink('sub',join(path,'link'));
    assert.deepEqual(await new DirCommand(new NodeDirectoryReader(path)).execute([]),
      ['[DIR]  sub','[FILE]  .secret','[FILE]  link']);
  } finally { await rm(path,{recursive:true,force:true}); }
});

test('query plugins register independently, observe DFS order and preserve the complete session', async () => {
  const api = createEditor(new MemoryStore());
  const cli = new CommandDispatcher(api);
  const reader = {path: '/fixture', entries: async () => []};
  assert.deepEqual(await cli.execute('dir'), ['error: unknown command: dir']);
  api.extensions.register('commands', new DirCommand(reader));
  assert.deepEqual(await cli.execute('dir'), ['(empty directory)']);
  assert.deepEqual(await cli.execute('stats'), ['error: unknown command: stats']);
  api.extensions.register('commands', new StatsCommand());
  assert.match((await cli.execute('help')).join('\n'), /stats — .*\ndir — |dir — .*\nstats — /);
  await cli.execute('init');
  assert.deepEqual(await cli.execute('stats'), ['(total 0, containers 0)']);
  for (const line of ['create g p','create g q in p','create text t 0 0 x in q','create circle c 0 0 1','create text u 1 1 y','move t 5 5','undo']) {
    assert.doesNotMatch((await cli.execute(line))[0]!, /^error:/);
  }
  const before = await api.getTree();
  assert.deepEqual(await cli.execute('stats'), ['text: 2  circle: 1  (total 3, containers 2)']);
  await cli.execute('dir');
  reader.entries = async () => { throw Error('read failed'); };
  assert.deepEqual(await cli.execute('dir'), ['error: cannot read directory: /fixture']);
  for (const line of ['dir extra', 'stats extra']) assert.match((await cli.execute(line))[0]!, /^error:/);
  assert.deepEqual(await api.getTree(), before);
  assert.match((await cli.execute('redo'))[0]!, /moved/);
});

test('dir prints exactly one physical line per directory entry, including multiline filenames', async () => {
  const path = await mkdtemp(join(tmpdir(), 'svg-dir-lines-'));
  try {
    const names = ['a\nb', 'c\rd', 'e\r\nf', 'g\u2028h', 'i\u2029j', 'ordinary'];
    for (const name of names) await writeFile(join(path, name), '');
    const command = new DirCommand(new NodeDirectoryReader(path));
    const lines = await command.execute([]);
    assert.deepEqual(lines, ['[FILE]  "a\\nb"', '[FILE]  "c\\rd"', '[FILE]  "e\\r\\nf"',
      '[FILE]  "g\\u2028h"', '[FILE]  "i\\u2029j"', '[FILE]  ordinary']);
    assert.equal(lines.join('\n').split(/[\r\n\u2028\u2029]/u).length, names.length);
  } finally { await rm(path, { recursive:true, force:true }); }
});
