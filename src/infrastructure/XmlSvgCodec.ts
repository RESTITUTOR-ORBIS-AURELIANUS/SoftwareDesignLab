import { DOMParser } from '@xmldom/xmldom';
import type { Element, Node as XmlNode } from '@xmldom/xmldom';
import { SvgDocument } from '../domain/SvgDocument.js';
import { ShapeFactory } from '../domain/ShapeFactory.js';
import { Group } from '../domain/Group.js';
import { Shape } from '../domain/Shape.js';
import { EditorError } from '../domain/EditorError.js';
import { Guard } from '../domain/Guard.js';
import { SvgTransform } from '../domain/SvgTransform.js';
import { SvgPresentation } from '../domain/SvgPresentation.js';
import type { Attributes, SvgNode } from '../domain/types.js';
import type { SvgCodec } from '../application/ports/SvgCodec.js';
import type { Warning } from '../application/types.js';

/** XML mechanics only. All element-name dispatch remains in ShapeFactory. */
export class XmlSvgCodec implements SvgCodec {
  static readonly namespace = 'http://www.w3.org/2000/svg';
  constructor(private readonly factory: ShapeFactory) {}

  decode(contents: string): { document: SvgDocument; warnings: Warning[] } {
    try { return this.parse(contents); }
    catch (error) {
      if (error instanceof EditorError && error.code !== 'INVALID_ARGUMENT') throw error;
      throw new EditorError('INVALID_SVG', `invalid svg: ${error instanceof Error ? error.message : 'cannot parse document'}`);
    }
  }

  private parse(contents: string): { document: SvgDocument; warnings: Warning[] } {
    const xml = new DOMParser({ onError: (_level, message) => { throw new Error(message); } }).parseFromString(contents, 'image/svg+xml');
    for (let node = xml.firstChild; node; node = node.nextSibling) {
      if (node.nodeType === 10 || (node.nodeType === 7 && node.nodeName !== 'xml')) this.unsupported(node.nodeName);
    }
    const root = xml.documentElement;
    if (!root || root.localName !== 'svg') throw new EditorError('INVALID_SVG', 'invalid svg: expected <svg> root');
    const rootAttributes = this.attributes(root);
    for (const key of Object.keys(rootAttributes)) if (!['xmlns', 'width', 'height', 'viewBox', ...SvgPresentation.attributeNames].includes(key)) this.unsupported(`svg.${key}`);
    const width = this.dimension(rootAttributes.width, 'width');
    const height = this.dimension(rootAttributes.height, 'height');
    let viewBox: number[] | undefined;
    if (rootAttributes.viewBox !== undefined) {
      const parts = rootAttributes.viewBox.trim().split(/[\s,]+/).map(part => Guard.parseNumber(part, 'viewBox'));
      if (parts.length !== 4) Guard.invalid('viewBox requires four numbers');
      Guard.positive(parts[2], 'viewBox width'); Guard.positive(parts[3], 'viewBox height');
      if (parts[0] !== 0 || parts[1] !== 0 || parts[2] !== width || parts[3] !== height) viewBox = parts;
    }
    const rootPresentation = new SvgPresentation(rootAttributes, true);
    const rootTransform = new SvgTransform();
    const document = new SvgDocument(width, height, viewBox, rootPresentation);
    const usedIds = new Set<string>();
    const scan = (element: Element): void => {
      const id = element.getAttribute('id');
      if (id) {
        Guard.id(id);
        if (usedIds.has(id)) throw new EditorError('ID_ALREADY_EXISTS', `id already exists: ${id}`);
        usedIds.add(id);
      }
      this.elements(element).forEach(scan);
    };
    this.elements(root).forEach(scan);
    const warnings: Warning[] = [];
    const build = (element: Element, parentTransform: SvgTransform, inherited: Attributes): Shape => {
      const attributes = this.attributes(element);
      const type = element.localName ?? element.tagName;
      let id = attributes.id;
      if (!id) {
        let sequence = 1;
        while (usedIds.has(`${type}${sequence}`)) sequence++;
        id = `${type}${sequence}`; usedIds.add(id);
        warnings.push({ code: 'ASSIGNED_ID', message: `assigned id ${id} to unnamed <${type}>` });
      }
      const kind = type === 'g' ? attributes['data-kind'] : undefined;
      if (kind !== undefined) delete attributes['data-kind'];
      const shape = this.factory.fromSvg(type, id, attributes, this.directText(element));
      const transform = parentTransform.compose(SvgTransform.parse(attributes.transform));
      const presentation = { ...inherited, ...shape.presentation };
      shape.normalizeTransform(transform, presentation);
      for (const child of this.elements(element)) {
        if (!(shape instanceof Group)) throw new EditorError('INVALID_SVG', `invalid svg: <${type}> cannot contain elements`);
        shape.insert(build(child, transform, presentation));
      }
      return kind && shape instanceof Group ? this.factory.restore(shape, kind) : shape;
    };
    if (this.directText(root).trim()) throw new EditorError('INVALID_SVG', 'invalid svg: unexpected text in root');
    for (const element of this.elements(root)) document.add(build(element, rootTransform, rootPresentation.attributes));
    return { document, warnings };
  }

  private dimension(value: string | undefined, name: string): number {
    if (value === undefined) throw new EditorError('INVALID_SVG', `invalid svg: missing canvas ${name}`);
    return Guard.positive(Guard.parseNumber(value.trim().replace(/px$/, ''), name), name);
  }
  private attributes(element: Element): Record<string, string> {
    if (element.namespaceURI && element.namespaceURI !== XmlSvgCodec.namespace) this.unsupported(`namespace: ${element.namespaceURI}`);
    const result: Record<string, string> = Object.create(null);
    for (let index = 0; index < element.attributes.length; index++) {
      const attribute = element.attributes.item(index)!;
      result[attribute.name] = attribute.value;
    }
    return result;
  }
  private elements(node: XmlNode): Element[] {
    const children: Element[] = [];
    for (let child = node.firstChild; child; child = child.nextSibling) {
      if (child.nodeType === 1) children.push(child as Element);
      else if (![3, 4, 8].includes(child.nodeType)) this.unsupported(child.nodeName);
    }
    return children;
  }
  private directText(node: XmlNode): string {
    let text = '';
    for (let child = node.firstChild; child; child = child.nextSibling) if ([3, 4].includes(child.nodeType)) text += child.nodeValue ?? '';
    return text;
  }
  private unsupported(feature: string): never { throw new EditorError('UNSUPPORTED_SVG_FEATURE', `unsupported svg feature: ${feature}`); }

  encode(document: SvgDocument): string { return `<?xml version="1.0" encoding="UTF-8"?>\n${this.serialize(document.toSvg(), 0)}\n`; }
  private escape(value: string, attribute = false): string {
    let escaped = value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r/g, '&#13;');
    if (attribute) escaped = escaped.replace(/"/g, '&quot;').replace(/\n/g, '&#10;').replace(/\t/g, '&#9;');
    return escaped;
  }
  private serialize(node: SvgNode, depth: number): string {
    const indent = '  '.repeat(depth);
    const attributes = Object.entries(node.attributes).map(([key, value]) => ` ${key}="${this.escape(String(value), true)}"`).join('');
    const start = `${indent}<${node.name}${attributes}`;
    if (node.text !== undefined) return `${start}>${this.escape(node.text)}</${node.name}>`;
    if (!node.children.length) return `${start}/>`;
    return `${start}>\n${node.children.map(child => this.serialize(child, depth + 1)).join('\n')}\n${indent}</${node.name}>`;
  }
}
