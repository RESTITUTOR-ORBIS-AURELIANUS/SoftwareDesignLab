# SVG 编辑器应用 API（Phase 1 第一版）

版本：0.1；日期：2026-10-19；状态：第一版已实现，采用下列已标注的项目设计约定。

依据：[作业要求](../phase_cli_1.md)第 2～5 节；架构与依赖规则见 [README](README.md)。

## 1. 接口定位与标记

本文定义 CLI 与编辑器核心之间的**进程内应用 API**，没有 URL、HTTP 方法或状态码。调用方将命令行转换为结构化参数，核心返回结构化结果；CLI 负责 `svg>` 提示符、警告、错误和树形排版。

未来增加 Web 前端时，HTTP 控制器可以调用相同的核心 API；网络会话、上传下载与路由协议需要另行定义。本阶段不会为了接口文档而增加 Web 服务。

- **要求**：来自作业原文，需实现。
- **设计**：为使接口可执行、可验证而补充的本项目约定，不代表老师原话。
- **需求边界**：题目未明确或含歧义，见第 9 节；第一版已记录采用的决定，后续若教师澄清则修订。

本文所有方法名、数据结构及错误码均为设计；相应 CLI 语法与指定的终端错误文案来自要求。

## 2. 通用调用约定

### 2.1 会话和调用顺序

一个 `EditorApi` 实例管理一份当前文档、最近成功读入或保存的路径及一组历史记录。启动时无文档。

所有会话操作方法统一返回 `Promise<ApiResult<T>>`。CLI 等待前一条操作完成后再处理下一条；同一实例的调用由应用层串行处理，包括查询，防止异步文件操作与编辑交错。另有同步只读属性 `creationSchemas`，返回工厂导出的参数元数据副本，不访问或修改会话，用于 CLI 的创建参数解析。

除 `init`、`read`、`help` 外，方法要求已有文档。空行和注释由 CLI 忽略，不调用核心，也不影响历史。

### 2.2 参数、坐标与树

| 项目 | 约定 |
|---|---|
| id | 要求：大小写敏感、文档内唯一；`create` / `group` 显式提供；`set` 不允许修改 id |
| 根节点 | SVG 根不作为普通图形寻址；DTO 的 `parentId: null` 代表直接位于画布下 |
| 父容器 | `parentId` 省略或为 `null` 表示画布；提供字符串时必须指向存在的 `g` |
| 坐标 | 要求：px，左上为原点，允许浮点；设计：位置可以为负，所有数值必须有限，拒绝 `NaN` / 无穷大 |
| 尺寸 | 设计：画布宽高大于 0；图形宽高、半径与 `stroke-width` 非负；缩放因子必须大于 0 |
| 子节点顺序 | 数组从底层到顶层，序列化为相同的 SVG 元素顺序；`front` 移至数组末尾，`back` 移至开头 |
| 参数校验 | CLI 校验词法与参数个数；应用/领域仍校验值、id、父子关系，不能只依赖 TypeScript 静态类型 |
| 输入完整性 | 设计：缺必填项、多余字段和不支持的参数均报错，不能静默截断或忽略 |

**失败原子性是要求**：失败不能改变文档、id 索引、父子关系、节点顺序、当前路径、撤销/重做栈及禁用标记。先校验，再一次性提交变化；`read` 在临时文档解析成功后才替换当前文档。设计：`save` 先完整序列化，再通过同目录临时文件写入并替换目标，避免失败时截断原文件。

### 2.3 返回结构

成功结果字段：

| 字段 | 类型 / 含义 |
|---|---|
| `ok` | 固定为 `true` |
| `data` | 本方法返回的只读数据，见下文 |
| `message` | 可选字符串，供 CLI 输出成功摘要；显示类使用 `data` 排版 |
| `warnings` | `{code, message}[]`，通常为空；自动补 id 时提供警告 |
| `history` | `HistoryView`，操作完成后的历史状态 |

失败结果字段：`ok: false`、`error: {code, message, details?}`、`warnings: []`、`history`。`details` 是可选的结构化定位信息，如 id、属性或文件路径。常规输入/业务/IO 失败通过该结构返回，不让 CLI 依赖异常堆栈。

`error.message` 不包含 `error:`，CLI 恰好加一次前缀；`warnings[].message` 不包含 `warning:`，CLI 逐行添加。失败时不先输出成功摘要，也不输出未提交的补 id 警告。

