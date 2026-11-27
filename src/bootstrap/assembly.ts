import type { PluginLoader } from './loader/PluginLoader.js';
import stats from '../../plugins/stats/index.js';
import statsManifest from '../../plugins/stats/package.json' with { type: 'json' };
import dir from '../../plugins/dir/index.js';
import dirManifest from '../../plugins/dir/package.json' with { type: 'json' };

export async function installOptional(loader: PluginLoader) {
  await loader.install(statsManifest, stats);
  await loader.install(dirManifest, dir);
}
