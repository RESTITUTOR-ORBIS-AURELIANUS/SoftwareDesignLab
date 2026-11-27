import { EditorError, Group, Guard, Rect, Text } from '../../src/extensions/index.js';
import type { AttributeHandler, Plugin, Shape, ShapeProvider, ShapeView, TreeDecorator, TreeRow } from '../../src/extensions/index.js';

class Box extends Group {
  override get type() { return 'box'; }
  override get summary() { return super.summary.replace(/^box#/, 'g#'); }

  get body(): Rect {
    const rect = this.children.find(child => child.id === this.id + '-rect');
    if (!(rect instanceof Rect)) throw new EditorError('INVALID_BOX', 'invalid box: expected rect#' + this.id + '-rect');
    return rect;
  }
  get caption(): Text {
    const text = this.children.find(child => child.id === this.id + '-label');
    if (!(text instanceof Text)) throw new EditorError('INVALID_BOX', 'invalid box: expected text#' + this.id + '-label');
    return text;
  }
  override assertDetachable(child: Shape) {
    if (child === this.body || child === this.caption)
      throw new EditorError('COMPOSITE_PART', 'cannot detach composite part: ' + child.id);
  }
  override assertUngroupable(): never {
    throw new EditorError('COMPOSITE', 'cannot ungroup composite shape: ' + this.id);
  }
  override createdMessage(parent?: string | null) {
    return `${this.label} created (g#${this.id} + ${this.body.label} + ${this.caption.label})` +
      (parent == null ? '' : ' in g#' + parent);
  }
  override clone(): Box {
    const copy = this.copyStylesTo(new Box(this.id));
    for (const child of this.children) copy.insert(child.clone());
    return copy;
  }
  override toSvg() {
    const node = super.toSvg();
    return { ...node, name: 'g', attributes: { ...node.attributes, 'data-kind': 'box' } };
  }
}

class BoxProvider implements ShapeProvider {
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

class BoxAttributes implements AttributeHandler {
  readonly name = 'box-attributes';
  handles(target: ShapeView, attribute: string) {
    return target.type === 'box' && (attribute === 'fill' || attribute === 'label');
  }
  apply(target: Shape, attribute: string, value: unknown) {
    if (!(target instanceof Box)) throw new EditorError('INVALID_BOX', 'expected box');
    if (attribute === 'fill') {
      target.body.set('fill', value);
      return target.label + ' fill propagated to ' + target.body.id;
    }
    target.caption.set('text', value);
    return target.label + ' label updated: ' + JSON.stringify(value);
  }
  undoMessage(target: Shape, attribute: string) {
    if (!(target instanceof Box)) throw new EditorError('INVALID_BOX', 'expected box');
    const value = attribute === 'fill' ? target.body.attributes.fill : target.caption.attributes.text;
    return target.label + ' ' + attribute + ' restored: ' + (value === undefined ? '(unset)' : JSON.stringify(value));
  }
}

class BoxTypeLabel implements TreeDecorator {
  readonly name = 'box-type-label';
  suffix(row: TreeRow) { return 'type' in row && row.type === 'box' ? '(box)' : ''; }
}

export default { activate(ctx) {
  ctx.register('shapes', new BoxProvider());
  ctx.register('attributes', new BoxAttributes());
  ctx.register('decorators', new BoxTypeLabel());
} } satisfies Plugin;
