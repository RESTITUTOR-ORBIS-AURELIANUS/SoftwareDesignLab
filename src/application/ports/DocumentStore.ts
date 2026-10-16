export interface DocumentStore {
  read(path: string): Promise<{ contents: string; path: string }>;
  write(path: string, contents: string): Promise<string>;
}
