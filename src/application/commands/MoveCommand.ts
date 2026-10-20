import { EditCommand } from './EditCommand.js';
import { SvgDocument } from '../../domain/SvgDocument.js';

export class MoveCommand extends EditCommand {
  constructor(document: SvgDocument, private readonly id: string, private readonly dx: number, private readonly dy: number) { super('move', document); }
  protected describeUndo(before: SvgDocument): string { return before.find(this.id).movementMessage(-this.dx, -this.dy, true); }
  protected apply(): string {
    this.document.move(this.id, this.dx, this.dy);
    return this.document.find(this.id).movementMessage(this.dx, this.dy);
  }
}
