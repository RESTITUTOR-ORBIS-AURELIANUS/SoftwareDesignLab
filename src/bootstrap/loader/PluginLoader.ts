import { readFile, stat } from 'node:fs/promises';
import { dirname, resolve, isAbsolute, join } from 'node:path';
import { createRequire } from 'node:module';
import { resolve as resolveModule } from 'import-meta-resolve';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DuplicateRegistrationError } from '../../extensions/DuplicateRegistrationError.js';
import { Registry, categories, extensionName } from '../../extensions/Registry.js';
import type { Manifest, Plugin, PluginContext, Category, Contributions } from '../../extensions/contracts.js';

interface Entry { module: string; options?: unknown; enabled?: boolean }
function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function validEntry(entry: unknown): entry is Entry {
  return object(entry) && typeof entry.module === 'string' && !!entry.module.trim() &&
    (entry.enabled === undefined || typeof entry.enabled === 'boolean');
}
function reason(error: unknown) { return error instanceof Error ? error.message : String(error); }

export class PluginLoader {
  constructor(private readonly registry: Registry, private readonly report: (message: string) => void) {}

  async install(manifest: Manifest, plugin: Plugin, options?: unknown) {
    const staged = new Registry();
    let duplicate: DuplicateRegistrationError | undefined;
    const ctx: PluginContext = {
      register: <K extends Category>(category: K, extension: Contributions[K]) => {
        const name = extensionName(category, extension);
        if (this.registry.get(category, name) || staged.get(category, name)) {
          duplicate = new DuplicateRegistrationError(category, name);
          throw duplicate;
        }
        staged.register(category, extension);
      }
    };
    try {
      await plugin.activate(ctx, options);
      if (duplicate) throw duplicate;
      const declared = manifest.contributes;
      const actual = Object.fromEntries(categories.map(c => [c, staged.all(c).map(e => extensionName(c, e)).sort()]));
      const valid = object(declared) && Object.keys(declared).every(c => categories.includes(c as Category)) &&
        categories.every(c => {
          const names = Object.hasOwn(declared, c) ? declared[c] : [];
          return Array.isArray(names) && names.every(name => typeof name === 'string') &&
            JSON.stringify([...names].sort()) === JSON.stringify(actual[c]);
        });
      if (!valid) {
        this.report(`error: plugin manifest mismatch: ${manifest.name} (declared: ${JSON.stringify(declared)}, registered: ${JSON.stringify(actual)})`);
        return;
      }
      this.registry.commit(staged);
    } catch (error) {
      const failure = duplicate ?? error;
      this.report(failure instanceof DuplicateRegistrationError ? 'error: ' + failure.message :
        `error: plugin failed to activate: ${manifest.name} (${reason(error)})`);
    }
  }

  async config(file: string) {
    let entries: Entry[];
    try {
      const config: unknown = JSON.parse(await readFile(file, 'utf8'));
      if (!object(config) || !Array.isArray(config.plugins) || !config.plugins.every(validEntry)) throw new Error();
      entries = config.plugins;
    } catch { this.report('error: invalid plugin config'); return; }
    const base = dirname(resolve(file));
    for (const entry of entries) await this.load(base, entry);
  }

  async load(base: string, entry: Entry, importEntry?: () => Promise<{ default: Plugin }>) {
    if (entry.enabled === false) return;
    const spec = entry.module;
    let name = spec;
    try {
      const require = createRequire(join(base, 'package.json'));
      let manifestPath: string | undefined;
      let resolvedEntry: string | undefined;
      if (spec.startsWith('.') || isAbsolute(spec)) {
        const target = resolve(base, spec);
        const info = await stat(target).catch(() => null);
        if (info) {
          manifestPath = join(info.isDirectory() ? target : dirname(target), 'package.json');
          if (!info.isDirectory()) resolvedEntry = target;
        }
      } else {
        // Find the package itself first. An installed package with a broken entry is a load failure.
        for (const modules of require.resolve.paths(spec) ?? []) {
          const candidate = join(modules, spec, 'package.json');
          if ((await stat(candidate).catch(() => null))?.isFile()) { manifestPath = candidate; break; }
        }
      }
      if (!manifestPath) { this.report('error: plugin not found: ' + spec); return; }
      const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
      name = manifest.name ?? spec;
      if (!importEntry && !resolvedEntry) {
        if (import.meta.url.endsWith('.ts') && manifest.source) resolvedEntry = resolve(dirname(manifestPath), manifest.source);
        else if (spec.startsWith('.') || isAbsolute(spec)) resolvedEntry = resolve(dirname(manifestPath), manifest.main ?? 'index.js');
        else resolvedEntry = fileURLToPath(resolveModule(spec, pathToFileURL(join(base, 'package.json')).href));
      }
      const module = importEntry ? await importEntry() : await import(pathToFileURL(resolvedEntry!).href);
      if (!Object.hasOwn(module, 'default')) { this.report('error: plugin has no default export: ' + spec); return; }
      await this.install(manifest, module.default, entry.options);
    } catch (error) { this.report(`error: plugin failed to activate: ${name} (${reason(error)})`); }
  }
}
