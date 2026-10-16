import { CliError } from './CliError.js';
import type { Token } from './Tokenizer.js';

export class Arguments {
  static count(tokens: readonly Token[], minimum: number, maximum = minimum): void {
    if (tokens.length < minimum || tokens.length > maximum) throw new CliError(`invalid argument: expected ${minimum === maximum ? minimum : `${minimum}..${maximum}`} arguments, got ${tokens.length}`);
  }
  static number(value: string): number {
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value) || !Number.isFinite(Number(value))) {
      throw new CliError(`invalid argument: expected finite number, got ${JSON.stringify(value)}`);
    }
    return Number(value);
  }
}