`HistoryView` 字段：

| 字段 | 含义 |
|---|---|
| `blockedByIo: boolean` | 是否处于文档操作后的历史禁用状态 |
| `undoDepth: number` / `redoDepth: number` | 各栈可用条目数 |
| `canUndo: boolean` / `canRedo: boolean` | 当前有文档、未禁用且对应栈非空时为 `true` |

初始无文档：两个深度为 0，三个布尔值均为 `false`。查询结果是独立的只读快照，不泄露核心可变对象引用。

### 2.4 数据视图

| 类型 | 字段 |
|---|---|
| `DocumentInfo` | `width`、`height`、`sourcePath: string 或 null`（默认保存路径）、`elementCount`（全部图形与 g 的数量，不含 svg 根）、`viewBox: readonly number[]`（四个数）、`presentation: Attributes`（根节点呈现属性） |
| `ShapeView` | `id`、`type`、`parentId: string 或 null`、`attributes`、`children: ShapeView[]`、`summary: string`；叶子的 children 为空，summary 由图形对象多态生成 |
| `DocumentView` | `DocumentInfo` 的全部字段及 `children: ShapeView[]` |
| `ChangeReceipt` | `command`（CLI 命令名）、`affectedIds: string[]`（实际修改、创建或删除的节点 id，去重） |
| `HistoryReceipt` | `action: undo 或 redo`、`command`（被撤销/重做的命令名）、`affectedIds` |
| `CommandHelp` | `name`、`syntax`、`description` |

`attributes` 使用 SVG 的属性名，几何和 `stroke-width` 为 number，颜色及文本为 string；文本内容在 DTO 中用 `text` 表示，写 SVG 时必须输出为转义后的子文本。可选样式未设置则省略，不虚构 `fill` / `stroke` 值。`show` 仅返回目标自身的属性及直接子节点 id，不返回整棵子树，具体返回为 `{id, type, parentId, attributes, childIds}`。

成功修改父子关系时，`affectedIds` 包括结构发生变化的 g；画布根无 id，不计入。删除子树时包括其全部已删除 id。该字段是摘要，完整状态通过 `tree` / `show` 查询。

## 3. 文档 API

表中的参数使用具名参数对象；`?` 表示可选。返回列均为成功时的 `data`，外层统一采用 2.3 的结果结构。

| 方法 | 参数 | 返回 | 对应 CLI |
|---|---|---|---|
| `init` | `{width?, height?}` | `DocumentInfo` | `init [w] [h]` |
| `read` | `{path: string}` | `DocumentInfo` | `read <file.svg>` |
| `save` | `{path?: string}` | `DocumentInfo` | `save [file.svg]` |
| `getCanvas` | 无 | `{width, height}` | `canvas` |
| `resizeCanvas` | `{width, height}` | `{width, height}` | `canvas <w> <h>` |

- `init`：新建空画布并替换当前文档，默认 800×600，路径为 `null`。设计：单独提供 width 时 height 默认为 600。
- `read`：读取 SVG 为当前文档，成功后记录路径。设计：相对路径以启动 CLI 的工作目录为基准，内部记录绝对路径。
- `save`：省略 path 时使用读入路径 `sourcePath`。显式 `save b.svg` 保存副本，不改变已有默认路径；返回的 `sourcePath` 仍是默认路径，成功消息说明本次实际写入位置。新建且从未成功保存的文档必须提供路径，第一次成功保存建立默认路径（新建文档的补充约定）。`read` 替换默认路径，`init` 清空；失败不改变路径。
- `getCanvas`：只读查询，不锁定、不清空历史。
- `resizeCanvas`：不修改图形几何。默认坐标系的 `viewBox` 随画布更新为 `0 0 width height`；导入了不同的显式 viewBox 时保留该坐标系（改变 viewport 尺寸可能改变浏览器显示比例）。CLI 只接受 0 个或 2 个参数。
- 成功的 `init/read/save/resizeCanvas` 都建立历史屏障，见第 7 节；失败不建立屏障。

### 3.1 读入、补 id 与保存

要求：读入无 id 的受支持图形时按“标签名+序号”补 id，并警告，例如 `warning: assigned id rect1 to unnamed <rect>`。

