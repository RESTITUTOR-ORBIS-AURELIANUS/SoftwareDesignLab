import { EditCommand } from './EditCommand.js';
import { SvgDocument } from '../../domain/SvgDocument.js';

export class DeleteCommand extends EditCommand {
  constructor(document: SvgDocument, private readonly id: string) { super('delete', document); }
  protected apply(): string {
    const label = this.document.find(this.id).label;
    this.document.delete(this.id);
    return `${label} deleted`;
  }
}
