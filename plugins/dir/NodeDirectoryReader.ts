import { readdir } from 'node:fs/promises';
import type { DirectoryEntry, DirectoryReader } from './DirectoryReader.js';

export class NodeDirectoryReader implements DirectoryReader {
  constructor(readonly path = process.cwd()) {}
  async entries(): Promise<DirectoryEntry[]> {
    const entries = await readdir(this.path, { withFileTypes: true });
    return entries.map(entry => ({ name: entry.name, directory: entry.isDirectory() }));
  }
}
