import { EditorError } from './EditorError.js';
import { Guard } from './Guard.js';
import type { Attributes, ShapeView, SvgNode } from './types.js';

export abstract class Shape {
  readonly #id: string;
  readonly #styles: Attributes = {};
  protected constructor(id: string) { this.#id = Guard.id(id); }
  get id(): string { return this.#id; }
  abstract get type(): string;
  abstract move(dx: number, dy: number): void;
  abstract scale(factor: number): void;
  abstract clone(): Shape;
  protected abstract geometry(): Attributes;
  protected abstract setGeometry(attribute: string, value: unknown): void;
  protected abstract describeGeometry(): string;

  get label(): string { return `${this.type}#${this.id}`; }
  get children(): readonly Shape[] { return []; }

  set(attribute: string, value: unknown): void {
    if (attribute === 'fill' || attribute === 'stroke') {
      this.#styles[attribute] = Guard.string(value, attribute);
    } else if (attribute === 'stroke-width') {
      this.#styles[attribute] = Guard.number(value, attribute, 0);
    } else {
      this.setGeometry(attribute, value);
    }
  }

  protected unknownAttribute(attribute: string): never {
    throw new EditorError('UNKNOWN_ATTRIBUTE', `unknown attribute: ${attribute}`);
  }

  protected copyStylesTo<T extends Shape>(target: T): T {
    for (const [key, value] of Object.entries(this.#styles)) target.set(key, value);
    return target;
  }

  get attributes(): Attributes { return { ...this.geometry(), ...this.#styles }; }

  get summary(): string {
    const styles = Object.entries(this.#styles).map(([key, value]) => `${key}=${value}`).join(' ');
    return [this.label, this.describeGeometry(), styles].filter(Boolean).join('  ');
  }

  view(parentId: string | null): ShapeView {
    return { id: this.id, type: this.type, parentId, attributes: this.attributes,
      children: this.children.map(child => child.view(this.id)), summary: this.summary };
  }

  toSvg(): SvgNode {
    return { name: this.type, attributes: { id: this.id, ...this.attributes }, children: this.children.map(child => child.toSvg()) };
  }
}
