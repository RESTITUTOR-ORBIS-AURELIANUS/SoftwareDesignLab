import * as vscode from 'vscode';
import { Outline, type OutlineNode } from './Outline';

export class SvgSymbols implements vscode.DocumentSymbolProvider {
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
