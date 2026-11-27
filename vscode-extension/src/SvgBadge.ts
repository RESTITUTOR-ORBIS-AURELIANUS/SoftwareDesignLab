import * as vscode from 'vscode';

export class SvgBadge implements vscode.FileDecorationProvider {
  async provideFileDecoration(uri: vscode.Uri) {
    if (!/\.svg$/i.test(uri.path)) return;
    try {
      if ((await vscode.workspace.fs.stat(uri)).type & vscode.FileType.File)
        return new vscode.FileDecoration('[]', 'SVG');
    } catch { /* The Explorer entry may have just been removed. */ }
    return undefined;
  }
}
