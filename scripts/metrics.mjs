// Usage: node scripts/metrics.mjs final p2 > docs/metrics/phase2.md
import ts from 'typescript-metrics';
import {execFileSync} from 'node:child_process';
const git = (...args) => execFileSync('git', args, {encoding:'utf8'});
const [base = 'final', target = 'HEAD'] = process.argv.slice(2);
const roles = ['内核','装配处','插件','VS Code'];
function inspect(ref) {
  const paths = git('ls-tree','-r','--name-only',ref).trim().split('\n')
    .filter(p => /^(src|plugins|vscode-extension\/src)\/.*\.ts$/.test(p));
  return paths.map(path => {
    const source = git('show',ref+':'+path);
    const file = ts.createSourceFile(path,source,ts.ScriptTarget.Latest,true);
    let complexity = 0;
    const symbols = [];
    function visit(n) {
      if (ts.isFunctionLike(n) && n.body) complexity++;
      if ([ts.SyntaxKind.IfStatement,ts.SyntaxKind.ConditionalExpression,ts.SyntaxKind.ForStatement,
        ts.SyntaxKind.ForInStatement,ts.SyntaxKind.ForOfStatement,ts.SyntaxKind.WhileStatement,ts.SyntaxKind.DoStatement,
        ts.SyntaxKind.CaseClause,ts.SyntaxKind.CatchClause].includes(n.kind)) complexity++;
      if (ts.isBinaryExpression(n) && [ts.SyntaxKind.AmpersandAmpersandToken,ts.SyntaxKind.BarBarToken,ts.SyntaxKind.QuestionQuestionToken].includes(n.operatorToken.kind)) complexity++;
      if (n.parent === file && n.name?.getText) symbols.push(n.name.getText(file));
      ts.forEachChild(n,visit);
    }
    visit(file);
    const role = path.startsWith('vscode-extension/') ? 3 : path.startsWith('plugins/') ? 2 : path.startsWith('src/bootstrap/') ? 1 : 0;
    return {path,role,loc:source.trimEnd().split('\n').length,complexity,symbols:symbols.join('、') || (path.endsWith('main.ts')?'组装并启动 CLI':'公开接口导出')};
  });
}
const before=inspect(base), after=inspect(target);
console.log('# 源码指标\n\n按 Git 树统计生产 TypeScript 文件的物理行（含空行和注释）。复杂度为有函数体的函数数，加 if、三元、循环、case、catch、短路运算符的 AST 节点数。排除测试、依赖、生成文件。VS Code 单列。\n');
console.log('|范围|基线行|目标行|基线复杂度|目标复杂度|复杂度增量|\n|---|---:|---:|---:|---:|---:|');
for (const role of [0,1,2,-1,3]) {
  const sum=(rows,k)=>rows.filter(r=>role===-1?r.role<3:r.role===role).reduce((a,r)=>a+r[k],0);
  const old=sum(before,'complexity'),now=sum(after,'complexity');
  console.log('|'+[roles[role]??'CLI 合计',sum(before,'loc'),sum(after,'loc'),old,now,now-old].join('|')+'|');
}
console.log('\n|目标文件|职责（实现的对象或操作）|范围|行数|复杂度|\n|---|---|---|---:|---:|');
for(const r of after) console.log('|'+[r.path,r.symbols,roles[r.role],r.loc,r.complexity].join('|')+'|');
