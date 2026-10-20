import { Guard } from './Guard.js';
import { EditorError } from './EditorError.js';
import type { Attributes } from './types.js';

/** Import-only presentation support is deliberately separate from the CLI set whitelist. */
export class SvgPresentation {
  static readonly properties = ['fill', 'stroke', 'stroke-width', 'font-size', 'text-anchor'] as const;
  static readonly attributeNames: readonly string[] = [...SvgPresentation.properties, 'style'];
  readonly #values: Attributes = {};

  constructor(attributes: Record<string, string> = {}, root = false) {
    const declarations = new Map<string, { value: string; important: boolean }>();
    for (const name of SvgPresentation.properties) {
      if (Object.hasOwn(attributes, name)) declarations.set(name, { value: attributes[name]!, important: false });
    }
    for (const declaration of (attributes.style ?? '').split(';')) {
      if (!declaration.trim()) continue;
      const colon = declaration.indexOf(':');
      if (colon < 1) Guard.invalid('invalid style declaration');
      const name = declaration.slice(0, colon).trim().toLowerCase();
      const raw = declaration.slice(colon + 1).trim();
      const important = /!important\s*$/i.test(raw);
      const value = raw.replace(/!important\s*$/i, '').trim();
      if (!SvgPresentation.properties.some(property => property === name) && !(root && ['border', 'border-radius', 'background'].includes(name))) {
        throw new EditorError('UNSUPPORTED_SVG_FEATURE', `unsupported svg feature: style.${name}`);
      }
      Guard.string(value, name);
      if (!declarations.get(name)?.important || important) declarations.set(name, { value, important });
    }
    const decoration: string[] = [];
    for (const [name, { value }] of declarations) {
      if (name === 'stroke-width' || name === 'font-size') this.#values[name] = SvgPresentation.length(value, name);
      else if (name === 'text-anchor') {
        if (!['start', 'middle', 'end'].includes(value.trim())) Guard.invalid('text-anchor must be start, middle or end');
        this.#values[name] = value.trim();
      } else if (name === 'fill' || name === 'stroke') this.#values[name] = Guard.string(value, name);
      else decoration.push(`${name}:${value}`);
    }
    if (decoration.length) this.#values.style = decoration.join(';');
  }
  static length(value: string, name: string): number {
    return Guard.number(Guard.parseNumber(value.trim().replace(/px$/, ''), name), name, 0);
  }
  get attributes(): Attributes { return { ...this.#values }; }
}
