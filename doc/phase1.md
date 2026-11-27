# Lab1 Phase 1：SVG 编辑器项目文档

本文对应 TypeScript CLI SVG 编辑器第一版，按照作业第 1.2 节的要求记录架构、协作过程、自查与质量保证。更新日期：2026 年 10 月 20 日。

远程仓库地址：https://github.com/RESTITUTOR-ORBIS-AURELIANUS/SoftwareDesignLab

## 架构方案

### 1. 模块划分

本项目采用分层的面向对象架构。CLI 负责输入输出，应用层组织编辑用例，领域层维护文档和图形，基础设施层处理文件与 XML。所有模块运行在同一个 Node.js 进程内，通过方法调用协作。

| 模块（目录） | 主要类或文件 | 职责 |
|---|---|---|
| `src/cli/` | `Repl`、`Tokenizer`、`CommandDispatcher`、`TerminalPresenter` | 读取命令、处理引号和参数、分发命令、输出摘要与结构树；不直接修改图形或历史栈 |
| `src/application/` | `EditorApi`、`EditorSession`、`CommandCatalog`、`types.ts` | 提供统一应用 API，管理当前文档与路径，串行执行请求，返回结构化结果和错误 |
| `src/application/commands/` | `EditCommand`、十个具体编辑 Command、`HistoryManager` | 封装一次编辑，保存前后快照，执行失败回滚，管理撤销与重做 |
| `src/application/ports/` | `DocumentStore`、`SvgCodec` 接口 | 声明应用需要的存储和编解码能力，使应用层不依赖具体文件系统或 XML 库 |
| `src/domain/` | `SvgDocument`、`Shape`、`Rect`、`Circle`、`Ellipse`、`Line`、`Text`、`Group`、`ShapeFactory`、`SvgTransform`、`SvgPresentation` | 封装图形状态和几何行为，维护唯一 id、父子关系、节点顺序及属性约束 |
| `src/infrastructure/` | `LocalDocumentStore`、`XmlSvgCodec` | 实现本地文件读写和 SVG 解析、序列化，将 IO 错误转换为应用可识别的错误 |
| `src/bootstrap/` | `main.ts` | 创建对象并注入依赖，将同一个图形工厂交给应用 API 和 SVG 编解码器，启动 CLI |
| `test/` | 四个 `.test.ts` 文件、`MemoryStore` | 验证领域行为、应用接口、文件读写与命令行；内存存储用于隔离部分测试的文件 IO |

`commands` 和 `ports` 都是应用层内部的子模块。`examples/` 保存从作业提取的回放脚本和 SVG 输入样例，`doc/` 保存项目文档。

下图为 PlantUML 组件图，展示主要跨模块依赖；应用层内部的 Command、接口和 DTO 合并在同一组件中。箭头表示源码依赖，基础设施通过实现应用层声明的接口向应用提供能力。

![SVG 编辑器的模块依赖组件图](architecture.svg)

图源：[architecture.puml](architecture.puml)。

以 `move c1 30 0` 为例，CLI 将输入转换为结构化参数，调用 `EditorApi.moveShape`；应用层创建 `MoveCommand` 并交给 `HistoryManager`；命令通过 `SvgDocument` 找到目标，调用图形对象的移动行为；最后 CLI 展示返回结果。文本解析、历史管理和几何计算分别由不同模块负责。

### 2. 设计模式的选择与落地

#### Command：封装编辑操作并支持撤销、重做

采用 Command 的原因是：创建、删除、移动、分组等操作各不相同，但它们都需要统一的执行入口、失败处理和历史管理。一条编辑命令应当对应一个完整的撤销单元。

具体实现分为三个部分：

- [EditCommand](../src/application/commands/EditCommand.ts) 定义统一的 `execute`、`undo`、`redo`，将具体编辑步骤留给子类的 `apply`。
- `CreateCommand`、`DeleteCommand`、`MoveCommand`、`ScaleCommand`、`SetCommand`、`GroupCommand`、`UngroupCommand`、`AddToCommand`、`FrontCommand`、`BackCommand` 分别实现十种编辑操作。
- [HistoryManager](../src/application/commands/HistoryManager.ts) 保存 undo、redo 两个栈，调用命令对象的行为，不判断具体图形类型。

