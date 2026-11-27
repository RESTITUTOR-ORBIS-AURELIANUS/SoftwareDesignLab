import { EditorApi } from '../application/EditorApi.js';
import { Tokenizer } from './Tokenizer.js';
import { TerminalPresenter } from './TerminalPresenter.js';
import { CliError } from './CliError.js';

/** The only command-name dispatch point. No Shape or filesystem dependency. */
export class CommandDispatcher {
  readonly #tokenizer = new Tokenizer();
  readonly #presenter = new TerminalPresenter();
  constructor(private readonly api: EditorApi) {}
  async execute(line: string): Promise<string[]> {
    try {
      const tokens = this.#tokenizer.parse(line);
      if (!tokens.length) return [];
      const name = tokens[0]!.value;
      const handler = this.api.extensions.get('commands', name);
      if (!handler) throw new CliError(`unknown command: ${name}`);
      const output = await handler.execute(tokens.slice(1), { getTree: () => this.api.getTree() });
      if (!Array.isArray(output) || !output.every(line => typeof line === 'string'))
        throw new CliError('invalid command output: ' + name);
      return output;
    } catch (error) {
      return [this.#presenter.singleLine(`error: ${error instanceof Error ? error.message : 'internal cli error'}`)];
    }
  }
}
