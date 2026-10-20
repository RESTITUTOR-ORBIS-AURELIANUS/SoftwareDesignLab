import { Guard } from './Guard.js';
import { EditorError } from './EditorError.js';

/** Uniform scale and translation: x' = scale * x + dx, y' = scale * y + dy. */
export class SvgTransform {
  constructor(readonly factor = 1, readonly dx = 0, readonly dy = 0) {
    Guard.positive(factor, 'transform scale'); Guard.number(dx, 'transform x'); Guard.number(dy, 'transform y');
  }
  compose(local: SvgTransform): SvgTransform {
    return new SvgTransform(this.factor * local.factor, this.dx + this.factor * local.dx, this.dy + this.factor * local.dy);
  }
  static parse(source = ''): SvgTransform {
    let result = new SvgTransform(), remaining = source.trim();
    while (remaining) {
      const match = /^(translate|scale)\s*\(([^()]*)\)/.exec(remaining);
      if (!match) throw new EditorError('UNSUPPORTED_SVG_FEATURE', `unsupported svg feature: transform ${remaining}`);
      const argumentsText = match[2]!.trim();
      if (!argumentsText || /^,|,$|,\s*,/.test(argumentsText)) Guard.invalid('invalid transform arguments');
      const values = argumentsText.split(/[\s,]+/).map(value => Guard.parseNumber(value, 'transform'));
      if (values.length < 1 || values.length > 2) Guard.invalid('transform requires one or two numbers');
      if (match[1] === 'translate') result = result.compose(new SvgTransform(1, values[0]!, values[1] ?? 0));
      else {
        if (values[1] !== undefined && values[1] !== values[0]) {
          throw new EditorError('UNSUPPORTED_SVG_FEATURE', 'unsupported svg feature: non-uniform scale');
        }
        result = result.compose(new SvgTransform(values[0]!));
      }
      remaining = remaining.slice(match[0].length).trimStart();
      if (remaining.startsWith(',')) {
        remaining = remaining.slice(1).trimStart();
        if (!remaining) Guard.invalid('trailing comma in transform');
      }
    }
    return result;
  }
}
