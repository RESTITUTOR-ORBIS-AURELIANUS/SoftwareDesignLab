import { SvgDocument } from '../domain/SvgDocument.js';
import { EditorError } from '../domain/EditorError.js';

export class EditorSession {
  #document: SvgDocument | null = null;
  #sourcePath: string | null = null;
  get sourcePath(): string | null { return this.#sourcePath; }
  get document(): SvgDocument {
    if (!this.#document) throw new EditorError('NO_DOCUMENT', "no document. use 'init' or 'read' first");
    return this.#document;
  }
  replace(document: SvgDocument, path: string | null): void { this.#document = document; this.#sourcePath = path; }
  // A read establishes the default path. Saving a copy must not redirect it.
  // For a new document, the first successful save establishes its default.
  savedTo(path: string): void { this.#sourcePath ??= path; }
}
