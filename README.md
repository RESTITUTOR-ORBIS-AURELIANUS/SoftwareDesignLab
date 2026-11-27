# SVG 编辑器 · Lab 1 Phase 2

TypeScript 命令行 SVG 编辑器和 VS Code 扩展。CLI 在 Phase 1 的六种图形、19 条命令和快照撤销机制上增加了复合图形 `box`、查询命令 `stats` / `dir` 和结构树标签。VS Code 扩展为 SVG 文件添加 `[]` 标记，并提供可点击的原生大纲。

## 运行 CLI

使用 Node.js 22.12 或更高版本。在仓库根目录运行以下命令。

```sh
npm ci
npm run cli
```

输入以下命令可以观察复合图形、撤销与保存点。

```text
init
create box n1 120 100 160 60 "开始"
stats
save demo.svg
set n1 label "处理数据"
tree
undo
tree
```

默认通过代码装配全部插件。`npm run cli -- --config plugins.config.json` 使用配置文件装配同一组插件，`npm run cli -- --base` 启用 Phase 1 基础能力。`help` 显示当前可用命令和创建参数，Ctrl-D 退出。构建后也可运行 `node dist/bootstrap/main.js`。

## 验证

```sh
npm run check
npm run verify:sessions
npm --prefix vscode-extension ci
npm --prefix vscode-extension run build
npm --prefix vscode-extension test
```

会话验证需要 Git 历史中的本地 `final` 标签。脚本会在临时目录运行该版本与当前 CLI，比较输出和保存的文件。VS Code 扩展需要单独启动开发宿主，步骤见扩展说明。

- [Phase 2 报告、架构图、设计决策与验收记录](doc/README.md)
- [VS Code 扩展启动步骤及样例](vscode-extension/README.md)
- [可回放会话和预期输出](doc/transcript/)
- [基于 Git 的源码与复杂度统计](docs/metrics/phase2.md)
- [Phase 1 项目报告](doc/phase1.md) · [Phase 1 应用 API](doc/API.md)
- [Phase 2 要求](phase_cli_2.md) · [Phase 1 要求](phase_cli_1.md)
