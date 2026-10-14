# Lab1 Phase 1：架构方案与过程记录

状态：设计草案，尚未编写实现代码。更新日期：2026-10-14。

依据：[作业原文](../phase_cli_1.md)；接口约定见 [API 文档](API.md)。本文中的模块、类名和接口均为拟议设计，不代表已经存在的代码。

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

以下目录仅为规划，本轮不创建源代码目录。

| 拟议模块 | 职责 | 不承担的职责 |
|---|---|---|
| `src/cli/` | REPL、分词与引号解析、命令名分发、结果展示 | 修改图形字段、直接管理 undo 栈 |
| `src/application/` | `EditorApi`、编辑会话、用例协调、边界数据类型 | 终端读写、直接访问 Node.js 文件系统 |
| `src/application/commands/` | 每个编辑操作的 Command 类、执行与恢复、历史管理 | 按图形类型反复分支 |
| `src/application/ports/` | 文件读写与 SVG 编解码的接口 | 具体文件系统和 XML 库代码 |
| `src/domain/` | `SvgDocument`、抽象 `Shape`、六种具体图形、唯一 id 与树约束、图形工厂 | 依赖 CLI、HTTP、Node.js、第三方 XML 库 |
| `src/infrastructure/` | 本地文件存储、SVG 解析与序列化适配器 | 绕过领域规则修改对象 |
| `src/bootstrap/` | 创建对象、注入依赖、启动 CLI | 编辑业务规则 |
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
@enduml
```

### 2.2 设计模式

| 模式 | 拟议落地 | 依据 |
|---|---|---|
| Command | `CreateCommand`、`MoveCommand` 等封装一次编辑；历史管理器调用执行、撤销、重做；一条编辑命令一个历史单元 | 作业明确要求 |
| Composite | `Group` 与叶子实现统一的 `Shape` 行为；容器负责对子树委派移动、缩放，调用方不区分叶子与容器 | 作业明确要求统一操作 |
| Factory | 六种图形的创建与 SVG 读入共用图形工厂，具体类负责自身参数与行为 | 满足仅允许工厂按图形名字分派的限制 |
| Adapter / 接口隔离 | 本地文件系统、XML 编解码实现应用层接口；CLI 是输入输出适配层 | 本项目的设计选择 |

撤销的首版拟由 Command 保存编辑前后的领域快照，再由领域对象恢复。快照包含几何属性、样式、id、父子关系及顺序，避免逆向浮点计算无法精确恢复。历史管理器调度 Command，不能退化为一个只接受公共数据袋的大型过程函数。全量快照占用更多内存，对本阶段的小文档可接受；后续若有性能证据再改为局部差量。

**允许的按名字分派位置仅有两处，均列为后续待重构点：**

1. CLI 命令分发：命令名到对应调用；未来可替换为可注册的命令表。
2. 图形工厂：类型名到具体类；创建和 SVG 读入复用同一入口，未来可替换为 Provider 注册机制。

移动、缩放、属性修改、查询、序列化都通过对象多态完成。SVG 解析器不能额外复制一套 `switch(tag)`；它负责通用 XML 结构读取，将元素类型交给图形工厂。序列化由图形提供多态的表示，XML 适配器负责转义和文本生成。

### 2.3 依赖方向

- `cli` 依赖 `application` 的公开 API 与 DTO，不导入具体图形类，也不持有可变文档。
- `application` 依赖 `domain` 与自己声明的 `ports`；不反向依赖 `cli` 或 `infrastructure`。
- `domain` 只依赖自身及语言标准能力，不执行终端或文件 IO。
- `infrastructure` 实现 `ports`，可调用领域工厂与公开方法，不绕过封装。
- `bootstrap` 负责连接上述对象，是允许了解具体实现的装配入口。

这样更换 CLI、增加 HTTP 入口或替换文件存储时，核心编辑规则和 Command 不需要随界面重写。实现后逐项检查实际导入关系。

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

以后按真实讨论与实现进度追加，不补造测试结果或迭代记录。

## 4. 一致性自查

当前尚未实现，以下均为后续检查项：

- [ ] 实际目录与 2.1 一致；变更已记录原因。
- [ ] 实际导入关系符合 2.3。
- [ ] Command 模式、一类一文件、封装与多态已落地。
- [ ] 除两处已标注入口外，没有按命令名或图形类型重复分派。
- [ ] DTO 没有成为可被交互层随意修改的领域对象。
- [ ] `API.md` 中的草案决定已确认或修订，并与实现一致。

## 5. 质量保证计划

当前仅完成需求与接口设计，未运行应用测试，不宣称功能通过。

实现后依据 [API 文档中的验收清单](API.md#10-接口验收清单)检查：六类图形、每条命令、异常原子性、树顺序、撤销重做和 SVG 往返；回放作业第 6 节与第 6.1 节版本 A 的示例，并在浏览器查看保存的 SVG。浏览器预览验证渲染效果，不能代替内部结构及历史行为检查。

## 6. Git 与提交范围

本轮仅在本地初始化仓库并记录需求与设计文档，不配置或推送远程，不创建 `final` 标签。后续实现按真实开发步骤分次提交。

作业最终要求远程仓库与 `final` 标签，这是最终提交阶段的要求；用户本轮明确要求只建立本地仓库。用户提供的截图标注截止时间为 **10 月 25 日 23:59**。
