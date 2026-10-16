import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';
import { CommandDispatcher } from './CommandDispatcher.js';

export class Repl {
  constructor(private readonly dispatcher: CommandDispatcher) {}
  async run(input: Readable, output: Writable, terminal = false): Promise<void> {
    const reader = createInterface({ input, output: terminal ? output : undefined, terminal, crlfDelay: Infinity });
    output.write("svg-editor 0.1 — type 'help' for commands\n");
    reader.setPrompt('svg> ');
    if (terminal) reader.prompt();
    for await (const line of reader) {
      const result = await this.dispatcher.execute(line);
      for (const text of result) output.write(`${text}\n`);
      if (terminal) reader.prompt();
    }
  }
}
