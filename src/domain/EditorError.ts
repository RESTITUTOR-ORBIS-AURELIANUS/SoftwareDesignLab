export class EditorError extends Error {
  constructor(public readonly code: string, message: string, public readonly details?: Record<string, unknown>) {
    super(message.replace(/[\r\n]+/g, ' '));
    this.name = 'EditorError';
  }
}
