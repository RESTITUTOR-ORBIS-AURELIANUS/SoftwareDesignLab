import type { Plugin } from '../../src/extensions/index.js';
import { ModifiedStar } from './ModifiedStar.js';

export { ModifiedStar };
export default { activate(ctx) { ctx.register('decorators', new ModifiedStar()); } } satisfies Plugin;
