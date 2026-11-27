# Lab 1 Phase 2 · 插件式 SVG 编辑器

这一版把“支持哪种图形、接受哪条命令、怎样修改复合图形的属性、树行末显示什么”从 CLI 内核移到了注册表。VS Code 扩展独立运行，直接读取编辑器中的文本。两部分共用 SVG 作为数据格式，可以分别安装和验证。

## 1. 架构与扩展点

Phase 1 的命令分发器持有固定命令表，图形工厂持有六种图形的构造规则，树渲染器直接生成文本。应用层负责一次编辑的事务和历史，领域层维护树与全局 ID，文件读写经过应用端口。Phase 2 保留这些职责中的事务、领域模型和 IO 端口，把变化频繁的构造、命令和展示策略交给插件。

**Phase 1 模块依赖**

![Phase 1 组件图](architecture.svg)

**Phase 2 模块依赖**

![Phase 2 组件图](phase2-architecture.svg)

实线表示源码依赖，配置加载使用虚线标注。装配处创建一份注册表，CLI、工厂、应用事务和树渲染均使用这个编辑器实例的扩展。可选插件只导入公开 SDK。内置命令另使用公开的 CLI 参数服务、展示服务和编辑门面。图形和编辑内核均不导入插件包。[Phase 1 图源](architecture.puml) · [Phase 2 图源](phase2-architecture.puml) · [公开接口](../src/extensions/contracts.ts) · [SDK](../src/extensions/index.ts)

| 接口及职责 | 内核调用点 | 实现 | 仅启用基础能力 | 契约与出错行为 |
|---|---|---|---|---|
| `ShapeProvider` 提供类型、创建参数与构造方法，可接管带类型标记的组 | `src/domain/ShapeFactory.ts` 的 `create`、`fromSvg`、`restore`；XML 解码器先构建子树 | `BasicShapeProvider` 六个实例、`BoxProvider` | 六种基础类型可用；创建 box 提示 unknown shape type；文件中的 box 读为普通组 | 注册时校验 create 和字段 schema。参数或 ID 不合法时整条创建失败；读回验证失败时保留原文档 |
| `Command` 提供命令名、帮助和执行入口 | `src/cli/CommandDispatcher.ts` 的 `execute` 分词后查表；`EditorApi.help` 枚举已注册元数据 | `BuiltinCommand`、`StatsCommand`、`DirCommand` | 19 条原命令可用；未注册命令输出 `error: unknown command: 名称` | 注册时检查 execute 和帮助字段；解析、执行异常转成单行 error，返回值必须是字符串数组。下一条命令仍可执行 |
| `AttributeHandler` 判断属性匹配并执行一次领域修改 | `src/application/commands/SetCommand.ts` 的 `apply`、`describeUndo`，由 `EditCommand.execute` 包围 | `BoxAttributes` | 交给原图形的 set；原白名单之外的属性返回 unknown attribute | 需要 handles 和 apply。多项命中拒绝执行；匹配成功后抛错会恢复整棵树及原有历史 |
| `TreeDecorator` 给每一行提供后缀，可接收保存点 | `src/cli/TerminalPresenter.ts` 的 `tree`；`src/application/EditorApi.ts` 的 `checkpoint` | `BoxTypeLabel`、`ModifiedStar` | 无后缀，基础树输出与 final 逐字节一致 | 注册时要求 suffix；返回空串跳过。渲染抛错由分发器报告；checkpoint 抛错产生 warning，已成功的 IO 仍返回成功 |

四类扩展均由类实例实现。注册名按类别唯一；非法 JavaScript 实现缺少必要方法会在激活期间报错。加载器暂存本次注册，整包通过后再加入正式注册表。[注册表](../src/extensions/Registry.ts) · [加载器](../src/bootstrap/loader/PluginLoader.ts)

## 2. 启动与两种装配

在仓库根目录执行 `npm ci`，然后选择下表中的启动方式。

| 使用场景 | 启动命令 | 扩展来源 |
|---|---|---|
| 方式 A | `npm run cli` | `src/bootstrap/assembly.ts` 显式选定插件及其导入函数，按顺序加载 |
| 方式 B | `npm run cli -- --config plugins.config.json` | 按根目录配置文件的数组顺序加载相同实现 |
| 基础版本 | `npm run cli -- --base` | 注册 Phase 1 的命令和图形 |
| 只演示 box | `npm run cli -- --config doc/transcript/box.config.json` | 基础版本加 box，可直接回放作业 §6.1 版本 B |

