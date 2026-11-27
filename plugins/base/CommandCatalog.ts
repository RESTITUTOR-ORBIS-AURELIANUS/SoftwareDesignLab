import type { CommandHelp } from '../../src/extensions/builtin.js';

export class CommandCatalog {
  static list(): CommandHelp[] {
    return [
      { name: 'init', syntax: 'init [w] [h]', description: '新建画布，默认 800x600' },
      { name: 'read', syntax: 'read <file.svg>', description: '读取 SVG，缺失 id 自动补全' },
      { name: 'save', syntax: 'save [file.svg]', description: '保存 SVG，默认使用读入路径；新建文档使用首次保存路径' },
      { name: 'canvas', syntax: 'canvas [w h]', description: '查看或修改画布尺寸' },
      { name: 'create', syntax: 'create <type> <id> [params…] [in <containerId>]', description: '创建 rect/circle/ellipse/line/text/g' },
      { name: 'delete', syntax: 'delete <id>', description: '删除图形及子孙' },
      { name: 'move', syntax: 'move <id> <dx> <dy>', description: '增量移动图形或容器' },
      { name: 'scale', syntax: 'scale <id> <factor>', description: '按原点等比缩放几何位置与尺寸' },
      { name: 'set', syntax: 'set <id> <attr> <value>', description: '设置白名单属性' },
      { name: 'group', syntax: 'group <newGid> <id1> <id2>…', description: '将已有图形收入新组' },
      { name: 'ungroup', syntax: 'ungroup <gid>', description: '解散非根级容器' },
      { name: 'addto', syntax: 'addto <gid> <id>', description: '移入已有容器末尾' },
      { name: 'front', syntax: 'front <id>', description: '移到同级最前景' },
      { name: 'back', syntax: 'back <id>', description: '移到同级最后景' },
      { name: 'tree', syntax: 'tree [id]', description: '显示带属性的结构树' },
      { name: 'show', syntax: 'show <id>', description: '显示图形自身属性和父级' },
      { name: 'help', syntax: 'help', description: '显示命令帮助；Ctrl-D 退出' },
      { name: 'undo', syntax: 'undo', description: '撤销上次编辑' },
      { name: 'redo', syntax: 'redo', description: '重做撤销的编辑' },
    ];
  }
}
