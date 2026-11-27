import { SaxesParser } from 'saxes';

export interface OutlineNode {
  name: string;
  start: number;
  nameEnd: number;
  end: number;
  children: OutlineNode[];
}

export class Outline {
  parse(xml: string): OutlineNode[] {
    const parser = new SaxesParser();
    const roots: OutlineNode[] = [], stack: OutlineNode[] = [];
    let start = 0;
    parser.on('opentagstart', () => { start = xml.lastIndexOf('<', parser.position - 1); });
    parser.on('opentag', tag => {
      const id = tag.attributes.id;
      const node: OutlineNode = {
        name: id ? tag.name + '#' + id : tag.name, start, nameEnd: start + 1 + tag.name.length,
        end: parser.position, children: []
      };
      (stack.at(-1)?.children ?? roots).push(node);
      stack.push(node);
    });
    parser.on('closetag', () => { stack.pop()!.end = parser.position; });
    try { parser.write(xml).close(); return roots; }
    catch { return []; } // Unsaved edits may temporarily split an opening or closing tag.
  }
}