设计：先扫描全文件显式 id 并拒绝重复，再按文档前序遍历给缺 id 元素分配从 1 起的最小未占用序号。必须避开文件后面已有的 id；SVG 根无需自动补 id。空 id 按缺失处理。

六类图形的 id、几何属性、允许的样式、文本内容、画布和嵌套/顺序需在 save → read 后保持语义一致；XML 文本不要求逐字相同。输出包含 SVG namespace，正确转义文本和属性。省略样式时不写入该属性；line 默认没有 stroke，不自动补成黑线。

支持六种图形及第 4.3 节白名单属性。根节点必须有正数 width/height，可带 px；viewBox 可省略，也可为任意四个有限数值，后两个数须为正。图形几何值可带 px，缺省按 0 处理；缺 id 按上述规则补全。支持默认 SVG namespace 或不写 namespace，输出总是写入标准 namespace。文本支持普通文本及 CDATA，不支持嵌套元素。

导入扩展（不扩大 CLI `set` 白名单）：

- 图形与组上的 `transform` 支持 `translate(dx[,dy])`、`scale(s)`、`scale(s,s)`，s 必须为正数；参数以逗号或空白分隔，允许组合与嵌套。按 SVG 的顺序合成后，递归换算到同一用户坐标系，每个叶子只应用一次。保存时输出换算后的坐标，移除 transform 文本。
- 缩放导入时同时换算继承后的描边宽度和文本字号；未声明时按描边宽度 1、字号 16 的默认值处理。这与 CLI 的 `scale` 只缩放作业列明几何字段不同。
- 保留 `font-size`（非负数，可带 px）、`text-anchor`（start/middle/end）。内联 style 支持 fill、stroke、stroke-width、font-size、text-anchor；优先于同名呈现属性，处理重复声明及 `!important`，再写为普通属性，使后续 `set fill` 等操作能生效。
- 根节点的 border、border-radius、background 内联样式保留，用于作业中的预览背景；根呈现属性与独立 viewBox 纳入快照和查询。

旋转、斜切、matrix、非等比/非正数缩放、根节点 transform、其他 CSS 属性、相对单位、其他元素/属性、DOCTYPE 和处理指令（XML 声明除外）仍拒绝；不承诺完整 SVG/CSS 标准兼容。解析或校验失败整体报错，不替换当前文档。XML 注释与排版不保留。

## 4. 图形编辑 API

所有成功的编辑调用都通过 Command，作为一个 undo 单元；失败不入栈、不清空 redo。

| 方法 | 参数 | 返回 | CLI |
|---|---|---|---|
| `createShape` | `CreateShapeInput`，见 4.1 | `ChangeReceipt` | `create <type> <id> [params…] [in <containerId>]` |
| `deleteShape` | `{id}` | `ChangeReceipt` | `delete <id>` |
| `moveShape` | `{id, dx, dy}` | `ChangeReceipt` | `move <id> <dx> <dy>` |
| `scaleShape` | `{id, factor}` | `ChangeReceipt` | `scale <id> <factor>` |
| `setAttribute` | `{id, attribute, value}` | `ChangeReceipt` | `set <id> <attr> <value>` |
| `groupShapes` | `{newGroupId, ids: string[]}` | `ChangeReceipt` | `group <newGid> <id1> <id2>…` |
| `ungroupShape` | `{id}` | `ChangeReceipt` | `ungroup <gid>` |
| `addToGroup` | `{groupId, id}` | `ChangeReceipt` | `addto <gid> <id>` |
| `bringToFront` | `{id}` | `ChangeReceipt` | `front <id>` |
| `sendToBack` | `{id}` | `ChangeReceipt` | `back <id>` |

### 4.1 创建参数

`CreateShapeInput` 公共字段：`type`、`id`、可选 `parentId`、`geometry`、可选 `style`。`geometry` 和 `style` 是输入 DTO，由工厂创建拥有行为的对象，不直接作为领域状态。

| type | geometry 必需字段 | create 时允许的 style | CLI 参数顺序（位于 type、id 后） |
|---|---|---|---|
| `rect` | `x, y, width, height` | `{fill?}` | `x y w h [fill]` |
| `circle` | `cx, cy, r` | `{fill?}` | `cx cy r [fill]` |
| `ellipse` | `cx, cy, rx, ry` | `{fill?}` | `cx cy rx ry [fill]` |
| `line` | `x1, y1, x2, y2` | `{stroke?}` | `x1 y1 x2 y2 [stroke]` |
| `text` | `x, y, text` | 不接受 | `x y "content"` |
| `g` | 空对象 `{}` | 不接受 | 无 |

