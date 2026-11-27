import type { Shape, ShapeProvider } from '../../src/extensions/index.js';

export class BasicShapeProvider implements ShapeProvider {
  constructor(readonly type: string, readonly fields: readonly string[], readonly textFields: readonly string[],
    readonly create: (id: string, fields: Record<string,unknown>) => Shape, readonly optionalStyle?: string) {}
}