配置示例如下。相对路径以**配置文件所在目录**为基准，也可以传入已安装插件的包名。配置装配本仓库插件时，开发入口用清单的 `source`，编译入口用 `main`。插件可在 `activate(context, options)` 中读取原样传入的选项。基础能力始终先装配。

```json
{
  "plugins": [
    {"module": "./plugins/dir"},
    {"module": "./plugins/shape-box"},
    {"module": "./plugins/tree-star", "enabled": false}
  ]
}
```

A、B 共用 `PluginLoader.load` 和 `install`。A 在 TypeScript 中写出可由编译器检查的导入函数，B 从配置解析模块位置。加载器只在轮到该插件时才导入模块。基础模式直接启动内置编辑器，配置模式在读取插件文件前跳过禁用项。配置 JSON 或结构无效时报告 `error: invalid plugin config` 并启动基础编辑器。包未找到、缺少默认导出、清单与注册不符、激活异常均有独立诊断；已找到模块的依赖加载失败归入激活失败。后续插件继续加载。具名 ESM 包按配置目录和 import 条件解析，包括仅导出给 import 的包。[实际配置](../plugins.config.json) · [错误及回滚测试](../test/loader.test.ts) · [独立 CLI 进程启动测试](../test/startup.test.ts)

## 3. 设计决策

### ADR 1 · 一个 set 对应一个历史单元

CLI 的 set 将原始文本传入编辑队列。在同一次操作中查找目标类型，仅按该图形的参数定义解析数值字段和通用的 stroke-width。即使另一个插件把 label 定义为数值，box 的 `set b label "007"` 仍保留前导零。直接调用应用 API 时沿用调用方给出的值类型。

处理器先对只读的 `ShapeView` 判断类型和属性。零个匹配时走标准属性设置；一个匹配时获得目标领域对象，通过公开方法修改；多个匹配返回 `ambiguous attribute handler`。这样插件顺序不会悄悄改变同一属性的含义。

`BoxAttributes` 将 fill 写入矩形，将 label 写入文字。编辑前拍整份文档快照，处理器返回后计算结果、撤销消息和修改后快照，最后由历史管理器压栈。处理器即使已改动两个子部件再抛错，文档也恢复到此前快照，已有 redo 分支仍可执行。redo 使用成功时的快照，避免第二次执行插件产生不同效果。代价是每个编辑单元的空间随文档大小增长。[事务](../src/application/commands/EditCommand.ts) · [多部件成功撤销、冲突与注入故障测试](../test/box.test.ts)

### ADR 2 · box 的身份、子部件和读回

box 是 Group 的子类，必需的直接子部件为 `<id>-rect` 与 `<id>-label`。默认蓝色矩形左上角为输入坐标，文字基线在 `(x+20, y+height/2+5)`。可以在 box 中添加其他图形或嵌套 box。全局 ID 验证在挂接新增子树之前完成，任一派生 ID 冲突都会取消创建。

保存写出标准 SVG 分组及 `data-kind="box"`。读取时先解码子节点和表现属性，再交给 provider 核验直接子部件与类型。安装插件时，缺件或类型错误会拒绝整次读取；缺少插件时保留普通组、叶子、顺序与表现属性，随后以普通组保存。重复 ID 在任何装配下都会拒绝读取。禁止解散 box，或用 delete、addto、group 拆出必需子部件；可以删除整个 box 并一次撤销。组内前后排序保留成员身份。[Box](../plugins/shape-box/Box.ts) · [读回与构造](../plugins/shape-box/BoxProvider.ts) · [仅使用注册上下文的独立测试](../test/box-plugin.test.ts)

### ADR 3 · 星号表示当前内容与保存点不同

每个 `ModifiedStar` 独立持有基线。成功 init、read、save 建立新基线。图形比较类型、父 ID、属性和有序子 ID；画布比较尺寸、viewBox、表现属性及有序子 ID。文件路径不参与比较。新节点立即带星；子节点变化传播到祖先和根；仅改变兄弟顺序时，包含该顺序的父层级变脏。查询不会产生编辑，保存失败保留原基线。undo 回到保存内容即消星，redo 再次显示。

