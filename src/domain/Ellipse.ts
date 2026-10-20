import { Shape } from './Shape.js';
import { Guard } from './Guard.js';
import type { Attributes } from './types.js';

export class Ellipse extends Shape {
  #cx: number;
  #cy: number;
  #rx: number;
  #ry: number;
  constructor(id: string, cx: number, cy: number, rx: number, ry: number) {
    super(id);
    this.#cx = Guard.number(cx, 'cx');
    this.#cy = Guard.number(cy, 'cy');
    this.#rx = Guard.number(rx, 'rx', 0);
    this.#ry = Guard.number(ry, 'ry', 0);
  }
  get type(): string { return 'ellipse'; }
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
    const rx = Guard.number(this.#rx * factor, 'rx');
    const ry = Guard.number(this.#ry * factor, 'ry');
    this.#cx = cx;
    this.#cy = cy;
    this.#rx = rx;
    this.#ry = ry;
  }
  clone(): Ellipse { return this.copyStylesTo(new Ellipse(this.id, this.#cx, this.#cy, this.#rx, this.#ry)); }
  protected geometry(): Attributes { return { cx: this.#cx, cy: this.#cy, rx: this.#rx, ry: this.#ry }; }
  protected setGeometry(attribute: string, value: unknown): void {
    if (attribute === 'cx') { this.#cx = Guard.number(value, attribute); return; }
    if (attribute === 'cy') { this.#cy = Guard.number(value, attribute); return; }
    if (attribute === 'rx') { this.#rx = Guard.number(value, attribute, 0); return; }
    if (attribute === 'ry') { this.#ry = Guard.number(value, attribute, 0); return; }
    this.unknownAttribute(attribute);
  }
  protected describeGeometry(): string { return `cx=${this.#cx} cy=${this.#cy} rx=${this.#rx} ry=${this.#ry}`; }
}
