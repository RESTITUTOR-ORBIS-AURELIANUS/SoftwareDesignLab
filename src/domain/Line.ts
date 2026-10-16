import { Shape } from './Shape.js';
import { Guard } from './Guard.js';
import type { Attributes } from './types.js';

export class Line extends Shape {
  #x1: number;
  #y1: number;
  #x2: number;
  #y2: number;
  constructor(id: string, x1: number, y1: number, x2: number, y2: number) {
    super(id);
    this.#x1 = Guard.number(x1, 'x1');
    this.#y1 = Guard.number(y1, 'y1');
    this.#x2 = Guard.number(x2, 'x2');
    this.#y2 = Guard.number(y2, 'y2');
  }
  get type(): string { return 'line'; }
  move(dx: number, dy: number): void {
    Guard.number(dx, 'dx'); Guard.number(dy, 'dy');
    const x1 = Guard.number(this.#x1 + dx, 'x1');
    const x2 = Guard.number(this.#x2 + dx, 'x2');
    const y1 = Guard.number(this.#y1 + dy, 'y1');
    const y2 = Guard.number(this.#y2 + dy, 'y2');
    this.#x1 = x1;
    this.#x2 = x2;
    this.#y1 = y1;
    this.#y2 = y2;
  }
  scale(factor: number): void {
    Guard.factor(factor);
    const x1 = Guard.number(this.#x1 * factor, 'x1');
    const y1 = Guard.number(this.#y1 * factor, 'y1');
    const x2 = Guard.number(this.#x2 * factor, 'x2');
    const y2 = Guard.number(this.#y2 * factor, 'y2');
    this.#x1 = x1;
    this.#y1 = y1;
    this.#x2 = x2;
    this.#y2 = y2;
  }
  clone(): Line { return this.copyStylesTo(new Line(this.id, this.#x1, this.#y1, this.#x2, this.#y2)); }
  protected geometry(): Attributes { return { x1: this.#x1, y1: this.#y1, x2: this.#x2, y2: this.#y2 }; }
  protected setGeometry(attribute: string, value: unknown): void {
    if (attribute === 'x1') { this.#x1 = Guard.number(value, attribute); return; }
    if (attribute === 'y1') { this.#y1 = Guard.number(value, attribute); return; }
    if (attribute === 'x2') { this.#x2 = Guard.number(value, attribute); return; }
    if (attribute === 'y2') { this.#y2 = Guard.number(value, attribute); return; }
    this.unknownAttribute(attribute);
  }
  protected describeGeometry(): string { return `(${this.#x1},${this.#y1}) -> (${this.#x2},${this.#y2})`; }
}
