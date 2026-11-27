import type { Plugin } from '../../src/extensions/index.js';
import { StatsCommand } from './StatsCommand.js';

export { StatsCommand };
export default { activate(ctx) { ctx.register('commands', new StatsCommand()); } } satisfies Plugin;
