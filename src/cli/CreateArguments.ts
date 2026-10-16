import type { CreateShapeInput, CreationSchema } from '../application/types.js';
import type { Token } from './Tokenizer.js';
import { Arguments } from './Arguments.js';
import { CliError } from './CliError.js';

export class CreateArguments {
  constructor(private readonly schemas: readonly CreationSchema[]) {}
  parse(tokens: readonly Token[]): CreateShapeInput {
    Arguments.count(tokens, 2, Infinity);
    const type = tokens[0]!.value, id = tokens[1]!.value;
    const schema = this.schemas.find(candidate => candidate.type === type);
    // Unknown types reach the application's factory, which owns the error contract.
    if (!schema) return { type, id, geometry: {} };
    Arguments.count(tokens, 2 + schema.fields.length, 2 + schema.fields.length + (schema.optionalStyle ? 1 : 0) + 2);
    const geometry = Object.fromEntries(schema.fields.map((field, index) => [field,
      schema.textFields.includes(field) ? tokens[index + 2]!.value : Arguments.number(tokens[index + 2]!.value)]));
    let remaining = tokens.slice(2 + schema.fields.length);
    let parentId: string | undefined;
    const inToken = remaining.at(-2);
    if (inToken?.value === 'in' && !inToken.quoted) {
      parentId = remaining.at(-1)!.value;
      remaining = remaining.slice(0, -2);
    }
    if (remaining.some(token => token.value === 'in' && !token.quoted)) throw new CliError('invalid argument: in requires a container id');
    Arguments.count(remaining, 0, schema.optionalStyle ? 1 : 0);
    const style = remaining.length ? { [schema.optionalStyle!]: remaining[0]!.value } : undefined;
    return { type, id, geometry, style, parentId };
  }
}
