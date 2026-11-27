import type { Command, Token } from '../../src/extensions/index.js';

export class BuiltinCommand implements Command {
  constructor(readonly name: string, readonly syntax: string, readonly description: string,
    readonly execute: (args: Token[]) => Promise<string[]>) {}
}
