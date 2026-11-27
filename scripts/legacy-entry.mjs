// Keep the documented Phase 1 binary entry point after adding sibling plugin packages.
import { mkdir, writeFile } from 'node:fs/promises';
const folder = new URL('../dist/bootstrap/', import.meta.url);
await mkdir(folder, { recursive: true });
await writeFile(new URL('main.js', folder), "import '../src/bootstrap/main.js';\n");