所有类型都支持 `parentId`，对应尾部 `in <containerId>`。创建结果追加到父容器子列表末尾。需要设置其他白名单样式时使用 `setAttribute`。`box` 及其他类型本阶段均报未知图形类型。

请求示例：

```json
{
  "type": "rect",
  "id": "start",
  "parentId": "node1",
  "geometry": {"x": 120, "y": 100, "width": 160, "height": 60},
  "style": {"fill": "#4a90d9"}
}
```

等价 CLI：`create rect start 120 100 160 60 #4a90d9 in node1`。调用前 `node1` 必须存在且为 `g`。

### 4.2 移动、缩放和删除

- `moveShape` 为增量移动；矩形/文字改变 x、y，圆/椭圆改变 cx、cy，线段两端同时移动。移动容器时递归委派给子节点，所有叶子移动一次。
- `scaleShape` 按原点等比缩放位置与尺寸。例：圆 `(cx=100, cy=50, r=20)` 缩放 2 后为 `(200,100,40)`，不只是半径变化。容器递归缩放每个子孙的几何属性一次。
- 设计：scale 不修改 `stroke-width` 或文本字形尺寸；本阶段 text 的几何属性只有 x、y。外部 transform 的处理不能使某层变换重复生效。
- `deleteShape` 删除目标及全部子孙；undo 必须恢复原父节点、原位置、全部 id、属性与嵌套结构。

这些规则由具体图形类及 `Group` 的多态行为实现，调用层不能逐种类型进行 switch。

### 4.3 属性白名单

| 类型 | 允许的 attribute |
|---|---|
| 全部六种类型 | `fill`、`stroke`、`stroke-width` |
| rect 额外允许 | `x`、`y`、`width`、`height` |
| circle 额外允许 | `cx`、`cy`、`r` |
| ellipse 额外允许 | `cx`、`cy`、`rx`、`ry` |
| line 额外允许 | `x1`、`y1`、`x2`、`y2` |
| text 额外允许 | `x`、`y`、`text` |
| g 额外允许 | 无 |

几何与 stroke-width 的 value 为有限 number；fill、stroke、text 为 string。几何范围遵守 2.2。设计：fill/stroke 接受非空 SVG paint 字符串，写文件时进行 XML 转义，本阶段不单独实现完整 CSS 颜色语法验证。

`id`、`transform`、`font-size`、`label` 都不在本阶段 set 白名单。设计：对普通 g 设置样式只修改 g 自身；子节点通过 SVG 继承获得效果，已有显式样式不被覆盖。这与后续 box 插件的特定属性转发是不同语义。

### 4.4 分组、解组、归属与层级

**要求：**

- `groupShapes` 创建 g，把所选对象从原父级摘出并收入新组，保持相对顺序。
- 不能同时选中某容器和它的子孙；所有校验必须在移动任意一个节点前完成。
- `ungroupShape` 将直接子节点按原顺序提升至原组父级，占据原组的位置，再移除组。
- 直接位于 svg 下的 g **禁止 ungroup**，遵从第 4.2 节错误约定，即使一般编辑器可能允许。
- `addToGroup` 将已有节点作为目标 g 的最后一个子节点。
- `front/back` 只调整同级绘制顺序，不改变父级。

**设计（原文未指定的部分）：**

- ids 至少一个，不接受重复 id；新组 id 必须未占用。
- 同父级分组：按原子列表顺序收集，不按参数传入顺序；新组放在最早被选节点的原位置。
- 跨父级分组：新组挂在所选节点的最近公共祖先容器（可能为画布）下；组内按操作前文档前序顺序排列。插入位置取该祖先下第一个包含选中节点的直接子分支之前；若该分支本身被移入组，则占据它原来的槽位。
- `addToGroup` 拒绝把组移入自己或自己的子孙；移入当前父容器相当于移到该父容器末尾。
- 解散空的非根级 g 合法，结果仅删除该 g。对叶子 ungroup 报“not a container”。
- 分组和改变父级不主动改写几何坐标或叶子样式；改变父级可能改变样式继承和相对其他节点的遮挡，不额外保证渲染完全相同。支持的导入 transform 已换算为同一用户坐标系，重挂载时无需再次应用变换。

