# SVG Editor · Lab1 Phase 1

TypeScript CLI SVG 编辑器第一版。实现六种基本图形、19 个命令、Command 快照撤销/重做，以及本地 SVG 读写。

## 运行

需要 Node.js 22 或更新版本。本机依赖已安装；在新的环境中先执行 `npm ci`。

```sh
npm run cli
```

看到 `svg>` 后可尝试：

```text
init 800 600
create g scene
create rect r1 30 40 120 60 #4a90d9 in scene
create text t1 45 75 "开始" in scene
move scene 50 0
undo
redo
tree
save demo.svg
```

`help` 显示命令和各类图形的参数。Ctrl-D 退出。把保存的 SVG 拖到浏览器中可以查看效果。

回放作业的两节点流程图，并生成当前目录下的 `flowchart.svg`：

```sh
npm run cli < examples/flowchart.commands
```

`examples/session.commands` 是作业第 6 节会话，包含两条用于展示错误处理的命令；它会生成 `demo.svg` 并读取 `examples/other.svg`。这两个根目录输出文件已加入 `.gitignore`。

## 验证与构建

```sh
npm run check
```

依次执行严格类型检查、自动化测试和构建。2026-10-16 在本机 Node.js v25.8.0 下，19 项测试通过；两个作业示例回放通过，生成的流程图已经过 macOS Quick Look 渲染检查。

构建后可以运行 `node dist/bootstrap/main.js`。也可以分别使用 `npm test`、`npm run typecheck` 和 `npm run build`。

## 当前边界

- 输入图形：`rect`、`circle`、`ellipse`、`line`、`text`、`g`。`box` 属下一阶段，当前返回未知图形类型。
- SVG 根需要正数 width/height（可带 px）；viewBox 可省略，或必须等于 `0 0 width height`。
- 支持图形几何字段及 `fill`、`stroke`、`stroke-width`；文本内容按 XML 子文本处理。暂不支持 `transform`、`style`、`font-size`、`text-anchor`、`path`、`tspan`、其他属性、DOCTYPE 或外部引用；遇到这些内容会拒绝整次读入，保留旧文档。
- 保存的是图形语义，格式、注释和原始 XML 排版不会保留。完整 SVG 标准兼容不属于这一版的能力。
- 成功 init/read/save/修改画布尺寸会清空旧历史并禁用 undo/redo；下一条成功编辑开始新历史。查询不改变历史。清空旧历史是本项目对作业歧义的明确选择。
- 每条编辑保存整份文档前后快照，优先保证恢复准确；尚未针对大型文档优化内存占用。

## 阅读代码

从 `src/bootstrap/main.ts` 的对象装配进入；跟踪一次移动可以依次阅读 `CommandDispatcher` → `EditorApi.moveShape` → `HistoryManager.execute` → `EditCommand.execute` / `MoveCommand.apply` → `SvgDocument.move` → `Circle.move` 或 `Group.move`。

- [架构、设计模式、AI 协作记录与一致性自查](doc/README.md)
- [应用 API 与错误约定](doc/API.md)
- [作业原文](phase_cli_1.md)

远程仓库：[SoftwareDesignLab](https://github.com/RESTITUTOR-ORBIS-AURELIANUS/SoftwareDesignLab)。代码和文档通过 Git 分阶段管理；`final` 标签将在最终版本确定后创建。
