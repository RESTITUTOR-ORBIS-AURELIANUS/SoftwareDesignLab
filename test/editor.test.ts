import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EditorApi } from '../src/application/EditorApi.js';
import type { ApiResult, CreateShapeInput } from '../src/application/types.js';
import { XmlSvgCodec } from '../src/infrastructure/XmlSvgCodec.js';
import { MemoryStore } from './MemoryStore.js';

function ok<T>(result: ApiResult<T>): T { assert.equal(result.ok, true, JSON.stringify(result)); return result.data; }
function error<T>(result: ApiResult<T>, code: string) { assert.equal(result.ok, false); if (!result.ok) assert.equal(result.error.code, code, result.error.message); }
const circle = (id: string, cx = 100, parentId?: string): CreateShapeInput => ({ type: 'circle', id, parentId, geometry: { cx, cy: 100, r: 20 } });

test('Command snapshots implement exact undo/redo, preserve failed branches, and clear successful branches', async () => {
  const api = new EditorApi(new MemoryStore(), new XmlSvgCodec());
  error(await api.undo(), 'NO_DOCUMENT'); ok(await api.help());
  ok(await api.init()); ok(await api.createShape(circle('c')));
  const initial = ok(await api.getTree());
  ok(await api.moveShape({ id: 'c', dx: 0.1, dy: 0.2 }));
  const moved = ok(await api.getTree());
  ok(await api.scaleShape({ id: 'c', factor: 1.3 }));
  const scaled = ok(await api.getTree());
  ok(await api.undo()); assert.deepEqual(ok(await api.getTree()), moved);
  ok(await api.undo()); assert.deepEqual(ok(await api.getTree()), initial);
  const failed = await api.scaleShape({ id: 'c', factor: -1 }); error(failed, 'INVALID_SCALE_FACTOR');
  assert.equal(failed.history.redoDepth, 2);
  ok(await api.redo()); assert.deepEqual(ok(await api.getTree()), moved);
  ok(await api.redo()); assert.deepEqual(ok(await api.getTree()), scaled);
  ok(await api.undo()); ok(await api.setAttribute({ id: 'c', attribute: 'fill', value: 'red' }));
  error(await api.redo(), 'EMPTY_REDO_STACK');
});

test('every edit is one history unit including group/delete/reparent/order and noop', async () => {
  const api = new EditorApi(new MemoryStore(), new XmlSvgCodec()); ok(await api.init());
  ok(await api.createShape({ type: 'g', id: 'root', geometry: {} }));
  ok(await api.createShape(circle('a', 1, 'root'))); ok(await api.createShape(circle('b', 2, 'root')));
  const baseline = ok(await api.getTree());
  const operations = [
    () => api.groupShapes({ newGroupId: 'pair', ids: ['b', 'a'] }),
    () => api.ungroupShape({ id: 'pair' }),
    () => api.createShape({ type: 'g', id: 'nested', geometry: {}, parentId: 'root' }),
    () => api.addToGroup({ groupId: 'nested', id: 'a' }),
    () => api.bringToFront({ id: 'b' }),
    () => api.sendToBack({ id: 'b' }),
    () => api.deleteShape({ id: 'root' }),
  ];
  const snapshots = [baseline];
  for (const operation of operations) { ok(await operation()); snapshots.push(ok(await api.getTree())); }
  for (let i = operations.length - 1; i >= 0; i--) { ok(await api.undo()); assert.deepEqual(ok(await api.getTree()), snapshots[i]); }
  for (let i = 1; i <= operations.length; i++) { ok(await api.redo()); assert.deepEqual(ok(await api.getTree()), snapshots[i]); }
});

test('overflow halfway through Composite rolls back the entire tree and leaves redo intact', async () => {
  const api = new EditorApi(new MemoryStore(), new XmlSvgCodec()); ok(await api.init());
  ok(await api.createShape({ type: 'g', id: 'g', geometry: {} }));
  ok(await api.createShape(circle('a', 1, 'g'))); ok(await api.createShape(circle('b', 1e308, 'g')));
  ok(await api.setAttribute({ id: 'a', attribute: 'fill', value: 'red' })); ok(await api.undo());
  const before = await api.getTree();
  error(await api.scaleShape({ id: 'g', factor: 2 }), 'INVALID_ARGUMENT');
  assert.deepEqual(await api.getTree(), before);
  ok(await api.redo()); assert.equal(ok(await api.getShape({ id: 'a' })).attributes.fill, 'red');
});

