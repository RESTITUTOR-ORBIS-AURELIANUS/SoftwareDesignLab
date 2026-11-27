import { test } from 'node:test';
import assert from 'node:assert/strict';
import box from '../plugins/shape-box/index.js';
import { Group, type AttributeHandler, type PluginContext, type ShapeProvider, type TreeDecorator } from '../src/extensions/index.js';

// No editor bootstrap or other plugin is needed to exercise the public contribution contracts.
test('box activates, edits its parts, labels its tree row and restores a decoded group in isolation', () => {
  let provider: ShapeProvider | undefined;
  let handler: AttributeHandler | undefined;
  let decorator: TreeDecorator | undefined;
  const registrations: string[] = [];
  const ctx: PluginContext = {
    register(category, extension) {
      registrations.push(category);
      if ('create' in extension) provider = extension;
      if ('handles' in extension) handler = extension;
      if ('suffix' in extension) decorator = extension;
    }
  };
  box.activate(ctx);
  assert.deepEqual(registrations, ['shapes', 'attributes', 'decorators']);
  assert.ok(provider && handler && decorator);
  const shape = provider.create('b', {x:1, y:2, width:40, height:20, label:'original'});
  const row = shape.view(null);
  assert.deepEqual(row.children.map(child => child.id), ['b-rect','b-label']);
  assert.equal(decorator.suffix(row), '(box)');
  assert.equal(decorator.suffix(row.children[0]!), '');
  assert.ok(handler.handles(row, 'fill') && handler.handles(row, 'label'));
  assert.equal(handler.handles(row.children[0]!, 'label'), false);
  handler.apply(shape, 'fill', 'red');
  handler.apply(shape, 'label', '007');
  assert.equal(shape.children[0]!.attributes.fill, 'red');
  assert.equal(shape.children[1]!.attributes.text, '007');
  assert.equal(shape.toSvg().attributes['data-kind'], 'box');
  const decoded = new Group('b');
  assert.throws(() => provider!.restoreGroup!(decoded), /expected rect#b-rect/);
  for (const child of shape.children) decoded.insert(child.clone());
  assert.deepEqual(provider.restoreGroup!(decoded).view(null), shape.view(null));
});
