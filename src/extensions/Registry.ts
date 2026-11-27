import type { Category, Contributions } from './contracts.js';

export const categories: readonly Category[] = ['shapes','commands','decorators','attributes'];

export function extensionName(category: Category, extension: Contributions[Category]): string {
  const name: unknown = Reflect.get(extension, category === 'shapes' ? 'type' : 'name');
  if (typeof name !== 'string' || !name.trim()) throw new Error('invalid extension name');
  return name;
}

// Configuration may load JavaScript modules which never passed TypeScript's checks.
function validate(category: Category, extension: Contributions[Category]) {
  const required = {
    shapes: ['create'], commands: ['execute'], attributes: ['handles','apply'], decorators: ['suffix']
  };
  for (const method of required[category]) {
    if (typeof Reflect.get(extension, method) !== 'function') throw new Error('missing method: ' + method);
  }
  if (category === 'shapes') {
    const {fields,textFields} = extension as Contributions['shapes'];
    if (!Array.isArray(fields) || !Array.isArray(textFields) || !fields.every(f => typeof f === 'string') ||
        !textFields.every(f => fields.includes(f))) throw new Error('invalid creation schema');
  }
  if (category === 'commands') {
    const {syntax,description} = extension as Contributions['commands'];
    if (typeof syntax !== 'string' || typeof description !== 'string') throw new Error('invalid command help');
  }
}

export class Registry {
  private readonly tables: { [K in Category]: Map<string, Contributions[K]> } = {
    shapes: new Map(), commands: new Map(), decorators: new Map(), attributes: new Map()
  };

  all<K extends Category>(category: K): Contributions[K][] { return [...this.tables[category].values()]; }
  get<K extends Category>(category: K, name: string): Contributions[K] | undefined { return this.tables[category].get(name); }

  register<K extends Category>(category: K, extension: Contributions[K]): void {
    const name = extensionName(category, extension);
    validate(category, extension);
    if (this.get(category, name)) throw new Error('duplicate registration: ' + category + '/' + name);
    this.tables[category].set(name, extension);
  }
}
