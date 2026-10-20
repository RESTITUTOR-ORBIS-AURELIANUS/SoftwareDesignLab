import { Shape } from './Shape.js';
import { Guard } from './Guard.js';
import { SvgTransform } from './SvgTransform.js';
import type { Attributes, SvgNode } from './types.js';

export class Text extends Shape {
  #x: number;
  #y: number;
  #text: string;
  constructor(id: string, x: number, y: number, text: string) {
    super(id);
    this.#x = Guard.number(x, 'x'); this.#y = Guard.number(y, 'y');
    this.#text = Guard.string(text, 'text', true);
  }
  get type(): string { return 'text'; }
  move(dx: number, dy: number): void {
    Guard.number(dx, 'dx'); Guard.number(dy, 'dy');
    const x = Guard.number(this.#x + dx, 'x');
    const y = Guard.number(this.#y + dy, 'y');
    this.#x = x; this.#y = y;
  }
  scale(factor: number): void {
    Guard.factor(factor);
    const x = Guard.number(this.#x * factor, 'x');
    const y = Guard.number(this.#y * factor, 'y');
    this.#x = x; this.#y = y;
  }
  clone(): Text { return this.copyStylesTo(new Text(this.id, this.#x, this.#y, this.#text)); }
  override normalizeTransform(transform: SvgTransform, inherited: Attributes): void {
    super.normalizeTransform(transform, inherited);
    if (transform.factor !== 1) this.setImportedLength('font-size', Number(inherited['font-size'] ?? 16) * transform.factor);
  }
  protected override describePosition(): string { return `(${this.#x},${this.#y})`; }
  protected geometry(): Attributes { return { x: this.#x, y: this.#y, text: this.#text }; }
  protected setGeometry(attribute: string, value: unknown): void {
    if (attribute === 'x') { this.#x = Guard.number(value, attribute); return; }
    if (attribute === 'y') { this.#y = Guard.number(value, attribute); return; }
    if (attribute === 'text') { this.#text = Guard.string(value, attribute, true); return; }
    this.unknownAttribute(attribute);
  }
  protected describeGeometry(): string { return `(${this.#x},${this.#y}) ${JSON.stringify(this.#text)}`; }
  override toSvg(): SvgNode {
    const { text, ...attributes } = this.attributes;
    return { name: this.type, attributes: { id: this.id, ...attributes }, children: [], text: String(text) };
  }
}
