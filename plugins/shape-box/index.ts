import type { Plugin } from '../../src/extensions/index.js';
import { BoxProvider } from './BoxProvider.js';
import { BoxAttributes } from './BoxAttributes.js';
import { BoxTypeLabel } from './BoxTypeLabel.js';

export default { activate(ctx) {
  ctx.register('shapes', new BoxProvider());
  ctx.register('attributes', new BoxAttributes());
  ctx.register('decorators', new BoxTypeLabel());
} } satisfies Plugin;
