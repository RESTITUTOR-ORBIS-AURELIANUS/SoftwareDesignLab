import { Shape } from './Shape.js';
import { Guard } from './Guard.js';
import type { Attributes } from './types.js';

export class Circle extends Shape {
  #cx: number;
  #cy: number;
  #r: number;
  constructor(id: string, cx: number, cy: number, r: number) {
    super(id);
    this.#cx = Guard.number(cx, 'cx');
    this.#cy = Guard.number(cy, 'cy');
    this.#r = Guard.number(r, 'r', 0);
  }
  get type(): string { return 'circle'; }
  protected override describePosition(): string { return `(${this.#cx},${this.#cy})`; }
  move(dx: number, dy: number): void {
    Guard.number(dx, 'dx'); Guard.number(dy, 'dy');
    const cx = Guard.number(this.#cx + dx, 'cx');
    const cy = Guard.number(this.#cy + dy, 'cy');
    this.#cx = cx;
    this.#cy = cy;
  }
  scale(factor: number): void {
    Guard.factor(factor);
    const cx = Guard.number(this.#cx * factor, 'cx');
    const cy = Guard.number(this.#cy * factor, 'cy');
    const r = Guard.number(this.#r * factor, 'r');
    this.#cx = cx;
    this.#cy = cy;
    this.#r = r;
  }
  clone(): Circle { return this.copyStylesTo(new Circle(this.id, this.#cx, this.#cy, this.#r)); }
  protected geometry(): Attributes { return { cx: this.#cx, cy: this.#cy, r: this.#r }; }
  protected setGeometry(attribute: string, value: unknown): void {
    if (attribute === 'cx') { this.#cx = Guard.number(value, attribute); return; }
    if (attribute === 'cy') { this.#cy = Guard.number(value, attribute); return; }
    if (attribute === 'r') { this.#r = Guard.number(value, attribute, 0); return; }
    this.unknownAttribute(attribute);
  }
  protected describeGeometry(): string { return `cx=${this.#cx} cy=${this.#cy} r=${this.#r}`; }
}
