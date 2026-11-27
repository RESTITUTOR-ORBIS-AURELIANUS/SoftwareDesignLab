# 源码指标

按 Git 树统计生产 TypeScript 文件的物理行（含空行和注释）。复杂度为有函数体的函数数，加 if、三元、循环、case、catch、短路运算符的 AST 节点数。排除测试、依赖、生成文件。VS Code 单列。

|范围|基线行|目标行|基线复杂度|目标复杂度|复杂度增量|
|---|---:|---:|---:|---:|---:|
|内核|1518|1570|584|595|11|
|装配处|10|150|1|68|67|
|插件|0|316|0|122|122|
|CLI 合计|1528|2036|585|785|200|
|VS Code|0|63|0|14|14|

|目标文件|职责（实现的对象或操作）|范围|行数|复杂度|
|---|---|---|---:|---:|
|plugins/base/CommandCatalog.ts|提供内置命令的语法与帮助|插件|27|1|
|plugins/base/commands.ts|把内置 CLI 命令绑定到应用用例|插件|57|36|
|plugins/base/shapes.ts|注册六种基础图形与创建参数|插件|24|9|
|plugins/dir/DirectoryReader.ts|将目录枚举转换为目录项列表|插件|15|3|
|plugins/dir/index.ts|排序并输出当前目录|插件|26|14|
|plugins/shape-box/index.ts|复合图形模板、属性传播、读回和类型标签|插件|94|34|
|plugins/stats/index.ts|深度优先统计图形与容器|插件|33|9|
|plugins/tree-star/index.ts|比较保存点并向祖先传播修改标记|插件|40|16|
|src/application/EditorApi.ts|串行执行编辑、查询与文件操作|内核|139|60|
|src/application/EditorSession.ts|管理当前文档和默认保存路径|内核|16|5|
|src/application/commands/AddToCommand.ts|执行 AddTo 编辑并生成撤销反馈|内核|11|3|
|src/application/commands/BackCommand.ts|执行 Back 编辑并生成撤销反馈|内核|11|3|
|src/application/commands/CreateCommand.ts|执行 Create 编辑并生成撤销反馈|内核|14|4|
|src/application/commands/DeleteCommand.ts|执行 Delete 编辑并生成撤销反馈|内核|12|3|
|src/application/commands/EditCommand.ts|保存编辑前后快照并在失败时恢复|内核|50|13|
|src/application/commands/FrontCommand.ts|执行 Front 编辑并生成撤销反馈|内核|11|3|
|src/application/commands/GroupCommand.ts|执行 Group 编辑并生成撤销反馈|内核|11|4|
|src/application/commands/HistoryManager.ts|管理撤销栈、重做栈和 IO 屏障|内核|39|11|
|src/application/commands/MoveCommand.ts|执行 Move 编辑并生成撤销反馈|内核|11|3|
|src/application/commands/ScaleCommand.ts|执行 Scale 编辑并生成撤销反馈|内核|11|3|
|src/application/commands/SetCommand.ts|执行 Set 编辑并生成撤销反馈|内核|23|8|
|src/application/commands/UngroupCommand.ts|执行 Ungroup 编辑并生成撤销反馈|内核|11|3|
|src/application/ports/DocumentStore.ts|声明应用的文件读写端口|内核|4|0|
|src/application/ports/SvgCodec.ts|声明文档编解码端口|内核|7|0|
|src/application/types.ts|声明 API 结果和历史回执|内核|12|0|
|src/bootstrap/assembly.ts|按顺序静态装配可选插件|装配处|18|1|
|src/bootstrap/base.ts|创建默认编辑器和基础注册项|装配处|19|2|
|src/bootstrap/loader/PluginLoader.ts|发现插件、验证清单并提交注册|装配处|99|58|
|src/bootstrap/main.ts|解析启动选项并运行 REPL|装配处|14|7|
|src/cli/Arguments.ts|校验 CLI 参数个数和数值|内核|14|7|
|src/cli/CliError.ts|统一 CLI 输入错误|内核|3|1|
|src/cli/CommandDispatcher.ts|查找命令并执行|内核|26|10|
|src/cli/CreateArguments.ts|按图形 schema 解析创建参数|内核|29|14|
|src/cli/Repl.ts|逐行读取命令并输出结果|内核|18|7|
|src/cli/TerminalPresenter.ts|生成树、帮助和属性的终端文本|内核|41|29|
|src/cli/Tokenizer.ts|解析带引号的命令行|内核|27|14|
|src/domain/Circle.ts|维护 Circle 的几何属性、移动与缩放|内核|42|12|
|src/domain/EditorError.ts|携带稳定错误码和单行消息|内核|6|1|
|src/domain/Ellipse.ts|维护 Ellipse 的几何属性、移动与缩放|内核|47|13|
|src/domain/Group.ts|管理子节点和复合几何操作|内核|44|28|
|src/domain/Guard.ts|校验领域输入|内核|56|31|
|src/domain/Line.ts|维护 Line 的几何属性、移动与缩放|内核|50|12|
|src/domain/Rect.ts|维护 Rect 的几何属性、移动与缩放|内核|47|13|
|src/domain/Shape.ts|定义图形行为、样式与只读视图|内核|73|32|
|src/domain/ShapeFactory.ts|依据 provider 构造或还原图形|内核|54|21|
|src/domain/SvgDocument.ts|维护树结构、顺序与全局 ID 索引|内核|182|81|
|src/domain/SvgPresentation.ts|解析支持的 SVG 表现属性|内核|45|23|
|src/domain/SvgTransform.ts|组合与归一化几何变换|内核|36|16|
|src/domain/Text.ts|维护 Text 的几何属性、移动与缩放|内核|46|16|
|src/domain/types.ts|声明领域视图和创建参数|内核|29|0|
|src/extensions/Registry.ts|按类别索引并校验注册项|内核|44|21|
|src/extensions/builtin.ts|导出内置命令使用的 CLI 服务|内核|7|0|
|src/extensions/contracts.ts|定义扩展点、清单和激活上下文|内核|39|0|
|src/extensions/index.ts|公开插件 SDK|内核|15|0|
|src/infrastructure/LocalDocumentStore.ts|解析文件路径并原子替换文件|内核|27|6|
|src/infrastructure/XmlSvgCodec.ts|在 SVG XML 与文档模型之间转换|内核|130|61|
|vscode-extension/src/Outline.ts|将 XML 源码映射为带范围的树|VS Code|30|7|
|vscode-extension/src/extension.ts|向 VS Code 注册装饰和符号提供器|VS Code|33|7|
