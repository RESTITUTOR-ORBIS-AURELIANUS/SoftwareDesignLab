// Usage: node scripts/metrics.mjs final p2 > docs/metrics/phase2.md
import ts from 'typescript-metrics';
import {execFileSync} from 'node:child_process';
const git = (...args) => execFileSync('git', args, {encoding:'utf8'});
const [base = 'final', target = 'HEAD'] = process.argv.slice(2);
const roles = ['内核','装配处','插件','VS Code'];
function responsibility(path, symbols) {
  const name = path.split('/').pop().replace(/\.ts$/, '');
  const descriptions = {
    CommandCatalog:'提供内置命令的语法与帮助', commands:'把内置 CLI 命令绑定到应用用例',
    shapes:'注册六种基础图形与创建参数', EditorApi:'串行执行编辑、查询与文件操作',
    EditorSession:'管理当前文档和默认保存路径', EditCommand:'保存编辑前后快照并在失败时恢复',
    HistoryManager:'管理撤销栈、重做栈和 IO 屏障', DocumentStore:'声明应用的文件读写端口',
    SvgCodec:'声明文档编解码端口', main:'解析启动选项并运行 REPL', base:'创建默认编辑器和基础注册项',
    assembly:'按顺序静态装配可选插件', PluginLoader:'发现插件、验证清单并提交注册',
    Arguments:'校验 CLI 参数个数和数值', CliError:'统一 CLI 输入错误',
    CommandDispatcher:'查找命令并执行', CreateArguments:'按图形 schema 解析创建参数',
    Repl:'逐行读取命令并输出结果', TerminalPresenter:'生成树、帮助和属性的终端文本',
    Tokenizer:'解析带引号的命令行', EditorError:'携带稳定错误码和单行消息',
    Group:'管理子节点和复合几何操作', Guard:'校验领域输入',
    Shape:'定义图形行为、样式与只读视图', ShapeFactory:'依据 provider 构造或还原图形',
    SvgDocument:'维护树结构、顺序与全局 ID 索引', SvgPresentation:'解析支持的 SVG 表现属性',
    SvgTransform:'组合与归一化几何变换', Registry:'按类别索引并校验注册项',
    contracts:'定义扩展点、清单和激活上下文', builtin:'导出内置命令使用的 CLI 服务',
    LocalDocumentStore:'解析文件路径并原子替换文件', XmlSvgCodec:'在 SVG XML 与文档模型之间转换',
    DirectoryReader:'将目录枚举转换为目录项列表', Outline:'将 XML 源码映射为带范围的树',
    extension:'向 VS Code 注册装饰和符号提供器',
    SvgBadge:'将文件属性转换为 Explorer 标记', SvgSymbols:'将源码范围和层级转换为大纲符号',
    Box:'维护复合图形的必需子节点', BoxProvider:'创建或从 SVG 分组还原复合图形',
    BoxTypeLabel:'为复合图形输出类型标签', BoxAttributes:'将复合图形属性转发给子部件',
    DirCommand:'排序并逐行显示目录项', StatsCommand:'按树的遍历顺序统计图形',
    ModifiedStar:'比较保存点并向祖先传播修改标记', NodeDirectoryReader:'适配 Node 目录枚举',
    BasicShapeProvider:'为基础图形提供创建规则', BuiltinCommand:'将命令语法和执行方法组合为注册项',
    BuiltinCommands:'装配基础 CLI 命令', DuplicateRegistrationError:'标识注册项的重名错误'
  };
  if (name === 'commands' && !symbols.length) return '导出内置命令入口';
  if (name === 'DirectoryReader' && !symbols.includes('NodeDirectoryReader')) return '定义目录读取接口和目录项';
  if (name === 'index' && path.startsWith('plugins/') && !symbols.length) return '注册本包的扩展项';
  if (name === 'index') return ({
    'plugins/stats/index.ts':'深度优先统计图形与容器', 'plugins/dir/index.ts':'排序并输出当前目录',
    'plugins/shape-box/index.ts':'复合图形模板、属性传播、读回和类型标签',
    'plugins/tree-star/index.ts':'比较保存点并向祖先传播修改标记'
  })[path] ?? '公开插件 SDK';
  if (name === 'types') return path.includes('application') ? '声明 API 结果和历史回执' : '声明领域视图和创建参数';
  if (descriptions[name]) return descriptions[name];
  if (name.endsWith('Command')) return '执行 ' + name.slice(0,-7) + ' 编辑并生成撤销反馈';
  if (['Circle','Ellipse','Line','Rect','Text'].includes(name)) return '维护 ' + name + ' 的几何属性、移动与缩放';
  return symbols.join('、');
}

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
    return {path,role,loc:source.trimEnd().split('\n').length,complexity,symbols:responsibility(path,symbols)};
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
