import type { Attributes, DocumentView, Plugin, TreeDecorator, TreeRow } from '../../src/extensions/index.js';

const root = Symbol('canvas');
function key(row: TreeRow) { return 'id' in row ? row.id : root; }
function sorted(attributes: Attributes) {
  return Object.keys(attributes).sort().map(name => [name, attributes[name]]);
}
function signature(row: TreeRow) {
  const local = 'id' in row ? [row.type, row.parentId, sorted(row.attributes)]
    : [row.width, row.height, row.viewBox, sorted(row.presentation)];
  return JSON.stringify([...local, row.children.map(child => child.id)]);
}

export class ModifiedStar implements TreeDecorator {
  readonly name = 'modified-star';
  private baseline = new Map<string | symbol, string>();
  private dirty = new WeakMap<TreeRow, boolean>();

  checkpoint(document: DocumentView) {
    this.baseline.clear();
    this.dirty = new WeakMap();
    const visit = (row: TreeRow) => {
      this.baseline.set(key(row), signature(row));
      row.children.forEach(visit);
    };
    visit(document);
  }

  private changed(row: TreeRow): boolean {
    const cached = this.dirty.get(row);
    if (cached !== undefined) return cached;
    const changed = signature(row) !== this.baseline.get(key(row)) || row.children.some(child => this.changed(child));
    this.dirty.set(row, changed);
    return changed;
  }

  suffix(row: TreeRow) { return this.changed(row) ? '*' : ''; }
}

export default { activate(ctx) { ctx.register('decorators', new ModifiedStar()); } } satisfies Plugin;
