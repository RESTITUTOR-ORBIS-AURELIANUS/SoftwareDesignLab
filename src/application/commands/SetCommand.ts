import { EditCommand } from './EditCommand.js';
import { SvgDocument } from '../../domain/SvgDocument.js';

import type { AttributeHandler } from '../../extensions/contracts.js';
import { EditorError } from '../../domain/EditorError.js';
export class SetCommand extends EditCommand {
  private handler?: AttributeHandler;
  constructor(document: SvgDocument, private readonly id: string, private readonly attribute: string, private readonly value: unknown, private readonly handlers: readonly AttributeHandler[]) { super('set', document); }
  protected describeUndo(before: SvgDocument): string {
    const shape = before.find(this.id), value = shape.attributes[this.attribute];
    if (this.handler?.undoMessage) return this.handler.undoMessage(shape, this.attribute);
    return `${shape.label} updated: ${value === undefined ? `${this.attribute} removed` : `${this.attribute}=${JSON.stringify(value)}`}`;
  }
  protected apply(): string {
    const view = this.document.subtree(this.id);
    const matches = this.handlers.filter(handler => handler.handles(view, this.attribute));
    if (matches.length > 1) throw new EditorError('ATTRIBUTE_CONFLICT', 'ambiguous attribute handler: ' + this.attribute);
    this.handler = matches[0];
    if (this.handler) return this.handler.apply(this.document.find(this.id), this.attribute, this.value);
    this.document.set(this.id, this.attribute, this.value);
    return `${this.document.find(this.id).label} updated: ${this.attribute}=${JSON.stringify(this.value)}`;
  }
}
