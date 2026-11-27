import { EditorError, Group, Rect, Text } from '../../src/extensions/index.js';
import type { Shape } from '../../src/extensions/index.js';

export class Box extends Group {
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