一次成功编辑的处理顺序为：保存文档前快照 → 执行 `apply` → 保存后快照与成功/撤销摘要 → 命令进入 undo 栈 → 清空 redo 栈。若执行失败，则恢复前快照，不修改历史栈。撤销时恢复前快照并将命令从 undo 栈移到 redo 栈；重做时恢复后快照并将命令移回 undo 栈。

快照由 `SvgDocument.clone` 和各图形的 `clone` 创建，是独立的深拷贝。`SvgDocument.restore` 同时恢复几何属性、样式、id 索引、父子关系和节点顺序。因此，删除一个容器或将多个图形分组，即使内部修改了多个节点，也能通过一次 undo 完整恢复。

每个具体 Command 用 `describeUndo` 从前快照生成恢复摘要；历史管理器只返回命令提供的消息，不按命令名分派。移动坐标由图形对象多态描述；删除撤销报告原父容器，属性撤销报告旧值。redo 恢复后快照并重用原成功摘要，不重新执行几何计算。

选择前后快照，是为了避免删除、分组和浮点运算的反向恢复逻辑遗漏信息。代价是每次编辑需要复制文档，内存随文档大小和历史长度增长；本阶段优先保证恢复正确，后续有性能需求时再改用局部差量。

文档操作成功后的历史禁用由 `HistoryManager.barrier` 统一处理。第一版采用“清空旧历史并禁用，下一次成功编辑开始新历史”的约定。作业明确要求禁用，但没有明确旧栈是否保留，因此清空旧栈是本项目的设计选择。

#### Composite：统一容器与叶子图形的操作

[Shape](../src/domain/Shape.ts) 是共同抽象；五种叶子图形和 [Group](../src/domain/Group.ts) 都实现移动、缩放、克隆等行为。叶子对象修改自身的几何字段，`Group` 将操作递归委派给子节点。调用者使用相同接口即可操作单个图形或整组图形。

属性修改由 `Shape` 处理公共样式，再由具体类型处理自身几何属性；普通组的样式保存在组自身，遵循 SVG 继承规则。删除及父子关系调整由 `SvgDocument` 维护，删除组时同时移除整棵子树。

#### 工厂：集中图形类型的创建规则

[ShapeFactory](../src/domain/ShapeFactory.ts) 集中保存六种类型与构造逻辑、创建参数 schema 的对应关系。CLI 使用 `EditorApi.creationSchemas` 获取参数定义；API 创建和 SVG 读入也使用同一个工厂。这样不会在解析、执行、显示和序列化各处复制图形类型分支。

按名字选择命令实现或图形类的入口集中在两处，并按作业要求标注为**待重构点**：

| 位置 | 当前做法 | 后续重构方向 |
|---|---|---|
| `CommandDispatcher` | 通过 Map 将命令名映射到处理入口 | 需要扩展命令时改为外部注册，减少修改中央分发表 |
| `ShapeFactory` | 通过 Map 将类型名映射到具体类及参数 schema | 插件化阶段改为 Provider 注册，支持新增类型 |

CLI 按 schema 查找参数属于读取工厂元数据，不再维护另一套“类型名 → 图形类”分派。图形行为通过多态完成；树结构代码中的容器判断仅区分是否能够容纳子节点。

#### SVG 导入中的值对象与归一化

`SvgTransform` 封装平移与正数等比缩放的组合，`SvgPresentation` 校验和合并呈现属性及支持的内联样式。`XmlSvgCodec` 递归传递累计变换和继承样式；每个叶子通过多态 `normalizeTransform` 换算几何及相关描边宽度，`Text` 额外换算字号，`Group` 交由子节点处理，避免重复缩放。保存时输出换算后的坐标，无需保留 transform 文本。

导入支持 font-size、text-anchor 不代表 `set` 可以编辑它们。导入入口与作业命令白名单分离；不支持的 SVG/CSS 输入继续整体拒绝。`SvgDocument` 将独立 viewBox 和根呈现属性纳入查询与快照。

#### 适配器与接口隔离：隔离 IO 实现

