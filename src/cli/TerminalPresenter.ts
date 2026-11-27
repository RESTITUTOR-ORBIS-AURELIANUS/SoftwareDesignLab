import type { ApiResult, CommandHelp, CreationSchema, DocumentView, ShapeView, Attributes } from '../application/types.js';

import type { TreeDecorator, TreeRow } from '../extensions/contracts.js';
export class TerminalPresenter {
  singleLine(value: string): string { return value.replace(/\r/g, '\\r').replace(/\n/g, '\\n'); }
  present<T>(result: ApiResult<T>, format?: (data: T) => string[]): string[] {
    if (!result.ok) return [this.singleLine(`error: ${result.error.message}`)];
    const warnings = result.warnings.map(warning => `warning: ${warning.message}`);
    return [...warnings, ...(format ? format(result.data) : result.message ? [result.message] : [])].map(line => this.singleLine(line));
  }
  tree(view: DocumentView | ShapeView, decorators: readonly TreeDecorator[] = []): string[] {
    const line = (row: TreeRow) => {
      const title = 'summary' in row ? row.summary : `svg (${row.width}x${row.height})`;
      return [title, ...decorators.map(d => d.suffix(row))].filter(Boolean).join(' ');
    };
    const lines = [line(view)];
    const visit = (children: readonly ShapeView[], prefix: string): void => {
      children.forEach((child, index) => {
        const last = index === children.length - 1;
        lines.push(`${prefix}${last ? '└── ' : '├── '}${line(child)}`);
        visit(child.children, `${prefix}${last ? '    ' : '│   '}`);
      });
    };
    visit(view.children, '');
    return lines;
  }
  shape(view: { id: string; type: string; parentId: string | null; attributes: Attributes; childIds: string[] }): string[] {
    const lines = [`${view.type}#${view.id}  parent=${view.parentId === null ? 'svg' : `g#${view.parentId}`}`];
    const styles = new Set(['fill', 'stroke', 'stroke-width', 'font-size', 'text-anchor']);
    const geometry = Object.entries(view.attributes).filter(([key]) => !styles.has(key));
    if (geometry.length) lines.push(`  ${geometry.map(([key, value]) => `${key}=${typeof value === 'string' ? JSON.stringify(value) : value}`).join(' ')}`);
    for (const [key, value] of Object.entries(view.attributes)) if (styles.has(key)) lines.push(`  ${key}=${value}`);
    if (view.childIds.length) lines.push(`  children=${view.childIds.join(', ')}`);
    return lines;
  }
  help(commands: readonly CommandHelp[], schemas: readonly CreationSchema[]): string[] {
    return [...commands.map(command => `${command.syntax} — ${command.description}`), '', 'create 参数：',
      ...schemas.map(schema => `  create ${schema.type} <id>${schema.fields.map(field => ` <${field}>`).join('')}${schema.optionalStyle ? ` [${schema.optionalStyle}]` : ''} [in <containerId>]`),
      '含空格参数使用双引号；# 开头的整行是注释；Ctrl-D 退出。'];
  }
}
