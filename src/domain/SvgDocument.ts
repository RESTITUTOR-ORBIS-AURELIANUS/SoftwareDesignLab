import { Shape } from './Shape.js';
import { Group } from './Group.js';
import { Guard } from './Guard.js';
import { EditorError } from './EditorError.js';
import type { Attributes, ShapeView, SvgNode } from './types.js';
import { SvgPresentation } from './SvgPresentation.js';

interface Location { shape: Shape; parent: Group | null; index: number }
export interface DocumentInfo { width: number; height: number; sourcePath: string | null; elementCount: number; viewBox: readonly number[]; presentation: Attributes }
export interface DocumentView extends DocumentInfo { children: readonly ShapeView[] }

/** Owns the tree and its id index. Shape behavior remains on the polymorphic nodes. */
export class SvgDocument {
  #width: number;
  #height: number;
  #children: Shape[] = [];
  #index = new Map<string, Location>();
  #viewBox?: readonly number[];
  #presentation: Attributes;

  constructor(width = 800, height = 600, viewBox?: readonly number[], presentation = new SvgPresentation()) {
    this.#width = Guard.positive(width, 'width'); this.#height = Guard.positive(height, 'height');
    if (viewBox) {
      if (viewBox.length !== 4) Guard.invalid('viewBox requires four numbers');
      viewBox.forEach(value => Guard.number(value, 'viewBox'));
      Guard.positive(viewBox[2], 'viewBox width'); Guard.positive(viewBox[3], 'viewBox height');
      this.#viewBox = [...viewBox];
    }
    this.#presentation = presentation.attributes;
  }
  get canvas(): { width: number; height: number } { return { width: this.#width, height: this.#height }; }
  get viewBox(): readonly number[] { return this.#viewBox ? [...this.#viewBox] : [0, 0, this.#width, this.#height]; }
  info(sourcePath: string | null): DocumentInfo { return { ...this.canvas, sourcePath, elementCount: this.#index.size, viewBox: this.viewBox, presentation: { ...this.#presentation } }; }
  view(sourcePath: string | null): DocumentView { return { ...this.info(sourcePath), children: this.#children.map(shape => shape.view(null)) }; }
  subtree(id: string): ShapeView {
    const entry = this.location(id);
    return entry.shape.view(entry.parent?.id ?? null);
  }
  find(id: string): Shape { return this.location(id).shape; }
  private location(id: string): Location {
    Guard.id(id);
    const entry = this.#index.get(id);
    if (!entry) throw new EditorError('SHAPE_NOT_FOUND', `no such shape: ${id}`);
    return entry;
  }
  private container(id: string): Group {
    Guard.id(id);
    const shape = this.#index.get(id)?.shape;
    if (!shape) throw new EditorError('CONTAINER_NOT_FOUND', `no such container: ${id}`);
    if (!(shape instanceof Group)) throw new EditorError('NOT_A_CONTAINER', `not a container: ${id}`);
    return shape;
  }
  private requireNewId(id: string): void {
    Guard.id(id);
    if (this.#index.has(id)) throw new EditorError('ID_ALREADY_EXISTS', `id already exists: ${id}`);
  }
  private rebuildIndex(): void {
    const next = new Map<string, Location>();
    const visit = (children: readonly Shape[], parent: Group | null): void => {
      children.forEach((shape, index) => {
        if (next.has(shape.id)) throw new EditorError('ID_ALREADY_EXISTS', `id already exists: ${shape.id}`);
        next.set(shape.id, { shape, parent, index });
        if (shape instanceof Group) visit(shape.children, shape);
      });
    };
    visit(this.#children, null);
    this.#index = next;
  }
  private siblings(parent: Group | null): readonly Shape[] { return parent ? parent.children : this.#children; }
  private insert(shape: Shape, parent: Group | null, index?: number): void {
    if (parent) parent.insert(shape, index);
    else this.#children.splice(index ?? this.#children.length, 0, shape);
  }
  private detach(entry: Location, reordering = false): void {
    if (!reordering) entry.parent?.assertDetachable(entry.shape);
    if (entry.parent) entry.parent.remove(entry.shape);
    else this.#children.splice(this.#children.indexOf(entry.shape), 1);
  }
  private ancestors(id: string): (Group | null)[] {
    const result: (Group | null)[] = [];
    let parent = this.location(id).parent;
    while (parent) { result.push(parent); parent = this.location(parent.id).parent; }
    result.push(null);
    return result;
  }

  add(shape: Shape, parentId: string | null = null): void {
    const parent = parentId === null ? null : this.container(parentId);
    const seen = new Set<string>();
    const validate = (node: Shape): void => {
      this.requireNewId(node.id);
      if (seen.has(node.id)) throw new EditorError('ID_ALREADY_EXISTS', `id already exists: ${node.id}`);
      seen.add(node.id);
      node.children.forEach(validate);
    };
    validate(shape);
    this.insert(shape, parent);
    this.rebuildIndex();
  }
  delete(id: string): void { this.detach(this.location(id)); this.rebuildIndex(); }
  move(id: string, dx: number, dy: number): void { this.find(id).move(dx, dy); }
  scale(id: string, factor: number): void { this.find(id).scale(factor); }
  set(id: string, attribute: string, value: unknown): void { this.find(id).set(Guard.string(attribute, 'attribute'), value); }

  group(newId: string, ids: readonly string[]): void {
    this.requireNewId(newId);
    if (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length) Guard.invalid('ids must be a nonempty list without duplicates');
    const requested = ids.map(id => this.location(id).shape);
    const selected = new Set(requested);
    for (const shape of requested) {
      const ancestor = this.ancestors(shape.id).find(parent => parent && selected.has(parent));
      if (ancestor) throw new EditorError('INVALID_GROUP_SELECTION', `cannot group a container into its own descendant: ${ancestor.id}`);
    }
    const parent = this.ancestors(requested[0]!.id).find(candidate => requested.every(shape => this.ancestors(shape.id).includes(candidate))) ?? null;
    // The index is in document preorder, independent of argument order.
    const ordered = [...this.#index.values()].filter(entry => selected.has(entry.shape));
    const anchors = ordered.map(entry => {
      let branch = entry;
      while (branch.parent !== parent) branch = this.location(branch.parent!.id);
      return branch.index;
    });
    const position = Math.min(...anchors);
    const group = new Group(newId);
    for (const entry of ordered) { this.detach(entry); group.insert(entry.shape); }
    this.insert(group, parent, position);
    this.rebuildIndex();
  }
  ungroup(id: string): void {
    const entry = this.location(id);
    const group = entry.shape;
    if (!(group instanceof Group)) throw new EditorError('NOT_A_CONTAINER', `not a container: ${id}`);
    group.assertUngroupable();
    if (!entry.parent) throw new EditorError('TOP_LEVEL_UNGROUP_FORBIDDEN', `cannot ungroup top-level container: ${id}`);
    this.detach(entry);
    group.children.forEach((child, index) => {
      group.remove(child); this.insert(child, entry.parent, entry.index + index);
    });
    this.rebuildIndex();
  }
  addTo(groupId: string, id: string): void {
    const group = this.container(groupId);
    const entry = this.location(id);
    if (entry.shape === group || this.ancestors(groupId).includes(entry.shape as Group)) {
      throw new EditorError('CYCLIC_GROUPING', `cannot move a container into itself or its descendant: ${id}`);
    }
    this.detach(entry); group.insert(entry.shape); this.rebuildIndex();
  }
  reorder(id: string, front: boolean): void {
    const entry = this.location(id);
    this.detach(entry, true);
    this.insert(entry.shape, entry.parent, front ? this.siblings(entry.parent).length : 0);
    this.rebuildIndex();
  }
  resize(width: number, height: number): void {
    const w = Guard.positive(width, 'width'); const h = Guard.positive(height, 'height');
    this.#width = w; this.#height = h;
  }

  clone(): SvgDocument {
    const copy = new SvgDocument(this.#width, this.#height, this.#viewBox,
      new SvgPresentation(Object.fromEntries(Object.entries(this.#presentation).map(([key, value]) => [key, String(value)])), true));
    copy.#children = this.#children.map(shape => shape.clone());
    copy.rebuildIndex();
    return copy;
  }
  restore(snapshot: SvgDocument): void {
    const copy = snapshot.clone();
    this.#width = copy.#width; this.#height = copy.#height;
    this.#viewBox = copy.#viewBox; this.#presentation = copy.#presentation;
    this.#children = copy.#children; this.#index = copy.#index;
  }
  changedIds(previous: SvgDocument): string[] {
    const encode = (document: SvgDocument): Map<string, string> => new Map([...document.#index].map(([id, entry]) => [id,
      JSON.stringify({ attributes: entry.shape.attributes, parent: entry.parent?.id ?? null, index: entry.index, children: entry.shape.children.map(child => child.id) })]));
    const before = encode(previous), after = encode(this);
    return [...new Set([...before.keys(), ...after.keys()])].filter(id => before.get(id) !== after.get(id));
  }
  toSvg(): SvgNode {
    return { name: 'svg', attributes: { xmlns: 'http://www.w3.org/2000/svg', width: this.#width, height: this.#height,
      viewBox: this.viewBox.join(' '), ...this.#presentation }, children: this.#children.map(shape => shape.toSvg()) };
  }
}
