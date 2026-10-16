import { Circle } from './Circle.js';
import { Ellipse } from './Ellipse.js';
import { Rect } from './Rect.js';
import { Line } from './Line.js';
import { Text } from './Text.js';
import { Group } from './Group.js';
import { Shape } from './Shape.js';
import { Guard } from './Guard.js';
import { EditorError } from './EditorError.js';
import type { CreationSchema, CreateShapeInput } from './types.js';

interface Definition extends CreationSchema {
  create: (id: string, fields: Record<string, unknown>) => Shape;
}

/** The only shape-name dispatch point. CLI and SVG import share its schemas. */
export class ShapeFactory {
  readonly #definitions = new Map<string, Definition>([
    ['rect', { type: 'rect', fields: ['x', 'y', 'width', 'height'], textFields: [], optionalStyle: 'fill',
      create: (id, p) => new Rect(id, Guard.number(p.x, 'x'), Guard.number(p.y, 'y'), Guard.number(p.width, 'width'), Guard.number(p.height, 'height')) }],
    ['circle', { type: 'circle', fields: ['cx', 'cy', 'r'], textFields: [], optionalStyle: 'fill',
      create: (id, p) => new Circle(id, Guard.number(p.cx, 'cx'), Guard.number(p.cy, 'cy'), Guard.number(p.r, 'r')) }],
    ['ellipse', { type: 'ellipse', fields: ['cx', 'cy', 'rx', 'ry'], textFields: [], optionalStyle: 'fill',
      create: (id, p) => new Ellipse(id, Guard.number(p.cx, 'cx'), Guard.number(p.cy, 'cy'), Guard.number(p.rx, 'rx'), Guard.number(p.ry, 'ry')) }],
    ['line', { type: 'line', fields: ['x1', 'y1', 'x2', 'y2'], textFields: [], optionalStyle: 'stroke',
      create: (id, p) => new Line(id, Guard.number(p.x1, 'x1'), Guard.number(p.y1, 'y1'), Guard.number(p.x2, 'x2'), Guard.number(p.y2, 'y2')) }],
    ['text', { type: 'text', fields: ['x', 'y', 'text'], textFields: ['text'],
      create: (id, p) => new Text(id, Guard.number(p.x, 'x'), Guard.number(p.y, 'y'), Guard.string(p.text, 'text', true)) }],
    ['g', { type: 'g', fields: [], textFields: [], create: id => new Group(id) }],
  ]);

  get schemas(): readonly CreationSchema[] {
    return [...this.#definitions.values()].map(({ type, fields, textFields, optionalStyle }) =>
      ({ type, fields: [...fields], textFields: [...textFields], optionalStyle }));
  }

  private definition(type: string): Definition {
    const definition = this.#definitions.get(type);
    if (!definition) throw new EditorError('UNKNOWN_SHAPE_TYPE', `unknown shape type: ${type} (is the plugin loaded?)`);
    return definition;
  }

  create(input: CreateShapeInput): Shape {
    Guard.keys(input, ['type', 'id', 'geometry', 'style', 'parentId'], ['type', 'id', 'geometry']);
    const definition = this.definition(Guard.string(input.type, 'type'));
    Guard.keys(input.geometry, definition.fields, definition.fields);
    const style = input.style === undefined ? {} : input.style;
    Guard.keys(style, definition.optionalStyle ? [definition.optionalStyle] : []);
    const shape = definition.create(input.id, input.geometry);
    for (const [key, value] of Object.entries(style)) shape.set(key, value);
    return shape;
  }

  fromSvg(type: string, id: string, attributes: Record<string, string>, content: string): Shape {
    const definition = this.definition(type);
    const geometry: Record<string, unknown> = {};
    const common = ['fill', 'stroke', 'stroke-width'];
    for (const key of Object.keys(attributes)) {
      if (key !== 'id' && (!definition.fields.includes(key) || definition.textFields.includes(key)) && !common.includes(key)) {
        throw new EditorError('UNSUPPORTED_SVG_FEATURE', `unsupported svg feature: ${type}.${key}`);
      }
    }
    if (!definition.textFields.length && content.trim()) throw new EditorError('INVALID_SVG', `invalid svg: unexpected text inside <${type}>`);
    for (const field of definition.fields) {
      geometry[field] = definition.textFields.includes(field) ? content : Guard.parseNumber(attributes[field] ?? '0', field);
    }
    const shape = definition.create(id, geometry);
    for (const key of common) if (Object.hasOwn(attributes, key)) {
      shape.set(key, key === 'stroke-width' ? Guard.parseNumber(attributes[key]!, key) : attributes[key]);
    }
    return shape;
  }
}
