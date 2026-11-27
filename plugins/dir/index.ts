import type { Plugin } from '../../src/extensions/index.js';
import { DirCommand } from './DirCommand.js';
import { NodeDirectoryReader } from './NodeDirectoryReader.js';

export { DirCommand };
export default { activate(ctx) {
  ctx.register('commands', new DirCommand(new NodeDirectoryReader()));
} } satisfies Plugin;
