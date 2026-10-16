import { EditCommand } from './EditCommand.js';
import { EditorError } from '../../domain/EditorError.js';
import type { ChangeReceipt, HistoryReceipt, HistoryView, OperationResult } from '../types.js';

export class HistoryManager {
  readonly #undo: EditCommand[] = [];
  readonly #redo: EditCommand[] = [];
  #blockedByIo = false;

  execute(command: EditCommand): OperationResult<ChangeReceipt> {
    const result = command.execute();
    this.#undo.push(command); this.#redo.length = 0; this.#blockedByIo = false;
    return result;
  }
  barrier(): void { this.#undo.length = 0; this.#redo.length = 0; this.#blockedByIo = true; }
  get view(): HistoryView {
    return { blockedByIo: this.#blockedByIo, undoDepth: this.#undo.length, redoDepth: this.#redo.length,
      canUndo: !this.#blockedByIo && this.#undo.length > 0, canRedo: !this.#blockedByIo && this.#redo.length > 0 };
  }
  private checkBarrier(): void {
    if (this.#blockedByIo) throw new EditorError('HISTORY_BLOCKED_BY_IO', 'undo not allowed after io command');
  }
  undo(): OperationResult<HistoryReceipt> {
    this.checkBarrier();
    const command = this.#undo.at(-1);
    if (!command) throw new EditorError('EMPTY_UNDO_STACK', 'nothing to undo');
    command.undo();
    this.#undo.pop(); this.#redo.push(command);
    return { data: { ...command.receipt, action: 'undo' }, message: `${command.name} undone` };
  }
  redo(): OperationResult<HistoryReceipt> {
    this.checkBarrier();
    const command = this.#redo.at(-1);
    if (!command) throw new EditorError('EMPTY_REDO_STACK', 'nothing to redo');
    command.redo();
    this.#redo.pop(); this.#undo.push(command);
    return { data: { ...command.receipt, action: 'redo' }, message: `${command.name} redone` };
  }
}
