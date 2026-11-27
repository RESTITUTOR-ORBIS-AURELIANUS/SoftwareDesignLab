import { EditorError } from './EditorError.js';
import { Guard } from './Guard.js';
import { SvgTransform } from './SvgTransform.js';
import { SvgPresentation } from './SvgPresentation.js';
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

  createdMessage(parent?: string | null): string {
    return this.label + ' created' + (parent == null ? '' : ' in g#' + parent);
  }
  get container(): boolean { return false; }
  get label(): string { return `${this.type}#${this.id}`; }
  get children(): readonly Shape[] { return []; }

  protected describePosition(): string { return this.describeGeometry(); }
  movementMessage(dx: number, dy: number, undo = false): string {
    return `${this.label} moved${undo ? ' back' : ''} to ${this.describePosition()}`;
  }
  importPresentation(presentation: SvgPresentation): void { Object.assign(this.#styles, presentation.attributes); }
  get presentation(): Attributes { return { ...this.#styles }; }
  normalizeTransform(transform: SvgTransform, inherited: Attributes): void {
    this.scale(transform.factor); this.move(transform.dx, transform.dy);
    if (transform.factor !== 1) this.#styles['stroke-width'] = Guard.number(Number(inherited['stroke-width'] ?? 1) * transform.factor, 'stroke-width', 0);
  }
  protected setImportedLength(attribute: string, value: number): void { this.#styles[attribute] = Guard.number(value, attribute, 0); }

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
    Object.assign(target.#styles, this.#styles);
    return target;
  }

  get attributes(): Attributes { return { ...this.geometry(), ...this.#styles }; }

  get summary(): string {
    const styles = Object.entries(this.#styles).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, value]) => `${key}=${value}`).join(' ');
    return [this.label, this.describeGeometry(), styles].filter(Boolean).join('  ');
  }

  view(parentId: string | null): ShapeView {
    return { id: this.id, type: this.type, container: this.container, parentId, attributes: this.attributes,
      children: this.children.map(child => child.view(this.id)), summary: this.summary };
  }

  toSvg(): SvgNode {
    return { name: this.type, attributes: { id: this.id, ...this.attributes }, children: this.children.map(child => child.toSvg()) };
  }
}
