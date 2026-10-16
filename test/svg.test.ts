import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { XmlSvgCodec } from '../src/infrastructure/XmlSvgCodec.js';
import { LocalDocumentStore } from '../src/infrastructure/LocalDocumentStore.js';
import { SvgDocument } from '../src/domain/SvgDocument.js';
import { ShapeFactory } from '../src/domain/ShapeFactory.js';
import { Text } from '../src/domain/Text.js';
import { Group } from '../src/domain/Group.js';

test('SVG round-trip preserves all shapes, nested order, omitted paint, and escaped text', () => {
  const document = new SvgDocument(400, 300), factory = new ShapeFactory(), codec = new XmlSvgCodec();
  document.add(new Group('scene'));
  for (const schema of factory.schemas) {
    document.add(factory.create({ type: schema.type, id: `${schema.type}-1`, geometry: Object.fromEntries(schema.fields.map(field => [field, schema.textFields.includes(field) ? '开始 <&> "in" 😀\r\n第二行' : 12.5])) }), 'scene');
  }
  document.set('scene', 'fill', 'red'); document.set('circle-1', 'stroke-width', 2);
  const xml = codec.encode(document);
  assert.match(xml, /&lt;&amp;&gt;/);
  assert.match(xml, /&#13;/);
  const decoded = codec.decode(xml);
  assert.deepEqual(decoded.document.view(null), document.view(null));
  assert.deepEqual(decoded.warnings, []);
  assert.equal(decoded.document.find('line-1').attributes.stroke, undefined);
});

test('missing ids avoid explicit ids anywhere in document and warn in preorder', () => {
  const codec = new XmlSvgCodec();
  const result = codec.decode('<svg width="400px" height="200"><g><rect/><rect id="rect1"/><g id="g1"><rect/></g></g></svg>');
  assert.deepEqual(result.warnings.map(w => w.message), [
    'assigned id g2 to unnamed <g>', 'assigned id rect2 to unnamed <rect>', 'assigned id rect3 to unnamed <rect>',
  ]);
  assert.equal(result.document.subtree('rect3').parentId, 'g1');
});

test('invalid XML, duplicate ids and unsupported SVG features fail instead of silently losing data', () => {
  const codec = new XmlSvgCodec();
  for (const xml of ['<svg width="2" height="2"><rect></svg>', '<svg width="2" height="2"><text>&unknown;</text></svg>',
    '<svg width="2" height="2"><circle id="a"/><rect id="a"/></svg>', '<svg width="2" height="2"><g transform="translate(2,3)"/></svg>',
    '<svg width="2" height="2" viewBox="0 0 4 4"/>', '<svg width="2" height="2"><path d="M0 0"/></svg>',
    '<svg width="2" height="2"><text><tspan>x</tspan></text></svg>', '<!DOCTYPE svg [<!ENTITY x "test">]><svg width="2" height="2"/>',
    '<svg width="2" height="2"><rect width="-1"/></svg>', '<svg width="2" height="2"><circle r="Infinity"/></svg>',
    '<svg width="2" height="2"><rect width="2" width="3"/></svg>', '<svg width="2" height="2"><text font-size="16">x</text></svg>']) {
    assert.throws(() => codec.decode(xml), xml);
  }
  assert.throws(() => new Text('t', 0, 0, '\u0000'), /invalid XML/);
});

test('atomic file store resolves paths, replaces whole files and cleans up failed writes', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'svg-store-'));
  try {
    const store = new LocalDocumentStore(directory);
    assert.equal(await store.write('a.svg', 'old'), join(directory, 'a.svg'));
    await store.write('a.svg', 'new'); assert.equal(await readFile(join(directory, 'a.svg'), 'utf8'), 'new');
    assert.deepEqual(await store.read('a.svg'), { path: join(directory, 'a.svg'), contents: 'new' });
    await mkdir(join(directory, 'directory.svg'));
    await assert.rejects(store.write('directory.svg', 'will fail'), /cannot write file/);
    await assert.rejects(store.write('absent/a.svg', 'will fail'), /cannot write file/);
    await assert.rejects(store.read('absent.svg'), /cannot read file/);
    assert.deepEqual((await readdir(directory)).sort(), ['a.svg', 'directory.svg']);
    assert.equal(await readFile(join(directory, 'a.svg'), 'utf8'), 'new');
  } finally { await rm(directory, { recursive: true, force: true }); }
});
