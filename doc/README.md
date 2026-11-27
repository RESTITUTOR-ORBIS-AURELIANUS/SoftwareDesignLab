# Lab 1 Phase 2 项目报告 · 插件式 SVG 编辑器

这一版把“支持哪种图形、接受哪条命令、怎样修改复合图形的属性、树行末显示什么”从 CLI 内核移到了注册表。VS Code 扩展独立运行，直接读取编辑器中的文本。两部分共用 SVG 作为数据格式，可以分别安装和验证。

**仓库地址**　[github.com/RESTITUTOR-ORBIS-AURELIANUS/SoftwareDesignLab](https://github.com/RESTITUTOR-ORBIS-AURELIANUS/SoftwareDesignLab)

2026 年 11 月 27 日，从干净检出的 `4fd835b` 构建了 CLI 和 VS Code 扩展，并验证了插件加载隔离与注册回滚修复。Phase 2 提交标签 `p2` 指向 `4435ba6`，Phase 1 兼容性基线 `final` 指向 `7499445`。[本次验收源码](https://github.com/RESTITUTOR-ORBIS-AURELIANUS/SoftwareDesignLab/tree/4fd835bd6c622361de766d9cb7091b615fffc3eb) · [p2 存档](https://github.com/RESTITUTOR-ORBIS-AURELIANUS/SoftwareDesignLab/tree/p2)

51 项 CLI 测试、2 项 VS Code 大纲测试和 5 组兼容性回放全部通过。测试名称、执行命令和结果随报告提交。[测试记录](../docs/evidence/test-results.txt) · [兼容性回放记录](../docs/evidence/compatibility.txt)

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

开发初期，在未加载扩展的隔离窗口中，样例 SVG 的原生大纲显示无符号。本次使用 VS Code 1.105.0 的 Extension Development Host 加载 `4fd835b` 的构建产物，用文本编辑器打开样例副本。将元素 id 从 `start` 改为 `updated` 时，大纲同步显示 `rect#updated`；将文件临时改为不完整的 `<svg><g` 时，大纲清空；恢复原文后，`rect#start` 再次出现。[示例 SVG](../vscode-extension/sample/example.svg) · [大纲解析测试](../vscode-extension/test/outline.test.ts)

![Explorer 中 example.svg 行尾的方括号标记](../docs/evidence/svg-badge.png)

**图 1　文件装饰。** Explorer 局部截图中，`example.svg` 行尾显示 `[]`。同一目录下的 `diagrams` 文件夹和 `notes.txt` 可作对照。

![原生 Outline 中 rect 节点及编辑器的第 3 行定位](../docs/evidence/svg-outline.png)

**图 2　大纲导航。** 在左侧展开 `svg → g#flow` 并点击 `rect#start`，右侧第 3 行显示对应元素，状态栏给出 `Ln 3, Col 5`。同一棵树还显示了 `g#caption` 下没有 id 的 `text`。

## 5. 过程、自查与复验

| 阶段 | 可审查的结果 |
|---|---|
| VS Code 实践 `8c6c484` | 在隔离窗口先看原有 Outline，再验证标记、层次与导航，提交真实截图 |
| 框架 `bd5d17f`、`1c3078d`、`e5a34c0` | 建立四种接口，跑通 Phase 1 回归；检查 AI 生成的内置命令时发现其缓存启动时的创建 schema，改为执行命令时查询注册表，确保晚加载类型可创建、可被 help 枚举 |
| 命令 `2edc752` | stats 与 dir 使用独立插件包；以替身和临时目录核验 IO、隐藏项、排序与错误恢复 |
| box `96068ed` / `11c912a` | 从同一父提交分别验证静态、配置接入；两个提交均包含相同的新增插件及其测试，之后合并 |
| 树标签 `1008c08` | 注册星号并与类型标签组合；测试保存、撤销、重做、祖先传播和顺序 |
| 复验 `ca31b77`、`754c165` | 用真实 final 运行相同会话作为基线；复查插件公开入口，对未经 TypeScript 检查的实现增加运行时校验 |
| 验收后修正 `4fd835b` | 在禁用插件求值失败和提交末项重名两种用例中复现问题，逐包延迟导入并整批发布注册项；以含换行文件名、同名属性和一次成功修改两个部件的回归测试验证修正 |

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

加载器依据配置项、模块位置与清单发现实现。方式 A 的具体插件引用集中在顶层装配处。两次 box 接入提交均可用上面的命令核对。

## 6. 测试与功能兼容性

### 插件与加载器测试

执行环境为 macOS arm64、Node.js 25.8.0、npm 11.11.0。下表列出的 19 项包含在 CLI 的 51 项测试内。其余 32 项覆盖基础命令、领域模型、编辑历史与 SVG 读写。VS Code 的 2 项解析测试单独执行，两套工程均通过类型检查与构建。[完整测试输出](../docs/evidence/test-results.txt)

| 测试对象 | 通过数 | 验收行为 | 测试源码 |
|---|---:|---|---|
| 查询命令 `stats`、`dir` | 4 | 按遍历顺序统计；分别用替身和真实临时目录验证排序、隐藏项、换行文件名和读取失败；已有 undo/redo 历史保留 | [查询插件测试](../test/query-plugins.test.ts) |
| box 独立激活与编辑事务 | 1 + 6 | 仅提供注册上下文即可创建、标注并还原 box；集成测试验证 ID 冲突、部件保护、读回降级、属性传播，以及一次修改两个部件的撤销、重做和失败回滚 | [独立测试](../test/box-plugin.test.ts) · [事务与读回测试](../test/box.test.ts) |
| 树标签与保存点 | 3 | 比较编辑、保存、再编辑、undo 和 redo 的星号变化；验证祖先传播、与 `(box)` 的拼接顺序，以及目录查询对状态的影响 | [标签测试](../test/star.test.ts) |
| 加载器与注册表 | 4 | 覆盖包缺失、无默认导出、清单不符和激活抛错；检查重复注册、非法清单、整包回滚与后续包继续加载 | [加载器测试](../test/loader.test.ts) |
| CLI 启动隔离 | 1 | 在独立进程运行基础模式及 A/B 装配。即使测试插件在导入时抛错，禁用时仍能启动；启用时报告错误，后续 box 插件仍可使用 | [启动测试](../test/startup.test.ts) |

其中两条回归用例直接对应验收后的修复。在注册冲突用例中，插件先登记命令 `extra`，随后一个扩展与已有名称冲突。测试断言 `extra` 一并撤销、原扩展保留，下一包仍能注册。在属性用例中，另一个图形把 `label` 定义为数值后，`set b label "007"` 仍保留 box 标题的两个前导零。[注册回滚断言](../test/loader.test.ts) · [同名属性断言](../test/box.test.ts)

### 兼容性回放

回放脚本从 Git 的 `final` 标签提取并运行原版源码。每次启动前，在同一路径重建相同的初始文件；标准输出以字节为单位与预期文件比较。产生 SVG 的多入口会话还逐字节比较保存文件。方式 A 由代码选择插件，方式 B 由配置选择插件。[回放脚本](../scripts/verify-sessions.mjs) · [实际运行记录](../docs/evidence/compatibility.txt)

| 输入会话 | 比较的运行方式 | 实际结果 |
|---|---|---|
| [基础编辑](transcript/cli-1.txt) | `final`、A 基础模式、B 空配置 | 三份 stdout 与 [预期](transcript/cli-1.expected) 一致，三份 `demo.svg` 相同。环形分组失败和保存后禁止撤销均返回预期错误 |
| [手工流程图](../examples/flowchart.commands) | `final`、A 基础模式、B 空配置 | 树和命令反馈与 [预期](transcript/flowchart.expected) 一致，三份 `flowchart.svg` 相同，均含 8 个元素 |
| [box 流程图](transcript/cli-box.txt) | TypeScript 和编译后的 JavaScript 各运行 A、B 两种装配 | 四份 stdout 与 [预期](transcript/cli-box.expected) 一致，四份 `flowchart-box.svg` 相同 |
| [插件命令](transcript/cli-plugins.txt) | TypeScript 和 JavaScript 各运行 A、B 两种装配 | 固定目录下 `dir` 的隐藏项及排序一致；示例树的 `stats` 均得到 4 个叶子、2 个容器。[预期输出](transcript/cli-plugins.expected) |
| [仅加载 box](transcript/box.config.json) | B 以仅含 box 的配置回放同一份 box 命令 | stdout 与 [无星号预期](transcript/box-only.expected) 一致，并成功写出含 8 个元素的 SVG |

### 复验命令与源码指标

在仓库根目录执行以下命令。兼容性脚本需要本地 Git 历史包含 `final` 标签。扩展的实际窗口演示见第 4 节。

```sh
npm ci
npm run check
npm run verify:sessions
npm --prefix vscode-extension ci
npm --prefix vscode-extension run build
npm --prefix vscode-extension test
node scripts/metrics.mjs final 4fd835b | diff - docs/metrics/4fd835b.md
```

指标脚本从 Git 树读取生产源码，按内核、装配处、插件列出行数、职责和圈复杂度。修复版 CLI 共 2,113 行，其中内核 1,620 行、装配处 148 行、插件 345 行。按同一 AST 规则计算，CLI 复杂度由 `final` 的 585 增至 802；VS Code 扩展的 67 行单列。[修复版逐文件指标](../docs/metrics/4fd835b.md) · [p2 标签指标](../docs/metrics/phase2.md) · [框架阶段指标](../docs/metrics/framework.md) · [Phase 1 报告](phase1.md)