后缀按注册顺序、以一个空格连接。默认树可以显示 `g#n1 (box) *`；交换插件顺序会得到 `g#n1 * (box)`。两个插件各自只决定自己的文本，渲染器使用同一条路径绘制根、组、叶子以及子树查询。[星号实现](../plugins/tree-star/ModifiedStar.ts) · [状态机测试](../test/star.test.ts)

### ADR 4 · 整包校验通过才提交注册

加载器为一次激活分配临时注册表。激活完成后对照 package.json 的 `contributes`，按类别比较名称集合。省略类别表示空列表，显式传入 `null` 或其他非数组值会报告清单不匹配。提交时在当前正式注册表的副本上复查接口与注册名，整批通过后一次替换正式映射。即使最后一项才与旧插件重名，先前的暂存项也不会出现在命令表中。这项事务覆盖框架注册，插件自行执行的外部 IO 不在回滚范围内。[清单示例](../plugins/shape-box/package.json) · [加载器](../src/bootstrap/loader/PluginLoader.ts)

### ADR 5 · 查询命令与目录适配器

`StatsCommand` 只读取树，从画布的子项按文档顺序深度优先遍历。`container` 决定节点计入容器或叶子，根不计数，类型输出顺序取首次出现的顺序。box 内的矩形和文字照常计数。

`DirCommand` 是适配器模式的 Client。`DirectoryReader` 是 Target，提供路径和直接子项；`NodeDirectoryReader` 是 Adapter，将 Adaptee，即 Node 的 `fs.promises.readdir` 和 Dirent，转为名称与目录标志。插件装配时绑定 CLI 当前工作目录；打开 SVG、另存 SVG 均不改变它。命令按目录优先、组内按名称的 UTF-16 顺序稳定排序，输出含隐藏项。名称包含 CR、LF 或 Unicode 换行符时，以带双引号的转义形式显示。例如，名称中含实际换行的文件显示成一行 `[FILE]  "a\nb"`。排序使用原始名称。符号链接及其他非目录项显示为 `[FILE]`，只列一层。测试替身可模拟路径消失，与真实临时目录使用同一命令类。[目录接口](../plugins/dir/DirectoryReader.ts) · [Node 适配器](../plugins/dir/NodeDirectoryReader.ts) · [目录测试](../test/query-plugins.test.ts)

## 4. VS Code 插件与验证

进入 `vscode-extension`，执行 `npm ci && npm run build`，然后运行以下命令。若 SVG 默认打开预览，在 “Reopen Editor With…” 中选 Text Editor，再展开 Explorer 中的 Outline。

```sh
code --extensionDevelopmentPath="$PWD" "$PWD/sample" "$PWD/sample/example.svg"
```

VS Code 持有资源、当前文档版本、原生大纲和选区。扩展在 `activate` 中注册 `SvgBadge` 与 `SvgSymbols`，并把订阅交还宿主管理。前者把 URI 的扩展名和文件类型转换成 FileDecoration；Explorer 负责将标记叠加到原有文件行。从 Decorator 的角度，Explorer 把标记叠加到已有行；从 Adapter 的角度，Explorer 是调用方，`FileDecorationProvider` 是它需要的接口，`SvgBadge` 实现该接口，把 URI 与 `workspace.fs.stat` 返回的文件类型映射为 `FileDecoration` 或空结果。经典 Decorator 持有同接口的组件并转发调用，这里由宿主合并显示，provider 只返回展示数据。另一个适配器 `SvgSymbols` 将 SAX 解析得到的 UTF-16 偏移、节点名和层级转换成 DocumentSymbol 与 Range。源码定位和视图刷新由 VS Code 完成。

Phase 1 的树遍历方式可用于理解层级。CLI 的 XML 解码会补 ID、归一化 transform，并且只接受支持的图形；领域对象没有保留原始文档范围。原生大纲因此直接解析当前文本，保留匿名元素和真实位置，也能处理尚未保存的编辑。[扩展源码与启动说明](../vscode-extension/README.md) · [示例](../vscode-extension/sample/example.svg)

独立开发窗口中，未加载扩展时原生 Outline 显示无符号。加载后 SVG 文件行显示 `[]`，旁边的目录和文本文件保持普通显示。点击 `rect#start` 后状态栏为第 3 行、第 5 列。将 id 改为 updated 后出现 `rect#updated`；临时输入不完整的 XML 后大纲清空，恢复原文后节点重新出现。单测另覆盖嵌套组、匿名节点、CRLF 与非 BMP 字符的源码位置。

