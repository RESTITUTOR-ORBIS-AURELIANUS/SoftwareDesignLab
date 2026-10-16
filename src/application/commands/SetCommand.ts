import { EditCommand } from './EditCommand.js';
import { SvgDocument } from '../../domain/SvgDocument.js';

export class SetCommand extends EditCommand {
  constructor(document: SvgDocument, private readonly id: string, private readonly attribute: string, private readonly value: unknown) { super('set', document); }
  protected apply(): string {
    this.document.set(this.id, this.attribute, this.value);
    return `${this.document.find(this.id).label} updated: ${this.attribute}=${JSON.stringify(this.value)}`;
  }
}
