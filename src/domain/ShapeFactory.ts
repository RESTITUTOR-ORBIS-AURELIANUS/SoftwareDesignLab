import { Shape } from './Shape.js';
import { Guard } from './Guard.js';
import { EditorError } from './EditorError.js';
import { SvgPresentation } from './SvgPresentation.js';
import type { CreationSchema, CreateShapeInput } from './types.js';

import { Registry } from '../extensions/Registry.js';
import type { ShapeProvider } from '../extensions/contracts.js';
import type { Group } from './Group.js';

export class ShapeFactory {
  constructor(readonly registry: Registry) {}
  restore(group: Group, kind: string) {
    return this.registry.get('shapes', kind)?.restoreGroup?.(group) ?? group;
  }
  get schemas(): readonly CreationSchema[] {
    return this.registry.all('shapes').map(({ type, fields, textFields, optionalStyle }) =>
      ({ type, fields: [...fields], textFields: [...textFields], optionalStyle }));
  }

  attributeFromText(type: string, attribute: string, text: string): string | number {
    const schema = this.registry.get('shapes', type);
    const numeric = attribute === 'stroke-width' ||
      (schema?.fields.includes(attribute) && !schema.textFields.includes(attribute));
    if (!numeric) return text;
    const number = Guard.decimal(text);
    // The target shape or handler supplies the error for an invalid or unsupported value.
    return number !== undefined && Number.isFinite(number) ? number : text;
  }

  private definition(type: string): ShapeProvider {
    const definition = this.registry.get('shapes', type);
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
    for (const key of Object.keys(attributes)) {
      if (!['id', 'transform', ...SvgPresentation.attributeNames].includes(key) && (!definition.fields.includes(key) || definition.textFields.includes(key))) {
        throw new EditorError('UNSUPPORTED_SVG_FEATURE', `unsupported svg feature: ${type}.${key}`);
      }
    }
    if (!definition.textFields.length && content.trim()) throw new EditorError('INVALID_SVG', `invalid svg: unexpected text inside <${type}>`);
    for (const field of definition.fields) {
      geometry[field] = definition.textFields.includes(field) ? content : Guard.parseNumber((attributes[field] ?? '0').trim().replace(/px$/, ''), field);
    }
    const shape = definition.create(id, geometry);
    shape.importPresentation(new SvgPresentation(attributes));
    return shape;
  }
}
