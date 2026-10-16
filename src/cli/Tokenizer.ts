import { CliError } from './CliError.js';

export interface Token { value: string; quoted: boolean }

export class Tokenizer {
  parse(line: string): Token[] {
    if (!line.trim() || line.trimStart().startsWith('#')) return [];
    const tokens: Token[] = [];
    let value = '', quoted = false, inQuotes = false, active = false;
    for (let index = 0; index < line.length; index++) {
      const character = line[index]!;
      if (inQuotes && character === '\\' && ['"', '\\'].includes(line[index + 1] ?? '')) {
        value += line[++index];
      } else if (character === '"') {
        inQuotes = !inQuotes; quoted = true; active = true;
      } else if (!inQuotes && /\s/u.test(character)) {
        if (active) tokens.push({ value, quoted });
        value = ''; quoted = false; active = false;
      } else {
        value += character; active = true;
      }
    }
    if (inQuotes) throw new CliError('invalid argument: unclosed double quote');
    if (active) tokens.push({ value, quoted });
    return tokens;
  }
}
