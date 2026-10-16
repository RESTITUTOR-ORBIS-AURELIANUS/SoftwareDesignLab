import type { DocumentStore } from '../src/application/ports/DocumentStore.js';
import { EditorError } from '../src/domain/EditorError.js';

export class MemoryStore implements DocumentStore {
  readonly files = new Map<string, string>();
  failWrite = false;
  async read(path: string) {
    const contents = this.files.get(path);
    if (contents === undefined) throw new EditorError('FILE_READ_FAILED', `cannot read file: ${path}`);
    return { contents, path };
  }
  async write(path: string, contents: string) {
    if (this.failWrite) throw new EditorError('FILE_WRITE_FAILED', `cannot write file: ${path}`);
    this.files.set(path, contents); return path;
  }
}
