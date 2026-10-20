import { EditCommand } from './EditCommand.js';
import { SvgDocument } from '../../domain/SvgDocument.js';

export class UngroupCommand extends EditCommand {
  constructor(document: SvgDocument, private readonly id: string) { super('ungroup', document); }
  protected describeUndo(before: SvgDocument): string { return `${this.restoredOrder(before, this.id)} with ${before.find(this.id).children.length} children`; }
  protected apply(): string {
    this.document.ungroup(this.id);
    return `g#${this.id} ungrouped`;
  }
}
