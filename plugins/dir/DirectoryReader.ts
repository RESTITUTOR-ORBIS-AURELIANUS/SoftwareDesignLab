import { readdir } from 'node:fs/promises';

export interface DirectoryEntry { name: string; directory: boolean }
export interface DirectoryReader {
  readonly path: string;
  entries(): Promise<DirectoryEntry[]>;
}

export class NodeDirectoryReader implements DirectoryReader {
  constructor(readonly path = process.cwd()) {}
  async entries(): Promise<DirectoryEntry[]> {
    const entries = await readdir(this.path, { withFileTypes: true });
    return entries.map(entry => ({ name: entry.name, directory: entry.isDirectory() }));
  }
}
