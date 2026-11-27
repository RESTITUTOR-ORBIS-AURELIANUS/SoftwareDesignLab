import { Shape } from './Shape.js';
import { Guard } from './Guard.js';
import type { Attributes } from './types.js';

export class Group extends Shape {
  #children: Shape[] = [];
  constructor(id: string) { super(id); }
  assertDetachable(_child: Shape): void {}
  assertUngroupable(): void {}
  override get container(): boolean { return true; }
  get type(): string { return 'g'; }
  override get children(): readonly Shape[] { return [...this.#children]; }
  override normalizeTransform(): void { /* The decoder applies the composed transform to each leaf once. */ }
  override movementMessage(dx: number, dy: number, undo = false): string {
    return `${this.label} moved${undo ? ' back' : ''} by (${dx},${dy})`;
  }
  insert(shape: Shape, index = this.#children.length): void {
    if (shape === this || shape.children.some(child => this.isWithin(child))) Guard.invalid('cyclic shape tree');
    if (this.#children.includes(shape)) Guard.invalid('shape already attached');
    this.#children.splice(index, 0, shape);
  }
  private isWithin(shape: Shape): boolean { return shape === this || shape.children.some(child => this.isWithin(child)); }
  remove(shape: Shape): void {
    const index = this.#children.indexOf(shape);
    if (index < 0) Guard.invalid('shape is not a child');
    this.#children.splice(index, 1);
  }
  move(dx: number, dy: number): void {
    Guard.number(dx, 'dx'); Guard.number(dy, 'dy');
    for (const child of this.#children) child.move(dx, dy);
  }
  scale(factor: number): void {
    Guard.factor(factor);
    for (const child of this.#children) child.scale(factor);
  }
  clone(): Group {
    const group = this.copyStylesTo(new Group(this.id));
    for (const child of this.#children) group.insert(child.clone());
    return group;
  }
  protected geometry(): Attributes { return {}; }
  protected setGeometry(attribute: string): void { this.unknownAttribute(attribute); }
  protected describeGeometry(): string { return ''; }
}