`LocalDocumentStore` 实现 `DocumentStore`，`XmlSvgCodec` 实现 `SvgCodec`，由启动模块注入 `EditorApi`。应用层可以使用真实文件存储，也可以在测试中使用 `MemoryStore`。读取 XML、写入文件等细节不会进入几何操作或历史管理代码。

### 3. 依赖方向规则

| 模块 | 允许依赖 | 禁止依赖或承担的工作 | 理由 |
|---|---|---|---|
| `domain` | 领域层内部类、语言标准能力 | CLI、应用层、基础设施、Node.js IO、XML 库 | 保证图形与文档规则可以独立使用和测试 |
| `application`（含 `commands`、`ports`） | 应用层内部模块、`domain` | `cli`、具体 `infrastructure`、直接文件 IO | 用例只依赖领域行为和接口契约 |
| `cli` | 应用 API、DTO，以及终端所需的 Node.js 标准模块 | 具体图形类、文件存储实现、直接操作内部文档 | 将命令行交互与业务状态隔离 |
| `infrastructure` | 应用层接口和 DTO、领域对象与工厂、文件系统及 XML 库 | CLI；绕过领域公开行为修改私有字段 | 具体技术实现适配应用需求，不主导业务规则 |
| `bootstrap` | CLI、应用层、领域工厂、基础设施 | 编辑业务逻辑 | 作为装配入口，集中了解和连接具体实现 |
| `test` | 被测模块、测试辅助对象与测试工具 | 被生产源码反向依赖 | 测试依赖应用，应用不依赖测试 |

`ports` 位于应用层内部，因此它引用应用 DTO 或领域文档类型属于允许的依赖。若后续发现应用层导入具体存储、CLI 直接修改图形等行为，应记为待处理项，并通过接口或调整职责修复。

### 4. 变化点假设

| 可能发生的变化 | 已保留的设计 | 当前没有实现的部分及原因 |
|---|---|---|
| CLI 增加图形界面或 agent 调用入口 | `EditorApi` 接收结构化参数，返回独立 DTO | 本阶段只验收 CLI，暂不增加网页和 HTTP 服务 |
| 新增图形、引入 `box` 等复合类型 | `Shape` 抽象、多态操作、集中工厂及参数 schema | 当前工厂仍内置六种类型；插件注册、复合类型专用属性和读回语义属于后续阶段 |
| 增加 SVG 特性或更换 XML 库 | `SvgCodec` 将编解码与应用用例隔离 | 完整 SVG 支持还可能需要扩展领域模型，不能保证只改适配器即可完成 |
| 本地文件改为其他存储方式 | `DocumentStore` 接口，可替换具体存储实现 | 当前没有云存储需求，不引入认证、数据库或网络重试 |
| 大文档或较长历史需要降低快照成本 | Command 与历史管理独立，历史栈只依赖命令接口 | 暂用全量快照；没有性能证据前不增加差量恢复的复杂度 |
| 多文档或多人协作 | 每个 `EditorApi` 实例拥有独立编辑会话 | 当前没有用户、权限和协作模型；这些能力需要单独设计，不预先搭建服务框架 |

## 过程记录

项目先进行需求分析和接口设计，再解释架构与撤销重做原理，最后在确认方案后开始实现。下表记录与 Codex 协作中的代表性讨论、风险识别和修正；没有把 AI 的建议直接当作作业要求。

