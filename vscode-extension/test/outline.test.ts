import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Outline} from '../src/Outline';

test('nested XML, anonymous elements, namespaced tags and UTF-16 source ranges', () => {
  const xml = '<svg>\r\n<!-- 😀 <fake/> -->\r\n<g id="a"><x:text title="a>b">x</x:text></g></svg>';
  const root = new Outline().parse(xml)[0];
  const group = root.children[0], leaf = group.children[0];
  assert.deepEqual([root.name,group.name,leaf.name], ['svg','g#a','x:text']);
  assert.equal(xml.slice(group.start,group.end), '<g id="a"><x:text title="a>b">x</x:text></g>');
  assert.equal(xml.slice(leaf.start,leaf.nameEnd), '<x:text');
});

test('partial edits clear the outline and the next valid version replaces it', () => {
  const outline = new Outline();
  assert.equal(outline.parse('<svg><rect/></svg>')[0].children[0].name, 'rect');
  assert.deepEqual(outline.parse('<svg><rect id='), []);
  assert.equal(outline.parse('<svg><circle id="b"/></svg>')[0].children[0].name, 'circle#b');
});
