import { EditorError } from './EditorError.js';

/** Validation shared by constructors and public operations, independent of IO. */
export class Guard {
  static invalid(detail: string): never {
    throw new EditorError('INVALID_ARGUMENT', `invalid argument: ${detail}`);
  }

  static number(value: unknown, name: string, minimum = -Infinity): number {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum) {
      this.invalid(`${name} must be a finite number${minimum === 0 ? ' >= 0' : ''}`);
    }
    return Object.is(value, -0) ? 0 : value;
  }

  static positive(value: unknown, name: string): number {
    const number = this.number(value, name);
    if (number <= 0) this.invalid(`${name} must be positive`);
    return number;
  }

  static factor(value: unknown): number {
    const number = this.number(value, 'factor');
    if (number <= 0) throw new EditorError('INVALID_SCALE_FACTOR', 'scale factor must be positive');
    return number;
  }

  static string(value: unknown, name: string, empty = false): string {
    if (typeof value !== 'string' || (!empty && !value.trim())) this.invalid(`${name} must be a string${empty ? '' : ' that is not empty'}`);
    // XML 1.0 cannot represent these control characters, even when escaped.
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ud800-\udfff\ufffe\uffff]/u.test(value)) this.invalid(`${name} contains invalid XML characters`);
    return value;
  }

  static id(value: unknown): string {
    const id = this.string(value, 'id');
    if (/\s/u.test(id)) this.invalid('id cannot contain whitespace');
    return id;
  }

  static record(value: unknown, name = 'input'): Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) this.invalid(`${name} must be an object`);
    return value as Record<string, unknown>;
  }

  static keys(value: unknown, allowed: readonly string[], required: readonly string[] = []): void {
    const record = this.record(value);
    for (const key of Object.keys(record)) if (!allowed.includes(key)) this.invalid(`unexpected field: ${key}`);
    for (const key of required) if (!Object.hasOwn(record, key) || record[key] === undefined) this.invalid(`missing field: ${key}`);
  }

  static decimal(value: string): number | undefined {
    return /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value) ? Number(value) : undefined;
  }

  static parseNumber(value: string, name: string): number {
    const number = this.decimal(value);
    if (number === undefined) this.invalid(`${name} must be a number`);
    return this.number(number, name);
  }
}
