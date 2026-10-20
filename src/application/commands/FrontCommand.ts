import { EditCommand } from './EditCommand.js';
import { SvgDocument } from '../../domain/SvgDocument.js';

export class FrontCommand extends EditCommand {
  constructor(document: SvgDocument, private readonly id: string) { super('front', document); }
  protected describeUndo(before: SvgDocument): string { return this.restoredOrder(before, this.id); }
  protected apply(): string {
    this.document.reorder(this.id, true);
    return `${this.document.find(this.id).label} brought to front`;
  }
}
