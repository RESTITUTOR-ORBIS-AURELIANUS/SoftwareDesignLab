import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DirCommand } from '../plugins/dir/index.js';
import star from '../plugins/tree-star/index.js';
import box from '../plugins/shape-box/index.js';
import { createEditor } from '../src/bootstrap/base.js';
import { CommandDispatcher } from '../src/cli/CommandDispatcher.js';
import { MemoryStore } from './MemoryStore.js';

test('modified-star compares content to last successful checkpoint including ancestors and root', async () => {
  const store = new MemoryStore();
  const api = createEditor(store); star.activate(api.extensions);
  const cli = new CommandDispatcher(api);
  const tree = () => cli.execute('tree');
  await cli.execute('init');
  assert.deepEqual(await tree(),['svg (800x600)']);
  await cli.execute('create g outer'); await cli.execute('create text t 0 0 title in outer');
  assert.ok((await tree()).every(row => row.endsWith(' *')));
  await cli.execute('save demo'); const clean = await tree();
  assert.ok(clean.every(row => !row.endsWith('*')));
  await cli.execute('set t text edited'); const edited = await tree();
  assert.ok(edited.every(row => row.endsWith(' *')));
  store.failWrite = true;
  assert.match((await cli.execute('save'))[0]!, /^error:/);
  assert.deepEqual(await tree(),edited);
  await cli.execute('undo'); assert.deepEqual(await tree(),clean);
  await cli.execute('redo'); assert.deepEqual(await tree(),edited);
  await cli.execute('read demo'); assert.deepEqual(await tree(),clean);
  await cli.execute('delete t');
  assert.ok((await tree()).every(row => row.endsWith(' *')));
  await cli.execute('undo'); assert.deepEqual(await tree(),clean);
  await cli.execute('canvas 125 200');
  assert.deepEqual((await tree()).map(s=>s.endsWith('*')),[true,false,false]);
});

test('decorators compose in registration order, and a read-only command leaves dirty state intact', async () => {
  for (const reverse of [false,true]) {
    const api = createEditor(new MemoryStore());
    for (const plugin of reverse ? [star,box] : [box,star]) plugin.activate(api.extensions);
    const cli = new CommandDispatcher(api);
    await cli.execute('init'); await cli.execute('create box b 0 0 10 5 title');
    const before = await cli.execute('tree b');
    assert.equal(before[0],reverse ? 'g#b * (box)' : 'g#b (box) *');
    await cli.execute('show b');
    assert.deepEqual(await cli.execute('tree b'), before);
    await cli.execute('save f'); assert.equal((await cli.execute('tree b'))[0],'g#b (box)');
  }
});

test('successful and failed dir preserve dirty labels and a pending redo', async () => {
  const api = createEditor(new MemoryStore());
  const reader = {path:'/test', entries:async () => []};
  star.activate(api.extensions);
  api.extensions.register('commands', new DirCommand(reader));
  const cli = new CommandDispatcher(api);
  for (const line of ['init','create rect r 0 0 10 20','save drawing','move r 1 0','move r 2 0','undo'])
    assert.doesNotMatch((await cli.execute(line))[0]!,/^error:/);
  const tree = await cli.execute('tree');
  assert.ok(tree.every(line => line.endsWith(' *')));
  const state = await api.getTree();
  assert.deepEqual(await cli.execute('dir'),['(empty directory)']);
  reader.entries = async () => { throw Error('unavailable'); };
  assert.deepEqual(await cli.execute('dir'),['error: cannot read directory: /test']);
  assert.deepEqual(await cli.execute('tree'),tree);
  assert.deepEqual(await api.getTree(),state);
  assert.match((await cli.execute('redo'))[0]!,/moved/);
});
