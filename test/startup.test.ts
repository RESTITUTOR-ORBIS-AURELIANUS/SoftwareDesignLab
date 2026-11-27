import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { access, cp, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

test('CLI isolates optional module evaluation in base, code and configuration modes', async () => {
  const project = fileURLToPath(new URL('../', import.meta.url));
  const fixture = await mkdtemp(join(tmpdir(), 'svg-cli-startup-'));
  try {
    for (const item of ['package.json', 'tsconfig.json', 'src', 'plugins'])
      await cp(join(project, item), join(fixture, item), { recursive: true });
    await symlink(join(project, 'node_modules'), join(fixture, 'node_modules'), 'junction');
    const stats = join(fixture, 'plugins/stats/index.ts');
    await writeFile(stats, `
      import { writeFileSync } from 'node:fs';
      writeFileSync('evaluated', 'yes');
      throw Error('fixture evaluation failed');
      export default {};
    `);
    const config = join(fixture, 'config.json');
    const launch = (...args: string[]) => {
      const run = spawnSync(process.execPath,
        ['--import', import.meta.resolve('tsx'), join(fixture, 'src/bootstrap/main.ts'), ...args],
        { cwd: fixture, input: 'init\nstats\ncreate box b 1 2 3 4 title\n', encoding: 'utf8' });
      assert.equal(run.status, 0, run.stderr);
      assert.match(run.stdout, /canvas 800x600 created/);
      return run.stdout;
    };
    const base = launch('--base');
    assert.match(base, /unknown command: stats/);
    await writeFile(config, JSON.stringify({ plugins: [{ module: './plugins/stats', enabled: false }] }));
    assert.equal(launch('--config', config), base);
    await writeFile(config, '{');
    assert.equal(launch('--config', config), 'error: invalid plugin config\n' + base);
    await assert.rejects(access(join(fixture, 'evaluated')), { code: 'ENOENT' });

    await writeFile(config, JSON.stringify({ plugins: [{ module: './plugins/stats' }, { module: './plugins/shape-box' }] }));
    for (const output of [launch(), launch('--config', config)]) {
      assert.match(output, /error: plugin failed to activate: @svgframe\/plugin-stats \(fixture evaluation failed\)/);
      assert.match(output, /unknown command: stats/);
      assert.match(output, /box#b created/);
    }
    await access(join(fixture, 'evaluated'));
    await writeFile(stats, 'export const named = 1;');
    for (const output of [launch(), launch('--config', config)]) {
      assert.match(output, /error: plugin has no default export: \.\/plugins\/stats/);
      assert.match(output, /box#b created/);
    }
  } finally { await rm(fixture, { recursive: true, force: true }); }
});
