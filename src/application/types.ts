export type { CreationSchema, CreateShapeInput, ShapeView, Attributes } from '../domain/types.js';
export type { DocumentInfo, DocumentView } from '../domain/SvgDocument.js';
export interface HistoryView { blockedByIo: boolean; undoDepth: number; redoDepth: number; canUndo: boolean; canRedo: boolean }
export interface Warning { code: string; message: string }
export interface ApiError { code: string; message: string; details?: Record<string, unknown> }
export type ApiResult<T> =
  | { ok: true; data: T; message?: string; warnings: Warning[]; history: HistoryView }
  | { ok: false; error: ApiError; warnings: []; history: HistoryView };
export interface OperationResult<T> { data: T; message?: string; warnings?: Warning[] }
export interface ChangeReceipt { command: string; affectedIds: string[] }
export interface HistoryReceipt extends ChangeReceipt { action: 'undo' | 'redo' }
export interface CommandHelp { name: string; syntax: string; description: string }