test('IO barriers, failed IO, default save path and canvas query follow the contract', async () => {
  const store = new MemoryStore(); const api = new EditorApi(store, new XmlSvgCodec());
  ok(await api.init()); error(await api.redo(), 'HISTORY_BLOCKED_BY_IO'); error(await api.save(), 'SAVE_PATH_REQUIRED');
  ok(await api.createShape(circle('c'))); ok(await api.save({ path: 'one.svg' }));
  error(await api.undo(), 'HISTORY_BLOCKED_BY_IO');
  ok(await api.moveShape({ id: 'c', dx: 0, dy: 0 }));
  ok(await api.getCanvas()); ok(await api.help()); assert.equal((await api.getTree()).history.undoDepth, 1);
  const before = await api.getTree(); store.failWrite = true;
  error(await api.save({ path: 'two.svg' }), 'FILE_WRITE_FAILED'); assert.deepEqual(await api.getTree(), before);
  error(await api.read({ path: 'missing' }), 'FILE_READ_FAILED'); assert.deepEqual(await api.getTree(), before);
  store.files.set('invalid.svg', '<svg><rect></svg>'); error(await api.read({ path: 'invalid.svg' }), 'INVALID_SVG'); assert.deepEqual(await api.getTree(), before);
  store.failWrite = false; ok(await api.save());
  assert.equal(store.files.has('two.svg'), false); error(await api.undo(), 'HISTORY_BLOCKED_BY_IO');
  ok(await api.moveShape({ id: 'c', dx: 1, dy: 2 })); ok(await api.undo()); error(await api.undo(), 'EMPTY_UNDO_STACK');
  ok(await api.resizeCanvas({ width: 400, height: 300 })); error(await api.undo(), 'HISTORY_BLOCKED_BY_IO');
});

test('queued read followed by edit does not race and query DTO mutation cannot alter document', async () => {
  const store = new MemoryStore(); store.files.set('a.svg', '<svg width="100" height="100"><circle id="c" cx="1" cy="2" r="3"/></svg>');
  const api = new EditorApi(store, new XmlSvgCodec());
  const results = await Promise.all([api.read({ path: 'a.svg' }), api.moveShape({ id: 'c', dx: 4, dy: 5 }), api.getShape({ id: 'c' })]);
  results.forEach(result => assert.equal(result.ok, true));
  const shape = ok(await api.getShape({ id: 'c' })); assert.equal(shape.attributes.cx, 5);
  shape.attributes.cx = -99; assert.equal(ok(await api.getShape({ id: 'c' })).attributes.cx, 5);
});

test('runtime API validation rejects invalid fields, ids, attributes and cyclic trees atomically', async () => {
  const api = new EditorApi(new MemoryStore(), new XmlSvgCodec()); ok(await api.init());
  ok(await api.createShape({ type: 'g', id: 'g', geometry: {} }));
  ok(await api.createShape({ type: 'g', id: 'h', geometry: {}, parentId: 'g' }));
  ok(await api.createShape(circle('c', 1, 'h')));
  const before = await api.getTree();
  const invalid = [
    api.addToGroup({ groupId: 'h', id: 'g' }), api.groupShapes({ newGroupId: 'bad', ids: ['g', 'c'] }),
    api.createShape(circle('c')), api.ungroupShape({ id: 'g' }),
    api.setAttribute({ id: 'g', attribute: 'x', value: 1 }),
    api.moveShape({ id: 'c', dx: Infinity, dy: 0 }),
    api.createShape({ ...circle('extra'), geometry: { cx: 1, cy: 2, r: 3, extra: 4 } }),
  ];
  for (const result of await Promise.all(invalid)) assert.equal(result.ok, false);
  assert.deepEqual(await api.getTree(), before);
});

