import { EditCommand } from './EditCommand.js';
import { SvgDocument } from '../../domain/SvgDocument.js';

export class ScaleCommand extends EditCommand {
  constructor(document: SvgDocument, private readonly id: string, private readonly factor: number) { super('scale', document); }
  protected apply(): string {
    this.document.scale(this.id, this.factor);
    return `${this.document.find(this.id).label} scaled by ${this.factor}`;
  }
}
