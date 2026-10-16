import type { SvgDocument } from '../../domain/SvgDocument.js';
import type { Warning } from '../types.js';

export interface SvgCodec {
  decode(contents: string): { document: SvgDocument; warnings: Warning[] };
  encode(document: SvgDocument): string;
}