![SVG 资源行上的文件标记](../docs/evidence/svg-badge.png)

![点击原生 Outline 的 rect 节点后定位第 3 行](../docs/evidence/svg-outline.png)

## 5. 过程、自查与复验

| 阶段 | 可审查的结果 |
|---|---|
| VS Code 实践 `8c6c484` | 在隔离窗口先看原有 Outline，再验证标记、层次与导航，提交真实截图 |
| 框架 `bd5d17f`、`1c3078d`、`e5a34c0` | 建立四种接口，跑通 Phase 1 回归；检查 AI 生成的内置命令时发现其缓存启动时的创建 schema，改为执行命令时查询注册表，确保晚加载类型可创建、可被 help 枚举 |
| 命令 `2edc752` | stats 与 dir 使用独立插件包；以替身和临时目录核验 IO、隐藏项、排序与错误恢复 |
| box `96068ed` / `11c912a` | 从同一父提交分别验证静态、配置接入；两个提交均包含相同的新增插件及其测试，之后合并 |
| 树标签 `1008c08` | 注册星号并与类型标签组合；测试保存、撤销、重做、祖先传播和顺序 |
| 复验 `ca31b77`、`754c165` | 用真实 final 运行相同会话作为基线；复查插件公开入口，对未经 TypeScript 检查的实现增加运行时校验 |
| 验收后修正 | 在禁用插件求值失败和提交末项重名两种用例中复现问题，逐包延迟导入并整批发布注册项；以含换行文件名、同名属性和一次成功修改两个部件的回归测试验证修正 |

**核对开闭原则。** 以下命令可在仓库根目录重跑。A 的既有运行文件仅改顶层 assembly.ts；B 仅改 plugins.config.json。各自新增插件的 index.ts 实现逻辑、package.json 声明贡献，box.test.ts 验证其行为。两份提交均未变更主项目依赖。合并后两个演示提交都在 main 的历史中。

```sh
for rev in 96068ed 11c912a; do
  git diff --name-status "$rev^" "$rev"
  for repo_dir in src/domain src/application src/cli src/extensions src/infrastructure src/bootstrap/loader plugins/base plugins/dir plugins/stats plugins/shape-box; do
    git cat-file -e "$rev:$repo_dir" || exit 1
  done
  git diff --exit-code "$rev^" "$rev" -- src/domain src/application src/cli src/extensions src/infrastructure src/bootstrap/loader plugins ':(exclude)plugins/shape-box'
done
rg -n 'import|require|switch' src/bootstrap/loader
```

加载器只依据配置项、模块位置与清单发现实现。方式 A 的具体插件引用集中于顶层装配处。插件目录中与类同名的文件承载实现，包入口负责注册。运行以下命令可复现类型检查、插件/事务测试、两种装配的回放和指标核验。

```sh
npm ci
npm run check
npm run verify:sessions
npm --prefix vscode-extension ci
npm --prefix vscode-extension run build
npm --prefix vscode-extension test
node scripts/metrics.mjs final p2 | diff - docs/metrics/phase2.md
```

会话脚本从 Git 的 final 标签提取原版源码。基础会话和手工流程图分别与 final 比较 stdout 以及写出的 SVG。box 版本 B 和新增命令会话在代码/配置两种装配下分别运行 TypeScript 和编译出的 JavaScript。每次都在同一路径重建相同初始文件；包含 dir 的会话不写目录，脚本在内存中比较输出。另以仅加载 box 的配置回放老师的无星号流程图。[脚本](../scripts/verify-sessions.mjs) · [命令、样例与预期输出](transcript/)

本次在 Node.js 25.8.0 上通过 51 项 CLI / 插件测试、2 项大纲测试和上述 5 组会话比较。界面截图取自本机 VS Code 开发宿主。

源码统计脚本通过 Git 树读取文件，按内核、装配处、插件列出物理行数、逐文件职责和圈复杂度；VS Code 源码单列。复杂度采用报告中给出的同一套 TypeScript AST 计数规则。下列两份报告分别固定在框架节点和已提交的 `p2` 标签。[框架阶段指标](../docs/metrics/framework.md) · [final 到 p2 的指标及逐文件清单](../docs/metrics/phase2.md) · [Phase 1 报告](phase1.md)
