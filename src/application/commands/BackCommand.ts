import { EditCommand } from './EditCommand.js';
import { SvgDocument } from '../../domain/SvgDocument.js';

export class BackCommand extends EditCommand {
  constructor(document: SvgDocument, private readonly id: string) { super('back', document); }
  protected describeUndo(before: SvgDocument): string { return this.restoredOrder(before, this.id); }
  protected apply(): string {
    this.document.reorder(this.id, false);
    return `${this.document.find(this.id).label} sent to back`;
  }
}
