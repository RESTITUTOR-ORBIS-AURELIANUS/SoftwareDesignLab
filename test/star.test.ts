import { test } from 'node:test';
import assert from 'node:assert/strict';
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
