import type { Command, Plugin, QueryEditor, Token } from '../../src/extensions/index.js';

export class StatsCommand implements Command {
  readonly name = 'stats';
  readonly syntax = 'stats';
  readonly description = '按首次出现顺序统计叶子图形和容器';

  async execute(args: Token[], editor: QueryEditor): Promise<string[]> {
    if (args.length) throw new Error('invalid argument: stats takes no arguments');
    const result = await editor.getTree();
    if (!result.ok) return ['error: ' + result.error.message];

    const pending = [...result.data.children].reverse();
    const counts = new Map<string, number>();
    let containers = 0;
    let total = 0;
    while (pending.length) {
      const node = pending.pop()!;
      if (node.container) {
        containers++;
        for (let i = node.children.length - 1; i >= 0; i--) pending.push(node.children[i]!);
      } else {
        total++;
        counts.set(node.type, (counts.get(node.type) ?? 0) + 1);
      }
    }
    const fields = [...counts].map(([type, count]) => type + ': ' + count);
    fields.push(`(total ${total}, containers ${containers})`);
    return [fields.join('  ')];
  }
}

export default { activate(ctx) { ctx.register('commands', new StatsCommand()); } } satisfies Plugin;
