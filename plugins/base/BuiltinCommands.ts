import type { PluginContext, Token } from '../../src/extensions/index.js';
import { Arguments, CreateArguments, TerminalPresenter, type EditorFacade } from '../../src/extensions/builtin.js';
import { BuiltinCommand } from './BuiltinCommand.js';
import { CommandCatalog } from './CommandCatalog.js';

export class BuiltinCommands {
  readonly #presenter = new TerminalPresenter();
  readonly #handlers: Map<string, (args: Token[]) => Promise<string[]>>;

  constructor(api: EditorFacade) {
    const present = this.#presenter;
    this.#handlers = new Map([
      ['init', async args => {
        Arguments.count(args, 0, 2);
        return present.present(await api.init({ width: args[0] ? Arguments.number(args[0].value) : undefined, height: args[1] ? Arguments.number(args[1].value) : undefined }));
      }],
      ['read', async args => { Arguments.count(args, 1); return present.present(await api.read({ path: args[0]!.value })); }],
      ['save', async args => { Arguments.count(args, 0, 1); return present.present(await api.save({ path: args[0]?.value })); }],
      ['canvas', async args => {
        if (!args.length) return present.present(await api.getCanvas());
        Arguments.count(args, 2);
        return present.present(await api.resizeCanvas({ width: Arguments.number(args[0]!.value), height: Arguments.number(args[1]!.value) }));
      }],
      ['create', async args => present.present(await api.createShape(new CreateArguments(api.creationSchemas).parse(args)))],
      ['delete', async args => { Arguments.count(args, 1); return present.present(await api.deleteShape({ id: args[0]!.value })); }],
      ['move', async args => { Arguments.count(args, 3); return present.present(await api.moveShape({ id: args[0]!.value, dx: Arguments.number(args[1]!.value), dy: Arguments.number(args[2]!.value) })); }],
      ['scale', async args => { Arguments.count(args, 2); return present.present(await api.scaleShape({ id: args[0]!.value, factor: Arguments.number(args[1]!.value) })); }],
      ['set', async args => {
        Arguments.count(args, 3);
        const input = { id: args[0]!.value, attribute: args[1]!.value, value: args[2]!.value };
        return present.present(await api.setAttribute(input, 'text'));
      }],
      ['group', async args => { Arguments.count(args, 2, Infinity); return present.present(await api.groupShapes({ newGroupId: args[0]!.value, ids: args.slice(1).map(token => token.value) })); }],
      ['ungroup', async args => { Arguments.count(args, 1); return present.present(await api.ungroupShape({ id: args[0]!.value })); }],
      ['addto', async args => { Arguments.count(args, 2); return present.present(await api.addToGroup({ groupId: args[0]!.value, id: args[1]!.value })); }],
      ['front', async args => { Arguments.count(args, 1); return present.present(await api.bringToFront({ id: args[0]!.value })); }],
      ['back', async args => { Arguments.count(args, 1); return present.present(await api.sendToBack({ id: args[0]!.value })); }],
      ['tree', async args => { Arguments.count(args, 0, 1); return present.present(await api.getTree({ id: args[0]?.value }), data => present.tree(data, api.extensions.all('decorators'))); }],
      ['show', async args => { Arguments.count(args, 1); return present.present(await api.getShape({ id: args[0]!.value }), data => present.shape(data)); }],
      ['help', async args => { Arguments.count(args, 0); return present.present(await api.help(), data => present.help(data, api.creationSchemas)); }],
      ['undo', async args => { Arguments.count(args, 0); return present.present(await api.undo()); }],
      ['redo', async args => { Arguments.count(args, 0); return present.present(await api.redo()); }],
    ]);
  }
  register(ctx: PluginContext) {
    for (const {name, syntax, description} of CommandCatalog.list())
      ctx.register('commands', new BuiltinCommand(name, syntax, description, this.#handlers.get(name)!));
  }
}
