import { SvgDocument } from '../../domain/SvgDocument.js';
import type { ChangeReceipt, OperationResult } from '../types.js';

/** Template method: every concrete Command gets the same transaction boundary. */
export abstract class EditCommand {
  #before?: SvgDocument;
  #after?: SvgDocument;
  #affectedIds: string[] = [];
  protected constructor(public readonly name: string, protected readonly document: SvgDocument) {}
  protected abstract apply(): string;

  execute(): OperationResult<ChangeReceipt> {
    const before = this.document.clone();
    try {
      const message = this.apply();
      const after = this.document.clone();
      const affectedIds = this.document.changedIds(before);
      this.#before = before; this.#after = after; this.#affectedIds = affectedIds;
      return { data: this.receipt, message };
    } catch (error) {
      this.document.restore(before);
      throw error;
    }
  }
  get receipt(): ChangeReceipt { return { command: this.name, affectedIds: [...this.#affectedIds] }; }
  undo(): void {
    if (!this.#before) throw new Error('Command has not executed');
    this.document.restore(this.#before);
  }
  redo(): void {
    if (!this.#after) throw new Error('Command has not executed');
    this.document.restore(this.#after);
  }
}
