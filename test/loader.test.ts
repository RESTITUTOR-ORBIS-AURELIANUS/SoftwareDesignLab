import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {PluginLoader} from '../src/bootstrap/loader/PluginLoader.js';
import {Registry} from '../src/extensions/Registry.js';

test('configuration discovery, options, category validation and atomic activation', async () => {
  const dir = await mkdtemp(join(tmpdir(),'svg-plugins-'));
  try {
    const fixture = async (name: string, source: string, contributes = {decorators:[name]}) => {
      const folder = join(dir,name); await mkdir(folder,{recursive:true});
      await writeFile(join(folder,'package.json'),JSON.stringify({name,main:'index.mjs',contributes}));
      await writeFile(join(folder,'index.mjs'), source);
    };
    const register = (name: string) => `ctx.register('decorators',{name:'${name}',suffix:()=>String(options)})`;
    const activate = (body: string) => `export default {activate(ctx,options){${body}}}`;
    await fixture('first',activate(register('first')));
    await fixture('absent','export const value=1;');
    await fixture('broken',"import './missing-dependency.js';");
    await fixture('mismatch',activate(register('extra')));
    await fixture('throws',activate(register('partial')+"; throw Error('bad')"));
    await fixture('duplicate',activate(register('unused')+';'+register('first')));
    await fixture('node_modules/last',activate(register('last')),{decorators:['last']});
    await writeFile(join(dir,'node_modules/last/package.json'), JSON.stringify({
      name:'last',exports:{import:'./index.mjs'},contributes:{decorators:['last']}
    }));
    const config = join(dir,'plugins.json');
    await writeFile(config,JSON.stringify({plugins:[{module:'./disabled',enabled:false},
      ...['first','absent','broken','missing','mismatch','throws','duplicate'].map(name=>({module:'./'+name})),{module:'last',options:7}]}));
    const messages:string[]=[], registry=new Registry(), loader=new PluginLoader(registry,m=>messages.push(m));
    await loader.config(config);
    assert.deepEqual(registry.all('decorators').map(d=>d.name),['first','last']);
    assert.equal(registry.get('decorators','last')!.suffix({} as never),'7');
    assert.match(messages[0]!,/^error: plugin has no default export: .\/absent$/);
    assert.match(messages[1]!,/^error: plugin failed to activate: broken /);
    assert.equal(messages[2],'error: plugin not found: ./missing');
    assert.match(messages[3]!,/^error: plugin manifest mismatch: mismatch /);
    assert.equal(messages[4],'error: plugin failed to activate: throws (bad)');
    assert.equal(messages[5],'error: duplicate registration: decorators/first');
    assert.equal(messages.length,6);
    for (const contents of ['{', '{"plugins":[{"module":"./first"},1]}']) {
      await writeFile(config,contents); const clean=new Registry();
      await new PluginLoader(clean,m=>messages.push(m)).config(config);
      assert.equal(messages.at(-1),'error: invalid plugin config');
      assert.deepEqual(clean.all('decorators'),[]);
    }
  } finally { await rm(dir,{recursive:true,force:true}); }
});

test('malformed JavaScript contributions are rejected for every extension point', async () => {
  const registry = new Registry();
  const messages: string[] = [];
  const loader = new PluginLoader(registry, message => messages.push(message));
  for (const [category, extension] of [
    ['shapes', {type:'bad', create:()=>null}],
    ['commands', {name:'bad', execute:()=>[]}],
    ['attributes', {name:'bad', handles:()=>true}],
    ['decorators', {name:'bad'}]
  ] as const) {
    await loader.install({name:'invalid',contributes:{[category]:['bad']}}, {
      activate(ctx) { ctx.register(category,extension as never); }
    });
    assert.deepEqual(registry.all(category),[]);
    assert.match(messages.at(-1)!, /^error: plugin failed to activate: invalid/);
  }
});

test('late duplicate rolls back the whole batch, preserves earlier plugins and admits the next one', async () => {
  const registry = new Registry(), messages: string[] = [];
  const loader = new PluginLoader(registry, message => messages.push(message));
  const original = { name:'existing', suffix:() => 'original' };
  registry.register('decorators', original);
  await loader.install({ name:'collision', contributes:{commands:['extra'], decorators:['existing']} }, {
    activate(ctx) {
      ctx.register('commands', { name:'extra', syntax:'extra', description:'test', async execute() { return []; } });
      const decorator = { name:'provisional', suffix:() => 'late' };
      ctx.register('decorators', decorator);
      decorator.name = 'existing';
    }
  });
  assert.deepEqual(messages, ['error: duplicate registration: decorators/existing']);
  assert.deepEqual(registry.all('commands'), []);
  assert.deepEqual(registry.all('decorators'), [original]);
  await loader.install({ name:'next', contributes:{decorators:['next']} }, {
    activate(ctx) { ctx.register('decorators', {name:'next', suffix:() => 'ok'}); }
  });
  assert.equal(registry.get('decorators','next')?.name, 'next');
});

test('only omitted manifest categories default to empty lists', async () => {
  for (const invalid of [null, false, {}, '']) {
    const registry = new Registry(), messages: string[] = [];
    const loader = new PluginLoader(registry, message => messages.push(message));
    await loader.install({name:'bad-list', contributes:{commands:invalid as never, decorators:['d']}}, {
      activate(ctx) { ctx.register('decorators', {name:'d', suffix:() => ''}); }
    });
    assert.match(messages[0]!, /^error: plugin manifest mismatch: bad-list /);
    assert.deepEqual(registry.all('decorators'), []);
  }
});