例如原同级顺序 `[a,b,c,d]`，执行 `group pair d b` 后为 `[a,pair,c]`，`pair` 内为 `[b,d]`。undo 需恢复 `[a,b,c,d]`。

## 5. 查询与帮助 API

| 方法 | 参数 | 返回 | CLI |
|---|---|---|---|
| `getTree` | `{id?: string}`，可省略整个对象 | 无 id 返回 `DocumentView`；有 id 返回 `ShapeView` | `tree [id]` |
| `getShape` | `{id}` | 2.4 定义的自身属性与 childIds | `show <id>` |
| `help` | 无 | `CommandHelp[]` | `help` |

查询不入历史栈，不清空 redo，也不解除或建立历史屏障。`tree` 必须内联关键几何属性，不能只输出名称；`show` 展示目标类型、id、父级、自身几何属性和已设置样式。具体排版由 CLI 完成。show 将几何属性放在一行，呈现属性逐行输出。

成功回显：叶子 move 报告新坐标，undo 报告恢复后的坐标；组 move 报告位移，undo 报告反向位移。set 的 undo 报告旧值（原来不存在则报告 removed）；delete 的 undo 报告原父容器；结构/顺序操作的 undo 报告恢复的父级与位置。每个 Command 在执行时保存成功与撤销摘要，redo 恢复后快照并复用原成功摘要，不另行执行计算。

设计：`help` 在无文档时也能运行，帮助用户找到 init/read；这一例外需在实现记录中注明。

## 6. CLI 适配约定

- 要求：提示符 `svg>`，逐行读取，双引号保留含空格的参数。
- 设计：去除行首空白后以 `#` 开头的整行视为注释；不支持无引号行尾注释，避免把 `#4a90d9` 颜色截断。
- 设计：引号内支持 `\"` 与 `\\`；普通反斜杠原样保留；未闭合双引号报 `INVALID_ARGUMENT`。
- 命令名到调用的分发集中在 CLI 入口；核心不接收原始命令字符串。
- 设计：每条输入先整体分词，再按当前命令/图形的参数 schema 消费；只有必需参数之后、未加引号的 `in <containerId>` 才作为父容器后缀。不能把 text 内容 `"in"` 误当关键字。
- CLI 将数字字符串转换为 number，但核心仍检查类型、范围和计算结果是否有限。
- 同一行最多执行一个命令，错误输出一行；成功后先按顺序输出 warnings，再输出摘要或查询内容。

## 7. 撤销重做 API 与状态转换

| 方法 | 参数 | 返回 | CLI |
|---|---|---|---|
| `undo` | 无 | `HistoryReceipt` | `undo` |
| `redo` | 无 | `HistoryReceipt` | `redo` |

**要求：**一次编辑一个历史单元，group 或容器删除的全部变化一起恢复；undo 后出现新的成功编辑时清空 redo。成功的 init/read/save/canvas 修改尺寸之后，undo 和 redo 报 `error: undo not allowed after io command`，直到下一次成功编辑。

**第一版已采用：文档操作清空两个历史栈，并设置 `blockedByIo = true`。** 原文只明确“禁用”，没有明确是否保留旧栈；本项目将其解释为历史屏障，后续编辑从新历史开始，不能穿越屏障撤销旧操作。这是项目决定，不代表教师已经澄清该歧义。

| 事件 | undo 栈 | redo 栈 | blockedByIo |
|---|---|---|---|
| 成功 init/read/save/resizeCanvas | 清空 | 清空 | true |
| 成功编辑 | 压入本次 Command | 清空 | false |
| 成功 undo | 弹出一个 Command | 压入该 Command | false |
| 成功 redo | 压入被重做的 Command | 弹出一个 Command | false |
| 查询、help、空行、注释 | 不变 | 不变 | 不变 |
| 任意失败 | 不变 | 不变 | 不变 |

设计：`move 0 0`、`scale 1`、设置同一属性值、已位于最前再 front 等合法空效果编辑仍算一个历史单元，可解除屏障；其 `affectedIds` 可为空。