test('save-as preserves the read path and subsequent bare save updates the original file', async () => {
  const store = new MemoryStore(), codec = new XmlSvgCodec(), api = new EditorApi(store, codec);
  store.files.set('a.svg', '<svg width="100" height="100"><circle id="c" cx="1" cy="2" r="3"/></svg>');
  ok(await api.read({ path: 'a.svg' }));
  assert.equal(ok(await api.save({ path: 'b.svg' })).sourcePath, 'a.svg');
  ok(await api.moveShape({ id: 'c', dx: 10, dy: 0 }));
  assert.equal(ok(await api.save()).sourcePath, 'a.svg');
  assert.equal(codec.decode(store.files.get('a.svg')!).document.find('c').attributes.cx, 11);
  assert.equal(codec.decode(store.files.get('b.svg')!).document.find('c').attributes.cx, 1);
  const before = await api.getTree();
  store.failWrite = true;
  error(await api.save({ path: 'failed.svg' }), 'FILE_WRITE_FAILED');
  assert.deepEqual(await api.getTree(), before);
  store.failWrite = false;
  ok(await api.read({ path: 'b.svg' }));
  assert.equal(ok(await api.save()).sourcePath, 'b.svg');
});

test('a new document establishes its default on the first successful save and init resets it', async () => {
  const store = new MemoryStore(), api = new EditorApi(store, new XmlSvgCodec());
  ok(await api.init()); store.failWrite = true;
  error(await api.save({ path: 'failed.svg' }), 'FILE_WRITE_FAILED');
  const fresh = ok(await api.getTree()); assert.ok('sourcePath' in fresh);
  assert.equal(fresh.sourcePath, null);
  store.failWrite = false;
  assert.equal(ok(await api.save({ path: 'first.svg' })).sourcePath, 'first.svg');
  assert.equal(ok(await api.save({ path: 'copy.svg' })).sourcePath, 'first.svg');
  const saved = await api.save(); assert.equal(saved.ok, true);
  assert.match(saved.message!, /saved to first.svg/);
  ok(await api.init()); error(await api.save(), 'SAVE_PATH_REQUIRED');
});

test('imported transforms, presentation and viewBox survive edits and history without widening set', async () => {
  const store = new MemoryStore(), codec = new XmlSvgCodec(), api = new EditorApi(store, codec);
  store.files.set('a.svg', '<svg width="400" height="200" viewBox="10 20 200 100" style="background:#fafafa"><g id="g" transform="translate(60 40) scale(2)" style="font-size:16px;stroke-width:3"><text id="t" x="10" y="20" text-anchor="middle">开始</text></g></svg>');
  ok(await api.read({ path: 'a.svg' }));
  const baseline = ok(await api.getTree());
  assert.equal(ok(await api.getShape({ id: 't' })).attributes['font-size'], 32);
  assert.equal(ok(await api.getShape({ id: 't' })).attributes.x, 80);
  const before = await api.getTree();
  for (const attribute of ['font-size', 'text-anchor', 'style', 'transform']) {
    error(await api.setAttribute({ id: 't', attribute, value: '20' }), 'UNKNOWN_ATTRIBUTE');
  }
  assert.deepEqual(await api.getTree(), before);
  ok(await api.moveShape({ id: 'g', dx: 5, dy: -10 }));
  const moved = ok(await api.getTree());
  ok(await api.undo()); assert.deepEqual(ok(await api.getTree()), baseline);
  ok(await api.redo()); assert.deepEqual(ok(await api.getTree()), moved);
  store.files.set('invalid.svg', '<svg width="10" height="10"><g transform="rotate(30)"/></svg>');
  const history = await api.getTree();
  error(await api.read({ path: 'invalid.svg' }), 'UNSUPPORTED_SVG_FEATURE');
  assert.deepEqual(await api.getTree(), history);
  ok(await api.save()); ok(await api.read({ path: 'a.svg' }));
  assert.deepEqual(ok(await api.getTree()), moved);
});
