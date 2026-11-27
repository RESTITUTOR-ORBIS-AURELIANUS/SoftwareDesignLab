import type { Category, Contributions } from './contracts.js';

export const categories: readonly Category[] = ['shapes','commands','decorators','attributes'];

export class Registry {
  private readonly tables: { [K in Category]: Map<string, Contributions[K]> } = {
    shapes: new Map(), commands: new Map(), decorators: new Map(), attributes: new Map()
  };

  all<K extends Category>(category: K): Contributions[K][] { return [...this.tables[category].values()]; }
  get<K extends Category>(category: K, name: string): Contributions[K] | undefined { return this.tables[category].get(name); }

  register<K extends Category>(category: K, extension: Contributions[K]): void {
    const name = 'type' in extension ? extension.type : extension.name;
    if (typeof name !== 'string' || !name.trim()) throw new Error('invalid extension name');
    if (this.get(category, name)) throw new Error('duplicate registration: ' + category + '/' + name);
    this.tables[category].set(name, extension);
  }
}
