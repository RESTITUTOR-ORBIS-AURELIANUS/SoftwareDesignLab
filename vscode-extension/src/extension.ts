import * as vscode from 'vscode';
import { SvgBadge } from './SvgBadge';
import { SvgSymbols } from './SvgSymbols';

export function activate(context: vscode.ExtensionContext) {
  context.subscriptions.push(vscode.window.registerFileDecorationProvider(new SvgBadge()),
    vscode.languages.registerDocumentSymbolProvider({pattern: '**/*.[sS][vV][gG]'}, new SvgSymbols()));
}
