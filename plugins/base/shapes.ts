import { Circle } from '../../src/domain/Circle.js';
import { Ellipse } from '../../src/domain/Ellipse.js';
import { Rect } from '../../src/domain/Rect.js';
import { Line } from '../../src/domain/Line.js';
import { Text } from '../../src/domain/Text.js';
import { Group } from '../../src/domain/Group.js';
import { Shape } from '../../src/domain/Shape.js';
import { Guard } from '../../src/domain/Guard.js';
import type { ShapeProvider, PluginContext } from '../../src/extensions/contracts.js';
import type { CreationSchema } from '../../src/domain/types.js';

class BasicShapeProvider implements ShapeProvider {
  constructor(readonly type: string, readonly fields: readonly string[], readonly textFields: readonly string[],
    readonly create: (id: string, fields: Record<string,unknown>) => Shape, readonly optionalStyle?: string) {}
}

export function registerShapes(ctx: PluginContext) {
  const definitions: (CreationSchema & Pick<ShapeProvider,'create'>)[] = [

    { type: 'rect', fields: ['x', 'y', 'width', 'height'], textFields: [], optionalStyle: 'fill',
      create: (id, p) => new Rect(id, Guard.number(p.x, 'x'), Guard.number(p.y, 'y'), Guard.number(p.width, 'width'), Guard.number(p.height, 'height')) },
    { type: 'circle', fields: ['cx', 'cy', 'r'], textFields: [], optionalStyle: 'fill',
      create: (id, p) => new Circle(id, Guard.number(p.cx, 'cx'), Guard.number(p.cy, 'cy'), Guard.number(p.r, 'r')) },
    { type: 'ellipse', fields: ['cx', 'cy', 'rx', 'ry'], textFields: [], optionalStyle: 'fill',
      create: (id, p) => new Ellipse(id, Guard.number(p.cx, 'cx'), Guard.number(p.cy, 'cy'), Guard.number(p.rx, 'rx'), Guard.number(p.ry, 'ry')) },
    { type: 'line', fields: ['x1', 'y1', 'x2', 'y2'], textFields: [], optionalStyle: 'stroke',
      create: (id, p) => new Line(id, Guard.number(p.x1, 'x1'), Guard.number(p.y1, 'y1'), Guard.number(p.x2, 'x2'), Guard.number(p.y2, 'y2')) },
    { type: 'text', fields: ['x', 'y', 'text'], textFields: ['text'],
      create: (id, p) => new Text(id, Guard.number(p.x, 'x'), Guard.number(p.y, 'y'), Guard.string(p.text, 'text', true)) },
    { type: 'g', fields: [], textFields: [], create: id => new Group(id) },
    ];
  for (const d of definitions) ctx.register('shapes', new BasicShapeProvider(d.type,d.fields,d.textFields,d.create,d.optionalStyle));
}