undo/redo 的失败判断顺序：先检查有无文档，再检查 IO 禁用，最后检查相应栈是否为空。redo 在禁用时使用与作业相同的 `undo not allowed after io command` 文案，不自行改为另一条。

例：init → create r1 → save → undo（禁用）→ move r1 → undo（只撤销 move）→ undo（栈空，不能撤销 save 之前的 create）。恢复命令不得误作为新的编辑清空 redo。

## 8. 错误码与返回示例

错误码是 API 的设计，CLI 前缀为 `error: `。

| code | message（不含前缀） | 来源 / 场景 |
|---|---|---|
| `ID_ALREADY_EXISTS` | `id already exists: <id>` | 要求：重复 id，包括导入时重复显式 id |
| `SHAPE_NOT_FOUND` | `no such shape: <id>` | 要求：目标不存在 |
| `CONTAINER_NOT_FOUND` | `no such container: <id>` | 要求：create 的 in 目标不存在；设计：addto 目标同样使用 |
| `NOT_A_CONTAINER` | `not a container: <id>` | 要求：目标不是 g |
| `UNKNOWN_SHAPE_TYPE` | `unknown shape type: <type> (is the plugin loaded?)` | 要求；本阶段包括 box |
| `INVALID_GROUP_SELECTION` | `cannot group a container into its own descendant: <id>` | 要求：同时选择祖先与子孙；id 指选中的祖先容器 |
| `TOP_LEVEL_UNGROUP_FORBIDDEN` | `cannot ungroup top-level container: <id>` | 要求：解组根级 g |
| `INVALID_SCALE_FACTOR` | `scale factor must be positive` | 要求：factor ≤ 0；非数/无穷值按参数错误 |
| `UNKNOWN_ATTRIBUTE` | `unknown attribute: <attr>` | 要求：白名单之外的属性 |
| `FILE_READ_FAILED` | `cannot read file: <path>` | 要求：文件不存在或不能读取 |
| `FILE_WRITE_FAILED` | `cannot write file: <path>` | 要求：文件不能写入 |
| `NO_DOCUMENT` | `no document. use 'init' or 'read' first` | 要求；help 的例外见第 5 节 |
| `HISTORY_BLOCKED_BY_IO` | `undo not allowed after io command` | 要求：undo 与 redo 都适用 |
| `EMPTY_UNDO_STACK` / `EMPTY_REDO_STACK` | `nothing to undo` / `nothing to redo` | 设计：对应栈空 |
| `SAVE_PATH_REQUIRED` | `no save path. use 'save <file.svg>' first` | 设计：无默认保存路径 |
| `INVALID_ARGUMENT` | `invalid argument: <detail>` | 设计：参数数量/类型/范围/重复选择错误 |
| `CYCLIC_GROUPING` | `cannot move a container into itself or its descendant: <id>` | 设计：addto 造成循环 |
| `INVALID_SVG` | `invalid svg: <detail>` | 设计：XML 或受支持文档结构无效 |
| `UNSUPPORTED_SVG_FEATURE` | `unsupported svg feature: <detail>` | 设计：已识别但不能无损处理的 SVG 特性 |
| `UNKNOWN_COMMAND` | `unknown command: <name>` | 设计：由 CLI 输出，不调用核心 |
| `INTERNAL_ERROR` | `internal editor error` | 非预期内部异常，API 不向 CLI 暴露堆栈 |

作业列出的 `cannot ungroup composite shape: <id>` 属后续 box 等复合图形语义，本阶段没有此类实例；不为触发该错误而实现 box。

警告码 `ASSIGNED_ID` 的 message 为 `assigned id <id> to unnamed <<tag>>`；例如 tag 为 rect 时，完整 CLI 输出是 `warning: assigned id rect1 to unnamed <rect>`。

假设 init 后只创建过 c1，随后调用 `moveShape({id: "c1", dx: 30, dy: 0})`，可返回：

```json
{
  "ok": true,
  "data": {"command": "move", "affectedIds": ["c1"]},
  "message": "circle#c1 moved to (130,100)",
  "warnings": [],
  "history": {
    "blockedByIo": false,
    "undoDepth": 2,
    "redoDepth": 0,
    "canUndo": true,
    "canRedo": false
  }
}
```

随后调用 `moveShape({id: "missing", dx: 30, dy: 0})`，可返回（历史不变）：

