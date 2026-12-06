'use strict';
const assert = require('node:assert/strict');
const {discover} = require('../assets/search-actions.js');

const links = [{textContent: '开始诊断', href: 'http://localhost/subsite/?subject=english'}];
function control(textContent, shown = true) {
  return { textContent, getClientRects: () => shown ? [{}] : [] };
}
let expanded = true;
const nodes = {
  'side-collapse': {...control('收起目录'), getAttribute: () => String(expanded)},
  'list-toggle': control('知识点目录', false),
  'btn-zoom-in': control('放大'), cy: control('')
};
const buttons = [];
const doc = {
  querySelectorAll: s => s === '.last-card button' ? buttons : links,
  querySelector: () => null, getElementById: id => nodes[id]
};
assert.equal(discover('首页', doc)[0].href, links[0].href);
assert.equal(discover('折叠目录', doc)[0].node, nodes['side-collapse']);
assert.equal(discover('展开目录', doc).length, 0);
expanded = false;
assert.equal(discover('展开目录', doc)[0].node, nodes['side-collapse']);
assert.equal(discover('放大', doc)[0].node, nodes['btn-zoom-in']);
assert.equal(discover('继续答题', doc).length, 0);
buttons.push(control('继续本次答题'));
assert.equal(discover('继续答题', doc)[0].node, buttons[0]);
console.log('search actions: passed');
