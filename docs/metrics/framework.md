# 源码指标

按 Git 树统计生产 TypeScript 文件的物理行（含空行和注释）。复杂度为有函数体的函数数，加 if、三元、循环、case、catch、短路运算符的 AST 节点数。排除测试、依赖、生成文件。VS Code 单列。

|范围|基线行|目标行|基线复杂度|目标复杂度|复杂度增量|
|---|---:|---:|---:|---:|---:|
|内核|1518|1521|584|574|-10|
|装配处|10|134|1|68|67|
|插件|0|128|0|45|45|
|CLI 合计|1528|1783|585|687|102|
|VS Code|0|63|0|14|14|

|目标文件|职责（实现的对象或操作）|范围|行数|复杂度|
|---|---|---|---:|---:|
|plugins/base/CommandCatalog.ts|CommandCatalog|插件|27|1|
|plugins/base/commands.ts|BuiltinCommand、BuiltinCommands|插件|68|35|
|plugins/base/shapes.ts|BasicShapeProvider、registerShapes|插件|33|9|
|src/application/EditorApi.ts|EditorApi|内核|132|59|
|src/application/EditorSession.ts|EditorSession|内核|16|5|
|src/application/commands/AddToCommand.ts|AddToCommand|内核|11|3|
|src/application/commands/BackCommand.ts|BackCommand|内核|11|3|
|src/application/commands/CreateCommand.ts|CreateCommand|内核|14|4|
|src/application/commands/DeleteCommand.ts|DeleteCommand|内核|12|3|
|src/application/commands/EditCommand.ts|EditCommand|内核|50|13|
|src/application/commands/FrontCommand.ts|FrontCommand|内核|11|3|
|src/application/commands/GroupCommand.ts|GroupCommand|内核|11|4|
|src/application/commands/HistoryManager.ts|HistoryManager|内核|39|11|
|src/application/commands/MoveCommand.ts|MoveCommand|内核|11|3|
|src/application/commands/ScaleCommand.ts|ScaleCommand|内核|11|3|
|src/application/commands/SetCommand.ts|SetCommand|内核|23|8|
|src/application/commands/UngroupCommand.ts|UngroupCommand|内核|11|3|
|src/application/ports/DocumentStore.ts|DocumentStore|内核|4|0|
|src/application/ports/SvgCodec.ts|SvgCodec|内核|7|0|
|src/application/types.ts|HistoryView、Warning、ApiError、ApiResult、OperationResult、ChangeReceipt、HistoryReceipt、CommandHelp|内核|12|0|
|src/bootstrap/assembly.ts|installOptional|装配处|3|1|
|src/bootstrap/base.ts|baseFactory、createEditor|装配处|19|2|
|src/bootstrap/loader/PluginLoader.ts|Entry、object、validEntry、reason、PluginLoader|装配处|98|60|
|src/bootstrap/main.ts|组装并启动 CLI|装配处|14|5|
|src/cli/Arguments.ts|Arguments|内核|14|7|
|src/cli/CliError.ts|CliError|内核|3|1|
|src/cli/CommandDispatcher.ts|CommandDispatcher|内核|23|6|
|src/cli/CreateArguments.ts|CreateArguments|内核|29|14|
|src/cli/Repl.ts|Repl|内核|18|7|
|src/cli/TerminalPresenter.ts|TerminalPresenter|内核|41|29|
|src/cli/Tokenizer.ts|Token、Tokenizer|内核|27|14|
|src/domain/Circle.ts|Circle|内核|42|12|
|src/domain/EditorError.ts|EditorError|内核|6|1|
|src/domain/Ellipse.ts|Ellipse|内核|47|13|
|src/domain/Group.ts|Group|内核|43|27|
|src/domain/Guard.ts|Guard|内核|56|31|
|src/domain/Line.ts|Line|内核|50|12|
|src/domain/Rect.ts|Rect|内核|47|13|
|src/domain/Shape.ts|Shape|内核|72|31|
|src/domain/ShapeFactory.ts|ShapeFactory|内核|54|21|
|src/domain/SvgDocument.ts|Location、DocumentInfo、DocumentView、SvgDocument|内核|182|81|
|src/domain/SvgPresentation.ts|SvgPresentation|内核|45|23|
|src/domain/SvgTransform.ts|SvgTransform|内核|36|16|
|src/domain/Text.ts|Text|内核|46|16|
|src/domain/types.ts|Attributes、SvgNode、ShapeView、CreationSchema、CreateShapeInput|内核|28|0|
|src/extensions/Registry.ts|Registry|内核|19|7|
|src/extensions/contracts.ts|ShapeProvider、Command、QueryEditor、AttributeHandler、TreeRow、TreeDecorator、Contributions、Category、PluginContext、Plugin、Manifest|内核|39|0|
|src/extensions/index.ts|公开接口导出|内核|11|0|
|src/infrastructure/LocalDocumentStore.ts|LocalDocumentStore|内核|27|6|
|src/infrastructure/XmlSvgCodec.ts|XmlSvgCodec|内核|130|61|
|vscode-extension/src/Outline.ts|OutlineNode、Outline|VS Code|30|7|
|vscode-extension/src/extension.ts|SvgBadge、SvgSymbols、activate|VS Code|33|7|
