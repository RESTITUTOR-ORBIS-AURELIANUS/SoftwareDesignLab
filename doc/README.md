# Lab1 Phase 1：架构方案与过程记录

状态：第一版已实现。更新日期：2026-10-16。运行方法见 [工程 README](../README.md)。

依据：[作业原文](../phase_cli_1.md)；接口约定见 [API 文档](API.md)。下文保留最初的设计理由，同时记录第一版实际实现及支持边界。

## 1. TypeScript 与前后端分离

**TypeScript 可以用于前后端分离开发，但是否分离由模块职责、依赖关系和通信边界决定，而不是由语言决定。** TypeScript 经编译可以生成 JavaScript，浏览器能运行前端 JavaScript，Node.js 能在浏览器之外运行 JavaScript，包括服务端程序。前后端都使用 TypeScript 并不妨碍它们独立开发。

来源：[TypeScript 官方介绍](https://www.typescriptlang.org/docs/handbook/typescript-from-scratch.html)、[Node.js 官方介绍](https://nodejs.org/en/learn/getting-started/introduction-to-nodejs)。

本作业要求的是 **CLI 程序**，没有要求网页、HTTP 服务、REST 接口或数据库。因此，本阶段采用“交互层与业务核心分离”的分层结构：

```text
用户输入命令
    ↓
CLI：解析参数、调用 API、格式化输出
    ↓ 进程内方法调用
EditorApi：用例入口、Command 执行与历史管理
    ↓
领域对象：SVG 文档、图形、容器

EditorApi → 文件与 SVG 编解码接口 ← 基础设施实现
```

这与前后端分离共享“界面不直接修改业务状态”的原则，但目前是同一个 Node.js 进程内的模块分离，并非两个独立部署的 Web 服务。

未来如果增加网页，可以加入“浏览器界面 → HTTP 适配层 → EditorApi”；如果只做本地浏览器编辑器，也可以直接复用不依赖 Node.js 的核心并替换存储适配器。本阶段先定义可复用的应用 API，不提前引入服务端部署。

## 2. 架构方案

### 2.1 模块划分

以下模块已经落地；每个导出的业务类单独一个文件，文件名与类名相同。

| 模块 | 职责 | 不承担的职责 |
|---|---|---|
| `src/cli/` | REPL、分词与引号解析、命令名分发、结果展示 | 修改图形字段、直接管理 undo 栈 |
| `src/application/` | `EditorApi`、编辑会话、用例协调、边界数据类型 | 终端读写、直接访问 Node.js 文件系统 |
| `src/application/commands/` | 每个编辑操作的 Command 类、执行与恢复、历史管理 | 按图形类型反复分支 |
| `src/application/ports/` | 文件读写与 SVG 编解码的接口 | 具体文件系统和 XML 库代码 |
| `src/domain/` | `SvgDocument`、抽象 `Shape`、六种具体图形、唯一 id 与树约束、图形工厂 | 依赖 CLI、HTTP、Node.js、第三方 XML 库 |
| `src/infrastructure/` | 本地文件存储、SVG 解析与序列化适配器 | 绕过领域规则修改对象 |
| `src/bootstrap/` | 创建图形工厂和各适配器、注入依赖、启动 CLI | 编辑业务规则 |
| `test/` | 用例、领域行为、SVG 往返与 CLI 回放的验证 | 生产业务逻辑 |

类采用一类一文件，文件名与类名相同，例如 `MoveCommand.ts`、`Circle.ts`。边界 DTO 仅传递参数和只读查询结果；文档与图形必须是封装状态、拥有行为的对象，不能用 DTO 代替领域模型。

作业要求的 PlantUML 组件图如下。箭头表示源码依赖；基础设施实现应用层声明的接口。

```plantuml
@startuml
skinparam componentStyle rectangle
component "cli" as CLI
component "application\nEditorApi / Commands / History" as APP
component "application/ports" as PORTS
component "domain\nSvgDocument / Shape / Group" as DOMAIN
component "infrastructure\nFileStore / SvgCodec" as INFRA
component "bootstrap" as BOOT
CLI --> APP
APP --> DOMAIN
APP --> PORTS
PORTS --> DOMAIN
INFRA ..> PORTS : implements
INFRA --> DOMAIN
BOOT --> CLI
BOOT --> APP
BOOT --> INFRA
BOOT --> DOMAIN
@enduml
```

### 2.2 设计模式

| 模式 | 实际落地 | 依据 |
|---|---|---|
| Command | 十个具体编辑 Command；`EditCommand` 统一保存快照与异常回滚；`HistoryManager` 管理两个栈 | 作业明确要求 |
| Composite | `Group` 与叶子实现统一的 `Shape` 行为；容器负责对子树委派移动、缩放，调用方不区分叶子与容器 | 作业明确要求统一操作 |
| Factory | 六种图形的创建与 SVG 读入共用图形工厂，具体类负责自身参数与行为 | 满足仅允许工厂按图形名字分派的限制 |
| Adapter / 接口隔离 | 本地文件系统、XML 编解码实现应用层接口；CLI 是输入输出适配层 | 本项目的设计选择 |

首版由 `EditCommand` 保存编辑前后的 `SvgDocument` 深拷贝；具体 Command 的 `apply` 调用领域行为。撤销和重做通过 `SvgDocument.restore` 恢复，包含几何属性、样式、id 索引、父子关系及顺序。执行失败也恢复编辑前快照，历史管理器在成功后才移动栈或清空 redo。全量快照占用更多内存，对本阶段的小文档可接受；后续若有性能证据再改为局部差量。

**允许的按名字分派位置仅有两处，均列为后续待重构点：**

1. `CommandDispatcher`：命令名到对应调用，集中使用 Map；未来可替换为外部可注册的命令表。
2. `ShapeFactory`：类型名到具体类及创建参数 schema；CLI 参数解析、API 创建和 SVG 读入复用这些定义，未来可替换为 Provider 注册机制。

移动、缩放、属性修改、查询、序列化都通过对象多态完成。`XmlSvgCodec` 负责通用 XML 结构读取，将元素类型交给图形工厂；各 Shape 的 `toSvg` 提供表示，XML 适配器负责转义和文本生成。针对 `Group` 的结构检查只判断是否容器，不逐种判断叶子类型。源码中没有 switch 语句。

### 2.3 依赖方向

- `cli` 依赖 `application` 的公开 API 与 DTO，不导入具体图形类，也不持有可变文档。
- `application` 依赖 `domain` 与自己声明的 `ports`；不反向依赖 `cli` 或 `infrastructure`。
- `domain` 只依赖自身及语言标准能力，不执行终端或文件 IO。
- `infrastructure` 实现 `ports`，可调用领域工厂与公开方法，不绕过封装。
- `bootstrap` 负责连接上述对象，允许依赖 domain 的图形工厂及各具体适配器。工厂同一实例注入应用 API 与 SVG 编解码器。

这样更换 CLI、增加 HTTP 入口或替换文件存储时，核心编辑规则和 Command 不需要随界面重写。第一版已经检查全部 40 个 TypeScript 源文件的导入关系和类文件命名。

### 2.4 变化点假设

| 可能变化 | 本阶段保留的边界 | 本阶段范围 |
|---|---|---|
| CLI 增加图形界面或 agent 入口 | 结构化 `EditorApi`，不把命令字符串作为核心协议 | 仅实现 CLI |
| 图形种类扩展 | 图形抽象、集中工厂、多态操作 | 仅 `rect/circle/ellipse/line/text/g`；不实现 `box` 插件 |
| SVG 库或存储位置变化 | `SvgCodec`、`DocumentStore` 接口 | 本地文件，不接数据库或云存储 |
| 撤销性能优化 | Command 与历史管理分离 | 先保证恢复正确，再考虑快照成本 |
| 多文档、多用户 | 一个编辑器实例对应一个会话 | 不引入会话服务、权限、协作同步；未来单独设计 |

## 3. 与 AI 协作的过程记录

| 日期 | 讨论与决定 | 当前产物 |
|---|---|---|
| 2026-10-14 | 用户要求先阅读作业、解释 TypeScript 是否适合前后端分离、先写 API 文档，并只初始化本地 Git | 已读取 `phase_cli_1.md` 与用户提供的提交说明截图 |
| 2026-10-14 | 区分“语言支持 Web 前后端分离”和“本阶段验收 CLI”；将接口边界设在交互层与编辑器核心之间 | 本文与 `API.md`；未编写实现代码 |
| 2026-10-14 | 识别历史屏障、跨父容器分组位置、外部 SVG 支持范围等需要显式约定的细节 | 在 `API.md` 标注原文要求、设计提案和待确认事项 |
| 2026-10-16 | 用户认可方案并要求开始第一版；采用历史清空、最近公共祖先分组等草案决定 | 分阶段实现领域模型、Command/IO、CLI；各阶段分别本地提交 |
| 2026-10-16 | 处理嵌套容器执行中途失败：对子节点逐一缩放可能在后面的节点溢出 | 在 Command 边界恢复整份快照，测试确认已修改节点和 redo 栈均恢复 |
| 2026-10-16 | 外部 SVG 支持范围不能被误解为完整标准兼容 | 严格支持六种元素及约定属性；不支持的属性/变换整体报错，且失败不输出未提交的补 id 警告 |
| 2026-10-16 | CLI 的数字转换不应掩盖目标类型的属性白名单错误 | 对 set 保留无法转换的值，由领域对象先判断属性是否支持，再检查值类型 |
| 2026-10-16 | 完成原文示例回放与输出检查 | 19 项测试、类型检查和构建通过；流程图经 Quick Look 渲染，两个节点、连接线和中文标签正常 |

以后按真实讨论与实现进度追加，不补造测试结果或迭代记录。

## 4. 一致性自查

第一版检查结果：

- [x] 实际目录与 2.1 一致；补充了 bootstrap 对图形工厂的装配依赖。
- [x] 实际导入关系符合 2.3：domain 无外部库与 Node.js 依赖；application 不导入基础设施或 CLI；CLI 不导入 domain 或基础设施。
- [x] 十个具体编辑 Command、一类一文件、私有字段和多态行为已落地。
- [x] 命令名分派集中于 `CommandDispatcher`，图形类型分派集中于 `ShapeFactory`；CLI 获取的是工厂导出的参数 schema。
- [x] 查询返回独立 DTO；测试确认调用方修改返回属性不会改变内部文档。
- [x] API 已同步第一版决定和外部 SVG 限制；这些决定没有被写成老师已经明确确认的要求。

相比最初草案，`ShapeView` 增加多态生成的 `summary` 供 CLI 排版；`EditorApi.creationSchemas` 提供会话无关的元数据，使 CLI 无需另建一套图形类型分支。成功摘要采用简洁文案（例如 moved by、move undone），并非逐字复制原文所有成功回显；指定的错误文案保持一致。

## 5. 质量保证结果

2026-10-16 在本机 Node.js v25.8.0 执行 `npm run check`：严格类型检查通过，19 项自动化测试通过，构建通过。

| 验证文件 | 范围 |
|---|---|
| `test/domain.test.ts` | 六种图形的克隆与多态接口、嵌套 Composite、分组/解组顺序、无效树操作 |
| `test/editor.test.ts` | 撤销/重做完整状态恢复、编辑分支、失败回滚、IO 屏障、异步串行、DTO 隔离 |
| `test/svg.test.ts` | 六种元素 SVG 往返、中文/XML 转义、补 id、严格拒绝不支持内容、真实文件写入与失败清理 |
| `test/cli.test.ts` | 词法解析、创建 schema、错误与查询展示、两个作业会话、真实 CLI 子进程回放与 EOF |

`examples/session.commands` 从作业第 6 节提取，仅调整读入示例路径；回放中只出现原文故意触发的两条错误。`examples/flowchart.commands` 从第 6.1 节版本 A 提取，输出八个元素。已通过实际 `npm run cli` 生成 `flowchart.svg` 并检查 Quick Look 渲染：两个彩色矩形、连接线和中文标签正确。尚未做独立浏览器兼容性测试；渲染检查不能代替结构和历史行为测试。

这些检查覆盖第一版支持范围，不代表兼容所有 SVG 文件、完成后续插件阶段或已经获得教师验收。

## 6. Git 与提交范围

仓库仅在本地使用。已按需求/设计、领域模型、Command 与持久化、CLI 与示例等真实开发阶段分别提交；未配置或推送远程，未创建 `final` 标签。

作业最终要求远程仓库与 `final` 标签，这是最终提交阶段的要求；用户本轮明确要求只建立本地仓库。用户提供的截图标注截止时间为 **10 月 25 日 23:59**。
