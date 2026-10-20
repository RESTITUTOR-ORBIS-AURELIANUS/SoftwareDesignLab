import { SvgDocument } from '../../domain/SvgDocument.js';
import type { ChangeReceipt, OperationResult } from '../types.js';

/** Template method: every concrete Command gets the same transaction boundary. */
export abstract class EditCommand {
  #before?: SvgDocument;
  #after?: SvgDocument;
  #affectedIds: string[] = [];
  #executeMessage = '';
  #undoMessage = '';
  protected constructor(public readonly name: string, protected readonly document: SvgDocument) {}
  protected abstract apply(): string;
  protected abstract describeUndo(before: SvgDocument): string;
  protected restoredShape(before: SvgDocument, id: string): string {
    const view = before.subtree(id);
    return `${before.find(id).label} restored into ${view.parentId === null ? 'svg' : `g#${view.parentId}`}`;
  }
  protected restoredOrder(before: SvgDocument, id: string): string {
    const view = before.subtree(id);
    const siblings = view.parentId === null ? before.view(null).children : before.subtree(view.parentId).children;
    return `${this.restoredShape(before, id)} at position ${siblings.findIndex(child => child.id === id) + 1}`;
  }

  execute(): OperationResult<ChangeReceipt> {
    const before = this.document.clone();
    try {
      const message = this.apply();
      const after = this.document.clone();
      const affectedIds = this.document.changedIds(before);
      const undoMessage = this.describeUndo(before);
      this.#before = before; this.#after = after; this.#affectedIds = affectedIds;
      this.#executeMessage = message; this.#undoMessage = undoMessage;
      return { data: this.receipt, message };
    } catch (error) {
      this.document.restore(before);
      throw error;
    }
  }
  get receipt(): ChangeReceipt { return { command: this.name, affectedIds: [...this.#affectedIds] }; }
  undo(): string {
    if (!this.#before) throw new Error('Command has not executed');
    this.document.restore(this.#before);
    return this.#undoMessage;
  }
  redo(): string {
    if (!this.#after) throw new Error('Command has not executed');
    this.document.restore(this.#after);
    return this.#executeMessage;
  }
}
