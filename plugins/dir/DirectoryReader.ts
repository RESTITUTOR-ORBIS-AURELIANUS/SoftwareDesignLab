export interface DirectoryEntry { name: string; directory: boolean }
export interface DirectoryReader {
  readonly path: string;
  entries(): Promise<DirectoryEntry[]>;
}

export { NodeDirectoryReader } from './NodeDirectoryReader.js';
