import { fileURLToPath } from 'node:url';
import type { PluginLoader } from './loader/PluginLoader.js';

export async function installOptional(loader: PluginLoader) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  await loader.load(root, { module: './plugins/stats' }, () => import('../../plugins/stats/index.js'));
  await loader.load(root, { module: './plugins/dir' }, () => import('../../plugins/dir/index.js'));
  await loader.load(root, { module: './plugins/shape-box' }, () => import('../../plugins/shape-box/index.js'));
  await loader.load(root, { module: './plugins/tree-star' }, () => import('../../plugins/tree-star/index.js'));
}