```json
{
  "ok": false,
  "error": {
    "code": "SHAPE_NOT_FOUND",
    "message": "no such shape: missing",
    "details": {"id": "missing"}
  },
  "warnings": [],
  "history": {
    "blockedByIo": false,
    "undoDepth": 2,
    "redoDepth": 0,
    "canUndo": true,
    "canRedo": false
  }
}
```

## 9. 第一版采用的需求边界

这些问题会影响后续验收；本节记录第一版实际采用的决定，不将其写成老师已经确认的要求。

| 问题 | 第一版决定 | 原文依据 |
|---|---|---|
| 文档操作之后旧 undo 栈是否永久失效 | 清空并禁用，新编辑开始新历史 | 4.3 只写“禁止……直到下一次编辑命令” |
| 跨父级 group 的新父级、插入位置与相对顺序 | 最近公共祖先、最早相关分支处、原文档前序顺序 | 3 只写从各自父容器摘出、保持相对顺序 |
| 外部 SVG 的 transform | 支持背景示例的平移、正数等比缩放与嵌套；读入时换算坐标及相关呈现长度 | 0.1 背景示例；导入变换与 CLI scale 的规则分开 |
| 外部 viewBox、单位及白名单外属性 | 支持独立 viewBox、无单位/px 长度和背景示例的呈现属性及内联样式，详见 3.1 | 0.1 示例含额外属性；4.1 的 set 白名单保持不变 |
| 单参数 init/canvas、零尺寸等边界 | init 可只给 width；canvas 修改需两个参数；画布正值，图形尺寸非负 | 3 的可选参数写法，未列所有参数约束 |
| save 到新文件后默认路径 | 保持读入路径；新建文档以首次成功保存路径为默认 | 按第 3 节字面要求修正；新建文档行为是补充约定 |
| 普通 g 的 set 样式、scale 对样式的影响 | g 自身设样式并遵守 SVG 继承；scale 只改变列明的几何字段 | 2.1、3、4.1；box 传播语义属于下一阶段 |
| 无文档时 help、合法无效果编辑 | help 可用；无效果编辑也产生历史单元 | 4.2 通用无文档错误与 4.3 历史粒度 |

## 10. 接口验收清单

第一版已通过下列自动化检查；测试入口与结果见项目文档的[质量保证手段](README.md#质量保证手段)。已在 Chrome 对背景示例进行导入前、保存后的截图对比；其他浏览器和更多 SVG 特性的兼容性未验证。

- [x] 默认/指定画布、读取、显式/默认路径保存、canvas 查询/修改均可用。
- [x] 六种内置类型及每种 `in` 创建成功；box 报指定错误。
- [x] 每种叶子的 move/scale/set 行为正确，嵌套 g 的几何变化只作用一次。
- [x] id 唯一且区分大小写；补 id 避开所有显式 id，警告顺序稳定。
- [x] set 白名单、省略样式、文本转义与中文/空格内容正确。
- [x] 删除子树、跨父级分组、嵌套解组、addto 与 front/back 的结构和顺序正确。
- [x] 根级 g 解组、祖先与后代共同分组、自包含与循环归属被拒绝。
- [x] 每条编辑恰好一个 undo 单元；redo 恢复原结果，分支编辑清空 redo。
- [x] IO 屏障、canvas 只读查询、help、失败和无效果编辑按第 7 节工作。
- [x] 失败前后文档、路径、索引及历史状态完全相同；保存失败不破坏原文件。
- [x] tree 内联几何属性；show 的父级与属性正确；错误/警告前缀只出现一次。
- [x] save → read 保持支持范围内的语义；已通过 Quick Look 渲染检查。
- [x] 在 Chrome 检查背景 SVG 导入前与保存后的显示效果；本次 500×300 截图像素差为 0。
- [x] 从作业原文提取第 6 节及 6.1 节版本 A，核对编辑、undo/redo 回显；忽略 tree 对齐空格，允许额外显示 line 的 stroke=black。版本 B 属后续阶段。
- [x] 读入作业三段 XML 并验证语义往返；校验嵌套变换、样式继承、字号及默认描边缩放。
- [x] read → save-as → 编辑 → save 写回原读入文件；失败保存、再次 read/init 的路径行为正确。
- [x] 依赖方向、面向对象封装、Command、Composite 与两处分派限制符合架构文档。
