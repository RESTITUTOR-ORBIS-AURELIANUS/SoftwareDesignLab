import { EditCommand } from './EditCommand.js';
import { SvgDocument } from '../../domain/SvgDocument.js';
import { ShapeFactory } from '../../domain/ShapeFactory.js';
import type { CreateShapeInput } from '../../domain/types.js';

export class CreateCommand extends EditCommand {
  constructor(document: SvgDocument, private readonly factory: ShapeFactory, private readonly input: CreateShapeInput) { super('create', document); }
  protected describeUndo(): string { return `${this.document.find(this.input.id).label} deleted`; }
  protected apply(): string {
    const shape = this.factory.create(this.input);
    this.document.add(shape, this.input.parentId ?? null);
    return `${shape.label} created${this.input.parentId == null ? '' : ` in g#${this.input.parentId}`}`;
  }
}