| 时间 | 问题或讨论 | 如何确认 | 调整与结果 |
|---|---|---|---|
| 10 月 14 日 | TypeScript 是否适合前后端分离，是否需要先搭建 Web 服务 | 阅读作业，确认交付入口是 CLI；讨论交互层与业务核心分离的含义 | 先定义进程内 `EditorApi`，将 CLI 与核心分开，不增加 HTTP 服务 |
| 10 月 14 日 | Command 如何撤销删除、分组和浮点操作 | 用 `move c1 30 0` 追踪调用链，并分析删除子树需要恢复哪些信息 | 选用独立的前后快照，规定一条编辑对应一个历史单元 |
| 10 月 14 日至 16 日 | 需求中有未完全定义的历史和分组行为 | 对照原文中“禁用 undo/redo”和“从各自父容器摘出、保持相对顺序”的表述 | 将清空旧历史、最近公共祖先分组等写成项目约定，并在 API 文档中单独说明 |
| 10 月 16 日 | 嵌套容器执行到一半失败，可能留下部分修改 | 构造先修改正常节点、再在极大坐标节点上缩放溢出的测试 | 在 `EditCommand` 边界恢复整个文档；测试确认文档和 redo 栈均保持原状 |
| 10 月 16 日 | CLI 预先转换数字，可能掩盖“不支持该属性”的错误 | 检查 `set g x bad`：g 不支持 x，应优先报告 unknown attribute | 无法转换的值交给领域对象；先检查属性白名单，再校验值类型，并加入回归断言 |
| 10 月 16 日 | 外部 SVG 可能包含第一版模型不能表达的内容 | 对照背景示例中的 transform、额外样式，并测试不支持内容的输入 | 采用明确的导入子集；遇到不支持内容整体报错，保留旧文档，不静默丢弃属性 |
| 10 月 16 日 | 单独的方法测试不足以说明作业会话能完整执行 | 提取原文第 6 节和第 6.1 节版本 A 的命令，逐行回放，并启动真实 CLI 子进程 | 典型会话只出现原文预期的两条错误；流程图生成八个元素，中文标签和节点位置符合预期 |
| 10 月 17 日 | 项目文档需严格对应作业指定的四节 | 根据作业第 1.2 节重新检查目录、源码依赖、Git 记录和测试结果 | 重写本文，补齐设计理由、实现位置、自查依据和未覆盖范围 |
| 10 月 19 日 | 原默认保存路径采用“最后读写路径”，与作业字面表述有差异 | 重放 read a.svg → save b.svg → 编辑 → save，确认最后写入 b.svg | 保存副本不再改变读入路径；补充原文件/副本内容断言、失败保存与 read/init 重置测试 |
| 10 月 19 日 | 背景 SVG 含 transform、字号与文字对齐，原导入子集拒绝 | 直接提取作业中的三段 XML，检查坐标、样式继承、补 id 和读写往返 | 新增变换与呈现值对象，换算嵌套平移/等比缩放，支持独立 viewBox；保留 set 白名单 |
| 10 月 19 日 | undo/redo 原本仅输出 move undone 等泛化消息 | 直接提取作业第 6 节与 6.1 节版本 A 的输入和预期输出 | 每条命令保存具体成功/撤销摘要；十种编辑均校验 undo 文案、状态恢复及 redo 重复原摘要 |
| 10 月 19 日 | 结构往返通过仍不足以保证导入后的外观一致 | 用 Chrome 分别渲染背景原 SVG 和编辑器保存后的 SVG | 500×300 截图差异像素数为 0，人工检查图形、连线和 End 文字正常 |

开发过程已按实际阶段保存到本地 Git：

| 提交 | 阶段与产物 |
|---|---|
| `eb0c443` | 阅读要求，形成架构与 API 文档，初始化仓库 |
| `ae291c4` | 完成多态图形对象、文档树及领域测试 |
| `c710ebd` | 完成 Command、历史栈、SVG 编解码和文件存储 |
| `b421b41` | 接入 CLI，增加作业示例回放与交互测试 |
| `1368c8b` | 补充第一版运行说明、验证结果与 SVG 支持边界 |

