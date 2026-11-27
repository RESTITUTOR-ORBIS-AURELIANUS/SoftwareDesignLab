import type { TreeDecorator, TreeRow } from '../../src/extensions/index.js';

export class BoxTypeLabel implements TreeDecorator {
  readonly name = 'box-type-label';
  suffix(row: TreeRow) { return 'type' in row && row.type === 'box' ? '(box)' : ''; }
}
