import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SvgDocument } from '../src/domain/SvgDocument.js';
import { ShapeFactory } from '../src/domain/ShapeFactory.js';
import { Group } from '../src/domain/Group.js';
import { Circle } from '../src/domain/Circle.js';
import { Rect } from '../src/domain/Rect.js';

test('all six classes implement independent clones and polymorphic geometry', () => {
  const factory = new ShapeFactory();
  for (const schema of factory.schemas) {
    const shape = factory.create({ type: schema.type, id: schema.type, geometry: Object.fromEntries(schema.fields.map(field => [field, schema.textFields.includes(field) ? 'hello' : 2])) });
    const copy = shape.clone();
    shape.move(10, 20); shape.scale(2); shape.set('fill', 'red');
    assert.equal(copy.attributes.fill, undefined);
    for (const field of schema.fields) assert.equal(copy.attributes[field], schema.textFields.includes(field) ? 'hello' : 2);
    assert.throws(() => shape.set('id', 'other'), /unknown attribute/);
  }
});

test('nested Composite moves each leaf once and snapshots restore topology', () => {
  const doc = new SvgDocument();
  doc.add(new Group('outer')); doc.add(new Group('inner'), 'outer');
  doc.add(new Circle('c', 100, 50, 20), 'inner');
  const before = doc.clone();
  doc.move('outer', 30, 10); doc.scale('outer', 2);
  assert.deepEqual(doc.find('c').attributes, { cx: 260, cy: 120, r: 40 });
  doc.delete('inner'); assert.throws(() => doc.find('c'), /no such shape/);
  doc.restore(before);
  assert.equal(doc.subtree('c').parentId, 'inner');
  assert.deepEqual(doc.find('c').attributes, { cx: 100, cy: 50, r: 20 });
  assert.equal(before.find('c').attributes.cx, 100);
});

test('group preserves document order, supports LCA placement, and ungroup restores slot', () => {
  const doc = new SvgDocument(); doc.add(new Group('root'));
  for (const id of ['a', 'b', 'c', 'd']) doc.add(new Rect(id, 0, 0, 10, 10), 'root');
  doc.group('pair', ['d', 'b']);
  assert.deepEqual(doc.find('root').children.map(s => s.id), ['a', 'pair', 'c']);
  assert.deepEqual(doc.find('pair').children.map(s => s.id), ['b', 'd']);
  doc.ungroup('pair');
  assert.deepEqual(doc.find('root').children.map(s => s.id), ['a', 'b', 'd', 'c']);
  doc.group('left', ['a', 'b']); doc.group('right', ['d', 'c']);
  doc.group('cross', ['c', 'b']);
  assert.deepEqual(doc.find('root').children.map(s => s.id), ['cross', 'left', 'right']);
  assert.deepEqual(doc.find('cross').children.map(s => s.id), ['b', 'c']);
});

test('invalid tree operations are rejected before mutation', () => {
  const doc = new SvgDocument(); doc.add(new Group('g')); doc.add(new Circle('c', 0, 0, 1), 'g');
  const before = doc.view(null);
  assert.throws(() => doc.group('bad', ['g', 'c']), /own descendant: g/);
  assert.throws(() => doc.addTo('g', 'g'), /itself or its descendant/);
  assert.throws(() => doc.ungroup('g'), /top-level/);
  assert.throws(() => doc.add(new Circle('c', 1, 1, 2)), /already exists/);
  assert.deepEqual(doc.view(null), before);
});
