import * as vscode from 'vscode';
import { Outline, OutlineNode } from './Outline';

class SvgBadge implements vscode.FileDecorationProvider {
  async provideFileDecoration(uri: vscode.Uri) {
    if (!/\.svg$/i.test(uri.path)) return;
    try {
      if ((await vscode.workspace.fs.stat(uri)).type & vscode.FileType.File)
        return new vscode.FileDecoration('[]', 'SVG');
    } catch { /* The Explorer entry may have just been removed. */ }
    return undefined;
  }
}

class SvgSymbols implements vscode.DocumentSymbolProvider {
  private readonly outline = new Outline();
  provideDocumentSymbols(document: vscode.TextDocument) {
    const symbol = (node: OutlineNode): vscode.DocumentSymbol => {
      const start = document.positionAt(node.start);
      const value = new vscode.DocumentSymbol(node.name, '', vscode.SymbolKind.Object,
        new vscode.Range(start, document.positionAt(node.end)),
        new vscode.Range(start, document.positionAt(node.nameEnd)));
      value.children = node.children.map(symbol);
      return value;
    };
    return this.outline.parse(document.getText()).map(symbol);
  }
}

export function activate(context: vscode.ExtensionContext) {
  context.subscriptions.push(vscode.window.registerFileDecorationProvider(new SvgBadge()),
    vscode.languages.registerDocumentSymbolProvider({pattern: '**/*.[sS][vV][gG]'}, new SvgSymbols()));
}