远程仓库为 [SoftwareDesignLab](https://github.com/RESTITUTOR-ORBIS-AURELIANUS/SoftwareDesignLab)，保留上述分阶段开发历史。本阶段最终提交版本由 [`final` 标签](https://github.com/RESTITUTOR-ORBIS-AURELIANUS/SoftwareDesignLab/tree/final) 标识，包含保存路径修正、SVG 导入扩展、具体操作回显及对应测试和文档。

## 一致性自查

### 1. 实际模块划分是否与方案一致？

**结论：核心模块划分一致。** `cli`、`application`、`application/commands`、`application/ports`、`domain`、`infrastructure`、`bootstrap` 和 `test` 均已按方案建立。2026 年 10 月 19 日检查当前 42 个 TypeScript 源文件，37 个导出类各自独立成文件，类名与文件名一致；接口、类型定义和启动入口无需人为包装成类。

实现中对方案的补充如下，均已记入当前架构说明或 API 文档：

| 补充或调整 | 原因与记录位置 |
|---|---|
| 启动模块显式依赖 `ShapeFactory` | 同一工厂实例需要注入 API 与 SVG 编解码器；已更新组件图和依赖规则 |
| `EditorApi.creationSchemas` 提供图形参数元数据 | CLI 解析创建参数时复用工厂定义，避免重复类型分派；已记录在 API 文档第 2.1 节 |
| `ShapeView` 增加 `summary` | 图形对象多态生成摘要，CLI 只负责树形排版；已记录在 API 文档第 2.4 节 |
| 增加 `examples/` 和工程根 README | 分别保存作业回放输入和运行说明；规定的提交文档仍是 `doc/README.md` |
| 扩展外部 SVG 导入子集 | 新增 SvgTransform、SvgPresentation；支持作业背景示例，仍不承诺完整 SVG/CSS 兼容；详见 API 文档第 3.1、9 节 |
| 修正默认保存路径 | 显式另存不改变读入路径，新建文档用首次成功保存路径；同步修改帮助与 API 文档 |
| 将具体回显交回 Command 和图形对象 | 统一历史管理不再生成泛化消息，移动坐标按图形多态描述；完整快照机制保持不变 |

编辑、undo/redo 回显已对齐作业第 6 节和第 6.1 节版本 A；show 按示例合并几何属性一行，样式另起行。测试仅忽略 tree 排版对齐空格；tree 仍额外显示示例省略的 line stroke=black。作业指定的错误文案在对应支持场景中保持一致。

### 2. 依赖方向是否违反方案规则？

**结论：本次扫描静态 import/export 引用，并结合以下源码抽查，没有发现违反上述规则的跨层依赖。**

| 检查位置 | 实际依赖或行为 | 判断 |
|---|---|---|
| [CommandDispatcher.ts](../src/cli/CommandDispatcher.ts) | 导入 `EditorApi` 和 CLI 辅助类，通过 API 操作文档 | 未直接依赖具体图形或文件存储 |
| [EditorApi.ts](../src/application/EditorApi.ts) | 导入领域对象、Command 和 `DocumentStore` / `SvgCodec` 接口 | 未导入具体基础设施或 CLI |
| [MoveCommand.ts](../src/application/commands/MoveCommand.ts) | 通过 `SvgDocument.move` 调用图形行为 | 未根据叶子类型重新分派 |
| [Group.ts](../src/domain/Group.ts) | 仅导入领域类与类型，将几何操作委派给子节点 | 不依赖 IO 或交互模块 |
| [LocalDocumentStore.ts](../src/infrastructure/LocalDocumentStore.ts) | 实现应用接口，调用 Node.js 文件系统 | 文件 IO 集中在基础设施中 |
| [main.ts](../src/bootstrap/main.ts) | 创建工厂、适配器、API、CLI 并装配 | 符合启动模块的依赖例外 |

领域状态使用私有字段封装。查询返回独立数据，调用方修改查询结果不会改动当前文档，这一点由应用测试验证。用于请求与返回的 DTO 不承担领域行为，也没有替代图形类。

需要继续处理的设计演进项是前文标注的命令表、图形工厂注册机制；它们是本阶段允许保留的集中分派点，不作为已经完成插件化的依据。

## 质量保证手段

### 1. 以需求清单检查功能范围

将作业命令逐项对应到实现和验证，避免仅以“程序能启动”判断功能完成。

| 功能范围 | 实现位置 | 验证方式 |
|---|---|---|
| `init/read/save/canvas` | `EditorApi`、`EditorSession`、存储与编解码适配器 | 默认/指定尺寸、默认保存路径、失败 IO、历史禁用及查询不改变历史 |
| `create` 与六种类型、`in` 归属 | `ShapeFactory`、`CreateCommand`、`SvgDocument.add` | 六类创建、缺参数、重复 id、目标容器缺失或不是组 |
| `move/scale/set/delete` | 对应 Command、图形类和文档对象 | 嵌套容器操作、属性白名单、子树删除恢复、溢出失败回滚 |
| `group/ungroup/addto/front/back` | 对应 Command、`SvgDocument` | 同父级/跨父级分组顺序、解组位置、重挂载、同级顺序、循环关系拒绝 |
| `tree/show/help` | 查询 API、`TerminalPresenter` | 树中内联几何属性、父级与属性明细、无文档时的帮助信息 |
| `undo/redo` | `EditCommand`、`HistoryManager` | 前后状态完整对比、新编辑清空 redo、失败与查询不改变历史 |
| SVG 读回与保存 | `XmlSvgCodec`、`LocalDocumentStore` | 六类图形往返、中文/XML 转义、补 id 避开后续显式 id、文件写入及失败清理 |

### 2. 自动化测试与静态检查

在项目根目录执行：

```sh
npm run check
```

该命令依次执行严格类型检查、自动化测试和构建。**2026 年 10 月 20 日，在本机 Node.js v25.8.0 下重新执行：类型检查通过，32 项测试全部通过，构建通过。**

| 测试文件 | 测试数量 | 主要保证 |
|---|---|---|
| [domain.test.ts](../test/domain.test.ts) | 4 | 六种图形的克隆隔离、嵌套 Composite、分组顺序和结构约束 |
| [editor.test.ts](../test/editor.test.ts) | 9 | 命令历史、失败原子性、IO 屏障、串行和数据隔离；默认路径、另存、导入后的编辑与历史 |
| [svg.test.ts](../test/svg.test.ts) | 10 | 作业三段 XML、变换顺序和继承、字体/描边、内联样式、独立 viewBox、往返及错误拒绝、真实 IO |
| [cli.test.ts](../test/cli.test.ts) | 9 | 解析、错误、示例回放和真实 CLI；原文会话回显、show 格式、十种命令的 undo/redo 摘要 |

除编译检查外，本次还扫描了源文件中的静态依赖与类名，结合上一节的代码抽查核对架构。测试关注用户可观察行为和状态恢复，不将“没有 switch 语句”单独当作符合面向对象设计的证明。

### 3. 示例回放与人工检查

[session.commands](../examples/session.commands) 来自作业第 6 节，仅将外部输入路径调整为 `examples/other.svg`。测试逐行回放后检查：只出现原文故意触发的两条错误，缺 id 警告正确，保存后的圆心、文字内容和分组关系符合预期。

[flowchart.commands](../examples/flowchart.commands) 来自第 6.1 节版本 A。测试确认保存了八个元素、undo 恢复了节点位置、文本更新为“处理数据 v2”。2026 年 10 月 16 日还通过实际 CLI 生成了流程图，并使用 macOS Quick Look 检查渲染：两个彩色矩形、连接线和中文标签正常。同日检查了交互终端中的 `svg>` 提示符、编辑、undo/redo 和 Ctrl-D 退出。

2026 年 10 月 19 日增加 Chrome headless 对照：取作业第 0.1 节包含嵌套变换的 XML，以相同 500×300 viewport、设备缩放 1 分别渲染原文件与编解码后文件。两张截图像素差为 0，并人工检查彩色矩形、连线和文字。该证据限于当前 Chrome 和此示例，不代表所有浏览器与所有 SVG 特性均已验证。

自动化回放检查结构和状态，渲染检查观察输出效果，两者相互补充。

### 4. 当前限制与后续验证

当前验证支持“第一版六种图形及 19 个命令已实现，并通过现有测试”的结论，不将其扩展为任意 SVG 文件都可编辑。

- 已支持作业背景的嵌套平移、正数等比缩放、字体/对齐、指定内联呈现样式及独立 viewBox；不支持旋转、斜切、matrix、非等比/非正数缩放、根 transform、其他 CSS 属性、相对单位、path、tspan 等。输入超出范围时整体失败，保留旧文档；详细范围见 API 第 3.1 节。
- `box` 属后续插件阶段，第一版按要求返回未知图形类型。
- 目前没有开展大型文档的性能与内存基准测试，全量快照可能成为后续优化重点。
- 已检查 Quick Look 及 Chrome 背景示例渲染；其他浏览器与更广泛的 SVG 文件尚未验证。
- 旧历史清空、跨父级分组位置等是已记录的项目约定；若教师进一步明确语义，应同步修改代码、API 文档和对应测试。
