# SVG 文件标记与大纲

在此目录运行 `npm ci && npm run build && npm test`。用 VS Code 的命令行启动独立的扩展开发窗口：

```sh
code --extensionDevelopmentPath="$PWD" "$PWD/sample" "$PWD/sample/example.svg"
```

用文本编辑器打开 example.svg，展开 Explorer 的 Outline，点击 rect#start 应定位到第 3 行。修改 id 后可观察节点改名。删除结束标签时大纲暂时清空，补齐后恢复。文件装饰仅查询文件类型。

宿主拥有工作区、文件树、文档版本和导航。activate 注册两个 provider 并把可释放句柄交给 context。Explorer 请求 URI 的装饰；语言服务请求当前 TextDocument 的符号，宿主将层级和 Range 映射为可点击节点。装饰对象与文件数据组合，体现 Decorator 附加展示职责的意图；经典 Decorator 包装同接口组件并转发操作，VS Code 在这里通过独立的 provider 合并元数据。SvgBadge 同时是文件装饰的适配器。Explorer 按 FileDecorationProvider 接口传入 URI，SvgBadge 查询 workspace.fs.stat，将文件类型和扩展名映射为 FileDecoration 或空结果。Explorer 据此绘制标记。SvgSymbols 是另一个对象适配器，将 SAX 分析器产生的节点和 UTF-16 偏移转换成 DocumentSymbol 和 Range。

Phase 1 文档树可复用递归遍历思路，但它会分配 id、归一化属性并拒绝未知图形，也未保留源码范围。大纲直接解析当前文本，能展示匿名节点和编辑器内核不认识的元素。
