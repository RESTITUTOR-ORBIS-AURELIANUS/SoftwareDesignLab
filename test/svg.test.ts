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
import { readFileSync } from 'node:fs';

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
    '<svg width="2" height="2"><circle id="a"/><rect id="a"/></svg>', '<svg width="2" height="2"><g transform="rotate(30)"/></svg>',
    '<svg width="2" height="2" viewBox="0 0 0 4"/>', '<svg width="2" height="2"><path d="M0 0"/></svg>',
    '<svg width="2" height="2"><text><tspan>x</tspan></text></svg>', '<!DOCTYPE svg [<!ENTITY x "test">]><svg width="2" height="2"/>',
    '<svg width="2" height="2"><rect width="-1"/></svg>', '<svg width="2" height="2"><circle r="Infinity"/></svg>',
    '<svg width="2" height="2"><rect width="2" width="3"/></svg>', '<svg width="2" height="2"><text font-size="bad">x</text></svg>']) {
    assert.throws(() => codec.decode(xml), xml);
  }
  assert.throws(() => new Text('t', 0, 0, '\u0000'), /invalid XML/);
});

test('all assignment XML examples import and round-trip, including nested transforms and text styling', () => {
  const spec = readFileSync(new URL('../phase_cli_1.md', import.meta.url), 'utf8');
  const examples = [...spec.matchAll(/```xml\n([\s\S]*?)```/g)].map(match => match[1]!);
  assert.equal(examples.length, 3);
  const codec = new XmlSvgCodec();
  for (const xml of examples) {
    const original = codec.decode(xml).document;
    assert.deepEqual(codec.decode(codec.encode(original)).document.view(null), original.view(null));
  }
  const { document, warnings } = codec.decode(examples[1]!);
  assert.equal(document.find('a').attributes.x, 60);
  assert.equal(document.find('a').attributes.y, 40);
  assert.equal(document.find('rect1').attributes.x, 260);
  assert.equal(document.find('rect1').attributes.width, 96);
  assert.equal(document.find('text1').attributes.x, 308);
  assert.equal(document.find('text1').attributes.y, 70.4);
  assert.equal(document.find('text1').attributes['font-size'], 12.8);
  assert.equal(document.find('text1').attributes['text-anchor'], 'middle');
  assert.deepEqual(warnings.map(warning => warning.message), ['assigned id rect1 to unnamed <rect>', 'assigned id text1 to unnamed <text>']);
  assert.doesNotMatch(codec.encode(document), /transform=/);
});

test('transform composition respects list order, ancestry and leaf transforms', () => {
  const codec = new XmlSvgCodec();
  const document = codec.decode('<svg width="100" height="100"><g transform="scale(2) translate(10 5)"><circle id="c" transform="translate(3,4) scale(.5,.5)" cx="1" cy="2" r="3"/><line id="l" x1="0" y1="0" x2="5" y2="6" stroke="black"/></g></svg>').document;
  assert.deepEqual(document.find('c').attributes, { cx: 27, cy: 20, r: 3 });
  assert.deepEqual(document.find('l').attributes, { x1: 20, y1: 10, x2: 30, y2: 22, stroke: 'black', 'stroke-width': 2 });
  const before = document.view(null);
  document.move('g1', 4, 5);
  assert.equal(document.find('c').attributes.cx, 31);
  assert.equal(document.find('l').attributes.x1, 24);
  assert.deepEqual(codec.decode(codec.encode(document)).document.view(null), document.view(null));
  assert.equal(before.children[0]!.children[0]!.attributes.cx, 27);
});

test('flattening scales inherited and default stroke widths and font sizes', () => {
  const codec = new XmlSvgCodec();
  const document = codec.decode('<svg width="100" height="100" font-size="20" stroke-width="3"><g transform="scale(2)" font-size="10"><text id="a">A</text><g transform="scale(.5)"><text id="b" font-size="18">B</text></g></g></svg>').document;
  assert.equal(document.find('a').attributes['font-size'], 20);
  assert.equal(document.find('a').attributes['stroke-width'], 6);
  assert.equal(document.find('b').attributes['font-size'], 18);
  const defaults = codec.decode('<svg width="100" height="100"><text id="t" transform="scale(2)">T</text></svg>').document;
  assert.equal(defaults.find('t').attributes['font-size'], 32);
  assert.equal(defaults.find('t').attributes['stroke-width'], 2);
});

test('inline presentation has CSS precedence and remains editable after normalization', () => {
  const codec = new XmlSvgCodec();
  const document = codec.decode('<svg width="100" height="100" style="border:1px solid #ddd;border-radius:6px;background:#fafafa"><text id="t" x=" 10px " y="20" fill="black" style="fill:red!important;fill:blue;stroke:black;stroke-width:2px;font-size:16px;text-anchor:middle">T</text></svg>').document;
  assert.equal(document.find('t').attributes.fill, 'red');
  assert.equal(document.find('t').attributes.x, 10);
  assert.equal(document.find('t').attributes['stroke-width'], 2);
  assert.equal(document.find('t').attributes['font-size'], 16);
  document.set('t', 'fill', 'green');
  assert.match(codec.encode(document), /fill="green"/);
  assert.deepEqual(codec.decode(codec.encode(document)).document.view(null), document.view(null));
  assert.throws(() => document.set('t', 'font-size', 22), /unknown attribute/);
});

test('independent viewBox and root presentation survive clone, restore, resize and SVG round-trip', () => {
  const codec = new XmlSvgCodec();
  const document = codec.decode('<svg width="400px" height="200" viewBox="-10 20 80 50" fill="red"><rect id="r" width="10" height="20"/></svg>').document;
  const snapshot = document.clone();
  document.resize(800, 600);
  assert.deepEqual(document.viewBox, [-10, 20, 80, 50]);
  assert.deepEqual(codec.decode(codec.encode(document)).document.view(null), document.view(null));
  document.restore(snapshot); assert.deepEqual(document.view(null), snapshot.view(null));
  const fresh = new SvgDocument(); fresh.restore(snapshot);
  assert.deepEqual(fresh.view(null), snapshot.view(null));
  const automatic = codec.decode('<svg width="100" height="100" viewBox="0 0 100 100"/>').document;
  automatic.resize(200, 300); assert.deepEqual(automatic.viewBox, [0, 0, 200, 300]);
});

test('unsupported or malformed transforms and styles are rejected without silent data loss', () => {
  const codec = new XmlSvgCodec();
  for (const attributes of ['transform="scale(2,3)"', 'transform="scale(-1)"', 'transform="scale(0)"', 'transform="matrix(1 0 0 1 0 0)"',
    'transform="translate()"', 'transform="translate(1,,2)"', 'transform="scale(1),"', 'transform="scale(1e308) scale(1e308)"',
    'style="opacity:.5"', 'style="fill"', 'font-size="2em"', 'text-anchor="bad"']) {
    assert.throws(() => codec.decode(`<svg width="100" height="100"><text ${attributes}>T</text></svg>`), attributes);
  }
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
