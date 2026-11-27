import { createEditor } from './base.js';
import { LocalDocumentStore } from '../infrastructure/LocalDocumentStore.js';
import { CommandDispatcher } from '../cli/CommandDispatcher.js';
import { Repl } from '../cli/Repl.js';
import { PluginLoader } from './loader/PluginLoader.js';
import { installOptional } from './assembly.js';

const api = createEditor(new LocalDocumentStore());
const loader = new PluginLoader(api.extensions, message => console.log(message));
const args = process.argv.slice(2);
if (args.length === 0) await installOptional(loader);
else if (args.length === 2 && args[0] === '--config') await loader.config(args[1]!);
else if (args.length !== 1 || args[0] !== '--base') console.log('error: invalid plugin config');
await new Repl(new CommandDispatcher(api)).run(process.stdin, process.stdout, Boolean(process.stdin.isTTY && process.stdout.isTTY));
