import { EditCommand } from './EditCommand.js';
import { SvgDocument } from '../../domain/SvgDocument.js';

export class GroupCommand extends EditCommand {
  constructor(document: SvgDocument, private readonly newId: string, private readonly ids: readonly string[]) { super('group', document); }
  protected describeUndo(before: SvgDocument): string { return `g#${this.newId} removed; ${this.ids.map(id => this.restoredOrder(before, id)).join('; ')}`; }
  protected apply(): string {
    this.document.group(this.newId, this.ids);
    return `g#${this.newId} created with ${this.ids.length} children`;
  }
}
