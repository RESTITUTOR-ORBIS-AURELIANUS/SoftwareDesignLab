import { EditCommand } from './EditCommand.js';
import { SvgDocument } from '../../domain/SvgDocument.js';

export class MoveCommand extends EditCommand {
  constructor(document: SvgDocument, private readonly id: string, private readonly dx: number, private readonly dy: number) { super('move', document); }
  protected apply(): string {
    this.document.move(this.id, this.dx, this.dy);
    return `${this.document.find(this.id).label} moved by (${this.dx},${this.dy})`;
  }
}
