import { EditCommand } from './EditCommand.js';
import { SvgDocument } from '../../domain/SvgDocument.js';

export class AddToCommand extends EditCommand {
  constructor(document: SvgDocument, private readonly groupId: string, private readonly id: string) { super('addto', document); }
  protected describeUndo(before: SvgDocument): string { return this.restoredOrder(before, this.id); }
  protected apply(): string {
    this.document.addTo(this.groupId, this.id);
    return `${this.document.find(this.id).label} added to g#${this.groupId}`;
  }
}
