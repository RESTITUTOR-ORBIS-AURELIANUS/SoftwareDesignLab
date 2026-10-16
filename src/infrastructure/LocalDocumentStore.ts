import { readFile, writeFile, rename, unlink } from 'node:fs/promises';
import { resolve, dirname, basename, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { EditorError } from '../domain/EditorError.js';
import type { DocumentStore } from '../application/ports/DocumentStore.js';

export class LocalDocumentStore implements DocumentStore {
  constructor(private readonly workingDirectory = process.cwd()) {}
  async read(path: string): Promise<{ contents: string; path: string }> {
    const absolute = resolve(this.workingDirectory, path);
    try { return { contents: await readFile(absolute, 'utf8'), path: absolute }; }
    catch { throw new EditorError('FILE_READ_FAILED', `cannot read file: ${path}`); }
  }
  async write(path: string, contents: string): Promise<string> {
    const absolute = resolve(this.workingDirectory, path);
    const temporary = join(dirname(absolute), `.${basename(absolute)}.${randomUUID()}.tmp`);
    try {
      await writeFile(temporary, contents, { encoding: 'utf8', flag: 'wx' });
      await rename(temporary, absolute);
      return absolute;
    } catch {
      throw new EditorError('FILE_WRITE_FAILED', `cannot write file: ${path}`);
    } finally {
      await unlink(temporary).catch(() => undefined);
    }
  }
}
