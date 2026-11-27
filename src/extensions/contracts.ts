import type { Shape } from '../domain/Shape.js';
import type { Group } from '../domain/Group.js';
import type { CreationSchema, ShapeView } from '../domain/types.js';
import type { ApiResult, CommandHelp, DocumentView } from '../application/types.js';
import type { Token } from '../cli/Tokenizer.js';

export interface ShapeProvider extends CreationSchema {
  create(id: string, fields: Record<string, unknown>): Shape;
  /** Promote a fully decoded ordinary group, validating its children first. */
  restoreGroup?(group: Group): Group;
}
export interface Command extends CommandHelp {
  execute(args: Token[], editor: QueryEditor): Promise<string[]>;
}
export interface QueryEditor { getTree(): Promise<ApiResult<DocumentView | ShapeView>> }
export interface AttributeHandler {
  name: string;
  handles(target: ShapeView, attribute: string): boolean;
  apply(target: Shape, attribute: string, value: unknown): string;
  undoMessage?(before: Shape, attribute: string): string;
}
export type TreeRow = ShapeView | DocumentView;
export interface TreeDecorator {
  name: string;
  checkpoint?(document: DocumentView): void;
  suffix(row: TreeRow): string;
}
export interface Contributions {
  shapes: ShapeProvider;
  commands: Command;
  attributes: AttributeHandler;
  decorators: TreeDecorator;
}
export type Category = keyof Contributions;
export interface PluginContext {
  register<K extends Category>(category: K, extension: Contributions[K]): void;
}
export interface Plugin { activate(context: PluginContext, options?: unknown): void | Promise<void> }
export interface Manifest { name: string; contributes: Partial<Record<Category, string[]>> }
