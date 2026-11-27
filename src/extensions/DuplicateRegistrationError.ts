import type { Category } from './contracts.js';

export class DuplicateRegistrationError extends Error {
  constructor(category: Category, name: string) {
    super(`duplicate registration: ${category}/${name}`);
  }
}
