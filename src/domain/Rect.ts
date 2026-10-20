import { Shape } from './Shape.js';
import { Guard } from './Guard.js';
import type { Attributes } from './types.js';

export class Rect extends Shape {
  #x: number;
  #y: number;
  #width: number;
  #height: number;
  constructor(id: string, x: number, y: number, width: number, height: number) {
    super(id);
    this.#x = Guard.number(x, 'x');
    this.#y = Guard.number(y, 'y');
    this.#width = Guard.number(width, 'width', 0);
    this.#height = Guard.number(height, 'height', 0);
  }
  get type(): string { return 'rect'; }
  protected override describePosition(): string { return `(${this.#x},${this.#y})`; }
  move(dx: number, dy: number): void {
    Guard.number(dx, 'dx'); Guard.number(dy, 'dy');
    const x = Guard.number(this.#x + dx, 'x');
    const y = Guard.number(this.#y + dy, 'y');
    this.#x = x;
    this.#y = y;
  }
  scale(factor: number): void {
    Guard.factor(factor);
    const x = Guard.number(this.#x * factor, 'x');
    const y = Guard.number(this.#y * factor, 'y');
    const width = Guard.number(this.#width * factor, 'width');
    const height = Guard.number(this.#height * factor, 'height');
    this.#x = x;
    this.#y = y;
    this.#width = width;
    this.#height = height;
  }
  clone(): Rect { return this.copyStylesTo(new Rect(this.id, this.#x, this.#y, this.#width, this.#height)); }
  protected geometry(): Attributes { return { x: this.#x, y: this.#y, width: this.#width, height: this.#height }; }
  protected setGeometry(attribute: string, value: unknown): void {
    if (attribute === 'x') { this.#x = Guard.number(value, attribute); return; }
    if (attribute === 'y') { this.#y = Guard.number(value, attribute); return; }
    if (attribute === 'width') { this.#width = Guard.number(value, attribute, 0); return; }
    if (attribute === 'height') { this.#height = Guard.number(value, attribute, 0); return; }
    this.unknownAttribute(attribute);
  }
  protected describeGeometry(): string { return `x=${this.#x} y=${this.#y} w=${this.#width} h=${this.#height}`; }
}
