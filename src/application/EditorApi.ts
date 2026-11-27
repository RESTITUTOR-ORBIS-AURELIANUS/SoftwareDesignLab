import { EditorSession } from './EditorSession.js';
import { HistoryManager } from './commands/HistoryManager.js';
import { EditCommand } from './commands/EditCommand.js';
import { CreateCommand } from './commands/CreateCommand.js';
import { DeleteCommand } from './commands/DeleteCommand.js';
import { MoveCommand } from './commands/MoveCommand.js';
import { ScaleCommand } from './commands/ScaleCommand.js';
import { SetCommand } from './commands/SetCommand.js';
import { GroupCommand } from './commands/GroupCommand.js';
import { UngroupCommand } from './commands/UngroupCommand.js';
import { AddToCommand } from './commands/AddToCommand.js';
import { FrontCommand } from './commands/FrontCommand.js';
import { BackCommand } from './commands/BackCommand.js';
import { SvgDocument } from '../domain/SvgDocument.js';
import { ShapeFactory } from '../domain/ShapeFactory.js';
import { Guard } from '../domain/Guard.js';
import { EditorError } from '../domain/EditorError.js';
import type { DocumentStore } from './ports/DocumentStore.js';
import type { SvgCodec } from './ports/SvgCodec.js';
import type { ApiResult, ChangeReceipt, CreateShapeInput, CreationSchema, OperationResult, DocumentView, ShapeView } from './types.js';

/** Facade over use cases. All session operations (including reads) share one queue. */
export class EditorApi {
  readonly #session = new EditorSession();
  readonly #history = new HistoryManager();
  #tail: Promise<void> = Promise.resolve();
  constructor(private readonly store: DocumentStore, private readonly codec: SvgCodec, private readonly factory: ShapeFactory) {}

