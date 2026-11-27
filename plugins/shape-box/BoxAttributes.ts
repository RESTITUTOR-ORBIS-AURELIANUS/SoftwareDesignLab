import { EditorError } from '../../src/extensions/index.js';
import type { Shape, ShapeView, AttributeHandler } from '../../src/extensions/index.js';
import { Box } from './Box.js';

export class BoxAttributes implements AttributeHandler {
  readonly name = 'box-attributes';
  handles(target: ShapeView, attribute: string) {
    return target.type === 'box' && (attribute === 'fill' || attribute === 'label');
  }
  apply(target: Shape, attribute: string, value: unknown) {
    if (!(target instanceof Box)) throw new EditorError('INVALID_BOX', 'expected box');
    if (attribute === 'fill') {
      target.body.set('fill', value);
      return target.label + ' fill propagated to ' + target.body.id;
    }
    target.caption.set('text', value);
    return target.label + ' label updated: ' + JSON.stringify(value);
  }
  undoMessage(target: Shape, attribute: string) {
    if (!(target instanceof Box)) throw new EditorError('INVALID_BOX', 'expected box');
    const value = attribute === 'fill' ? target.body.attributes.fill : target.caption.attributes.text;
    return target.label + ' ' + attribute + ' restored: ' + (value === undefined ? '(unset)' : JSON.stringify(value));
  }
}
