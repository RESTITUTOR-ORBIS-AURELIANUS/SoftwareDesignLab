import type { PluginLoader } from './loader/PluginLoader.js';
import stats from '../../plugins/stats/index.js';
import statsManifest from '../../plugins/stats/package.json' with { type: 'json' };
import dir from '../../plugins/dir/index.js';
import dirManifest from '../../plugins/dir/package.json' with { type: 'json' };

import box from '../../plugins/shape-box/index.js';
import boxManifest from '../../plugins/shape-box/package.json' with { type: 'json' };

import star from '../../plugins/tree-star/index.js';
import starManifest from '../../plugins/tree-star/package.json' with { type: 'json' };

export async function installOptional(loader: PluginLoader) {
  await loader.install(statsManifest, stats);
  await loader.install(dirManifest, dir);
  await loader.install(boxManifest, box);
  await loader.install(starManifest, star);
}
