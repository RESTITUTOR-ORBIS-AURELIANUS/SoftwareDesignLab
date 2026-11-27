import { Group, Guard, Rect, Text } from '../../src/extensions/index.js';
import type { ShapeProvider } from '../../src/extensions/index.js';
import { Box } from './Box.js';

export class BoxProvider implements ShapeProvider {
  readonly type = 'box';
  readonly fields = ['x','y','width','height','label'];
  readonly textFields = ['label'];
  create(id: string, fields: Record<string, unknown>) {
    const x = Guard.number(fields.x,'x'), y = Guard.number(fields.y,'y');
    const width = Guard.number(fields.width,'width',0), height = Guard.number(fields.height,'height',0);
    const box = new Box(id);
    const rect = new Rect(id + '-rect', x, y, width, height);
    rect.set('fill','#4a90d9');
    box.insert(rect);
    box.insert(new Text(id + '-label', x + 20, y + height / 2 + 5, Guard.string(fields.label,'label',true)));
    return box;
  }
  restoreGroup(group: Group) {
    const box = group.copyStylesTo(new Box(group.id));
    for (const child of group.children) box.insert(child);
    // Resolve both required direct children before admitting the subtree to the document.
    void box.body;
    void box.caption;
    return box;
  }
}