  get extensions() { return this.factory.registry; }
  private checkpoint(document: SvgDocument) {
    const warnings = [];
    for (const decorator of this.extensions.all('decorators')) {
      try { decorator.checkpoint?.(document.view(this.#session.sourcePath)); }
      catch { warnings.push({ code: 'DECORATOR_FAILED', message: 'decorator checkpoint failed: ' + decorator.name }); }
    }
    return warnings;
  }

  // Static metadata, independent of session state; returns copies, never domain objects.
  get creationSchemas(): readonly CreationSchema[] { return this.factory.schemas; }

  private run<T>(operation: () => OperationResult<T> | Promise<OperationResult<T>>): Promise<ApiResult<T>> {
    const result = this.#tail.then(async (): Promise<ApiResult<T>> => {
      try {
        const payload = await operation();
        return { ok: true, ...payload, warnings: payload.warnings ?? [], history: this.#history.view };
      } catch (error) {
        const known = error instanceof EditorError ? error : new EditorError('INTERNAL_ERROR', 'internal editor error');
        return { ok: false, error: { code: known.code, message: known.message, details: known.details }, warnings: [], history: this.#history.view };
      }
    });
    this.#tail = result.then(() => undefined, () => undefined);
    return result;
  }

  init(input: { width?: number; height?: number } = {}) {
    return this.run(() => {
      Guard.keys(input, ['width', 'height']);
      const document = new SvgDocument(input.width, input.height);
      this.#session.replace(document, null); this.#history.barrier();
      const warnings = this.checkpoint(document);
      return { data: document.info(null), warnings, message: `canvas ${document.canvas.width}x${document.canvas.height} created` };
    });
  }
  read(input: { path: string }) {
    return this.run(async () => {
      Guard.keys(input, ['path'], ['path']); Guard.string(input.path, 'path');
      const file = await this.store.read(input.path);
      const decoded = this.codec.decode(file.contents);
      this.#session.replace(decoded.document, file.path); this.#history.barrier();
      return { data: decoded.document.info(file.path), warnings: [...decoded.warnings, ...this.checkpoint(decoded.document)],
        message: `read ${input.path} (${decoded.document.info(file.path).elementCount} elements)` };
    });
  }
  save(input: { path?: string } = {}) {
    return this.run(async () => {
      const document = this.#session.document;
      Guard.keys(input, ['path']);
      const path = input.path === undefined ? this.#session.sourcePath : Guard.string(input.path, 'path');
      if (path === null) throw new EditorError('SAVE_PATH_REQUIRED', "no save path. use 'save <file.svg>' first");
      const contents = this.codec.encode(document);
      const savedPath = await this.store.write(path, contents);
      this.#session.savedTo(savedPath); this.#history.barrier();
      const warnings = this.checkpoint(document);
      return { data: document.info(this.#session.sourcePath), warnings, message: `saved to ${path} (${document.info(this.#session.sourcePath).elementCount} elements)` };
    });
  }
  getCanvas() {
    return this.run(() => {
      const data = this.#session.document.canvas;
      return { data, message: `canvas ${data.width}x${data.height}` };
    });
  }
  resizeCanvas(input: { width: number; height: number }) {
    return this.run(() => {
      const document = this.#session.document;
      Guard.keys(input, ['width', 'height'], ['width', 'height']);
      document.resize(input.width, input.height); this.#history.barrier();
      return { data: document.canvas, message: `canvas resized to ${input.width}x${input.height}` };
    });
  }
  private edit(input: unknown, keys: readonly string[], create: (document: SvgDocument) => EditCommand): Promise<ApiResult<ChangeReceipt>> {
    return this.run(() => {
      const document = this.#session.document;
      Guard.keys(input, keys, keys);
      return this.#history.execute(create(document));
    });
  }
  createShape(input: CreateShapeInput): Promise<ApiResult<ChangeReceipt>> {
    return this.run(() => this.#history.execute(new CreateCommand(this.#session.document, this.factory, input)));
  }
  deleteShape(input: { id: string }) { return this.edit(input, ['id'], doc => new DeleteCommand(doc, input.id)); }
  moveShape(input: { id: string; dx: number; dy: number }) { return this.edit(input, ['id', 'dx', 'dy'], doc => new MoveCommand(doc, input.id, input.dx, input.dy)); }
  scaleShape(input: { id: string; factor: number }) { return this.edit(input, ['id', 'factor'], doc => new ScaleCommand(doc, input.id, input.factor)); }
  setAttribute(input: { id: string; attribute: string; value: unknown }, format: 'typed' | 'text' = 'typed') {
    return this.edit(input, ['id', 'attribute', 'value'], doc => {
      const value = format === 'text' && typeof input.value === 'string'
        ? this.factory.attributeFromText(doc.find(input.id).type, input.attribute, input.value)
        : input.value;
      return new SetCommand(doc, input.id, input.attribute, value, this.extensions.all('attributes'));
    });
  }
  groupShapes(input: { newGroupId: string; ids: string[] }) { return this.edit(input, ['newGroupId', 'ids'], doc => new GroupCommand(doc, input.newGroupId, input.ids)); }
  ungroupShape(input: { id: string }) { return this.edit(input, ['id'], doc => new UngroupCommand(doc, input.id)); }
  addToGroup(input: { groupId: string; id: string }) { return this.edit(input, ['groupId', 'id'], doc => new AddToCommand(doc, input.groupId, input.id)); }
  bringToFront(input: { id: string }) { return this.edit(input, ['id'], doc => new FrontCommand(doc, input.id)); }
  sendToBack(input: { id: string }) { return this.edit(input, ['id'], doc => new BackCommand(doc, input.id)); }

  getTree(input: { id?: string } = {}): Promise<ApiResult<DocumentView | ShapeView>> {
    return this.run<DocumentView | ShapeView>(() => {
      const document = this.#session.document;
      Guard.keys(input, ['id']);
      return { data: input.id === undefined ? document.view(this.#session.sourcePath) : document.subtree(input.id) };
    });
  }
  getShape(input: { id: string }) {
    return this.run(() => {
      const document = this.#session.document; Guard.keys(input, ['id'], ['id']);
      const view = document.subtree(input.id);
      return { data: { id: view.id, type: view.type, parentId: view.parentId, attributes: view.attributes, childIds: view.children.map(child => child.id) } };
    });
  }
  help() { return this.run(() => ({ data: this.extensions.all('commands').map(({name, syntax, description}) => ({name, syntax, description})) })); }
  undo() { return this.run(() => { void this.#session.document; return this.#history.undo(); }); }
  redo() { return this.run(() => { void this.#session.document; return this.#history.redo(); }); }
}
