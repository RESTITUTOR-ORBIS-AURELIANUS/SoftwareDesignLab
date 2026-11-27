export type Attributes = Record<string, string | number>;
export interface SvgNode {
  readonly name: string;
  readonly attributes: Attributes;
  readonly children: readonly SvgNode[];
  readonly text?: string;
}
export interface ShapeView {
  readonly container: boolean;
  readonly id: string;
  readonly type: string;
  readonly parentId: string | null;
  readonly attributes: Attributes;
  readonly children: readonly ShapeView[];
  readonly summary: string;
}
export interface CreationSchema {
  readonly type: string;
  readonly fields: readonly string[];
  readonly textFields: readonly string[];
  readonly optionalStyle?: string;
}
export interface CreateShapeInput {
  type: string;
  id: string;
  parentId?: string | null;
  geometry: Record<string, unknown>;
  style?: Record<string, unknown>;
}
