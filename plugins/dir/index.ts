import type { Command, Plugin, Token } from '../../src/extensions/index.js';
import { NodeDirectoryReader, type DirectoryReader } from './DirectoryReader.js';

export class DirCommand implements Command {
  readonly name = 'dir';
  readonly syntax = 'dir';
  readonly description = '列出当前工作目录中的直接子项';
  constructor(private readonly reader: DirectoryReader) {}

  async execute(args: Token[]): Promise<string[]> {
    if (args.length) throw new Error('invalid argument: dir takes no arguments');
    try {
      const entries = (await this.reader.entries()).filter(e => e.name !== '.' && e.name !== '..');
      entries.sort((a, b) => {
        if (a.directory !== b.directory) return a.directory ? -1 : 1;
        return a.name < b.name ? -1 : Number(a.name > b.name);
      });
      if (!entries.length) return ['(empty directory)'];
      return entries.map(entry => (entry.directory ? '[DIR]  ' : '[FILE]  ') + entry.name);
    } catch { return ['error: cannot read directory: ' + this.reader.path]; }
  }
}

export default { activate(ctx) {
  ctx.register('commands', new DirCommand(new NodeDirectoryReader()));
} } satisfies Plugin;
