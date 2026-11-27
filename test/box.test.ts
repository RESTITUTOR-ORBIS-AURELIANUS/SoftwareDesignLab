import { test } from 'node:test';
import assert from 'node:assert/strict';
import box from '../plugins/shape-box/index.js';
import { createEditor } from '../src/bootstrap/base.js';
import { CommandDispatcher } from '../src/cli/CommandDispatcher.js';
import { MemoryStore } from './MemoryStore.js';

function editor(store = new MemoryStore()) {
  const api = createEditor(store);
  box.activate(api.extensions);
  const cli = new CommandDispatcher(api);
  const run = async (command: string) => (await cli.execute(command)).join('\n');
  return { api, run, store };
}

test('box creation, nested moves, labels and fills each round-trip as a single undo unit', async () => {
  const {api,run} = editor();
  await run('init');
  assert.match(await run('help'), /create box <id>/);
  assert.equal(await run('create box n1 120 100 160 60 "开始"'), 'box#n1 created (g#n1 + rect#n1-rect + text#n1-label)');
  assert.match(await run('tree n1'), /^g#n1 \(box\)\n.*rect#n1-rect.*fill=#4a90d9\n.*text#n1-label.*\(140,135\)/);
  assert.match(await run('create box n2 0 0 80 40 x in n1'), /in g#n1/);
  assert.equal(await run('move n1 0 100'), 'box#n1 moved by (0,100)');
  assert.match(await run('tree n2'), /\(20,125\)/);
  assert.equal(await run('undo'), 'box#n1 moved back by (0,-100)');
  for (const [cmd, attr, value, id] of [
    ['set n1 fill #f5a623','fill','#f5a623','n1-rect'],
    ['set n1 label "处理数据 v2"','text','处理数据 v2','n1-label']
  ] as const) {
    const old = await run('tree n1');
    const changed = await run(cmd);
    assert.doesNotMatch(changed,/^error:/);
    const shape = await api.getShape({id});
    assert.ok(shape.ok); assert.equal(shape.data.attributes[attr], value);
    await run('undo'); assert.equal(await run('tree n1'),old);
    assert.equal(await run('redo'),changed);
  }
  assert.equal(await run('delete n1'),'box#n1 deleted');
  await run('undo'); assert.match(await run('tree n1'),/g#n2 \(box\)/);
});

test('subtree id collisions and attempts to separate required parts preserve history and content', async () => {
  const {api,run} = editor();
  for (const cmd of ['init','create g p','create g collision-label','create box b 0 0 20 10 x in p']) await run(cmd);
  const before = await api.getTree();
  for (const [cmd,error] of [
    ['create box collision 1 1 2 2 x','id already exists: collision-label'],
    ['ungroup b','cannot ungroup composite shape: b'],
    ['delete b-label','cannot detach composite part: b-label'],
    ['addto p b-rect','cannot detach composite part: b-rect'],
    ['group bad collision-label b-label','cannot detach composite part: b-label']
  ]) {
    assert.equal(await run(cmd!), 'error: ' + error);
    assert.deepEqual(await api.getTree(),before);
  }
});

test('SVG group promotion preserves nesting, order and presentation, with predictable downgrade and atomic rejection', async () => {
  const {api,store,run} = editor();
  const source = '<svg width="100" height="90"><g id="a" data-kind="box" stroke="black"><text id="a-label">A</text><rect id="a-rect" width="10" height="12"/></g></svg>';
  store.files.set('input',source);
  assert.equal(await run('read input'),'read input (3 elements)');
  await run('create box sub 3 4 20 10 "子" in a');
  const original = await run('tree');
  await run('save out');
  assert.match(store.files.get('out')!,/<g id="a" stroke="black" data-kind="box">/);
  await run('read out'); assert.equal(await run('tree'),original);
  const bare = new CommandDispatcher(createEditor(store));
  assert.deepEqual(await bare.execute('read out'), ['read out (6 elements)']);
  assert.doesNotMatch((await bare.execute('tree')).join('\n'),/\(box\)/);
  assert.deepEqual(await bare.execute('set a label bad'),['error: unknown attribute: label']);
  const before = await api.getTree();
  for (const [xml,error] of [
    [source.replace('a-rect','missing'),/invalid box: expected rect/],
    [source.replace('<rect','<text').replace('width="10" height="12"',''),/invalid box: expected rect/],
    [source.replace('a-rect','a-label'),/id already exists/]
  ] as const) {
    store.files.set('bad',xml);
    assert.match(await run('read bad'),error);
    assert.deepEqual(await api.getTree(),before);
  }
});

test('ambiguous and failing handlers keep document and redo stack intact; fallback stays available', async () => {
  const {api,run} = editor();
  for (const cmd of ['init','create box b 1 2 30 10 "ok"','set b-rect fill red','move b 1 0','undo']) await run(cmd);
  const before = await api.getTree();
  api.extensions.register('attributes', {name:'competing-fill', handles:(shape,attr)=>shape.type === 'box' && attr === 'fill',
    apply() { throw Error('must not execute'); }});
  api.extensions.register('attributes', {name:'fault-injection', handles:(_,attr)=>attr === 'fault',
    apply(target) {
      target.children[0]!.set('fill','pink');
      target.children[1]!.set('text','wrong');
      throw Error('partial mutation');
    }});
  assert.equal(await run('set b fill green'),'error: ambiguous attribute handler: fill');
  assert.equal(await run('set b fault x'),'error: internal editor error');
  assert.equal(await run('set b other x'),'error: unknown attribute: other');
  assert.deepEqual(await api.getTree(),before);
  assert.equal(await run('redo'),'box#b moved by (1,0)');
  assert.match(await run('show b-rect'),/fill=red/);
});

test('one successful multi-part attribute edit has one undo unit and one redo unit', async () => {
  const { api, run } = editor();
  await run('init');
  await run('create box b 0 0 30 15 before');
  api.extensions.register('attributes', {
    name:'theme', handles:(target, attr) => target.type === 'box' && attr === 'theme',
    apply(target) {
      target.children[0]!.set('fill', 'green');
      target.children[1]!.set('text', 'after');
      return 'theme applied';
    }
  });
  const before = await run('tree');
  const depth = (await api.getTree()).history.undoDepth;
  assert.equal(await run('set b theme light'), 'theme applied');
  const after = await run('tree');
  assert.match(after, /fill=green/);
  assert.match(after, /"after"/);
  assert.equal((await api.getTree()).history.undoDepth, depth + 1);
  await run('undo');
  assert.equal(await run('tree'), before);
  assert.equal((await api.getTree()).history.undoDepth, depth);
  await run('redo');
  assert.equal(await run('tree'), after);
});

test('text conversion uses the target schema even when another provider has a numeric label', async () => {
  const { api, run } = editor();
  api.extensions.register('shapes', {
    type:'gauge', fields:['label'], textFields:[],
    create() { return assert.fail('setting a box label must not construct a gauge'); }
  });
  await run('init');
  await run('create box b 0 0 30 15 old');
  assert.equal(await run('set b label "007"'), 'box#b label updated: "007"');
  assert.match(await run('tree b'), /"007"/);
  assert.match(await run('set b-rect width 007'), /width=7/);
  assert.match(await run('set b-rect stroke-width 2.5'), /stroke-width=2.5/);
  assert.match(await run('set b-rect stroke-width invalid'), /^error:/);
});
