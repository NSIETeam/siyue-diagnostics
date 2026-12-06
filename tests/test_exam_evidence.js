'use strict';
const assert = require('node:assert/strict');
const {index, recurringPositions, sourceLink, categoryRows, observedRanges} = require('../assets/exam-evidence.js');

const paper = (id, year, extra = {}) => ({
  id, year, label: '济南数学', subject: 'math', total: 150, series: '济南中考数学',
  source: 'https://example.org/paper.pdf', ...extra
});
const item = (id, number, points, topics, source) => ({paper: id, number, points, topics, source});
const papers = [paper('a', 2022), paper('b', 2023), paper('c', 2024), paper('d', 2025)];
const math = index({papers, items: [
  item('a', 21, 8, ['one', 'two', 'one']),
  item('a', '21', 8, ['one']),
  item('b', '21', 10, ['one'], {url:'https://example.org/page.pdf#page=3', label: '第 3 页'}),
  item('c', '21', 10, ['one']),
  item('d', '20 (1)', 3, ['one']),
  item('d', 30, 160, ['one']),
  item('d', 31, null, ['one'])
]});
const english = index({papers: [paper('eng', 2023, {subject:'english', series:'英语甲卷'})], items: [
  item('eng', '35', 2.5, ['one'])
]});
const hit = value => ({status:'fulfilled', value});
const offline = {status:'rejected'};

assert.equal(math.byTopic.get('one').length, 4);
assert.equal(math.byTopic.get('two').length, 1);
assert.deepEqual(math.byTopic.get('one')[1].source, {url:'https://example.org/page.pdf#page=3', label:'第 3 页'});
assert.equal(sourceLink('javascript:alert(1)'), null);
assert.equal(sourceLink('//example.org'), null);
assert.equal(sourceLink('https://foo:bar@example.org'), null);
assert.equal(sourceLink('https://example.org/?x=1').url, 'https://example.org/?x=1');

const sample = categoryRows([hit(math), hit(english)], 'math', 'one');
assert.equal(sample.papers.length, 4);
assert.deepEqual(sample.rows.map(row => [row.number, row.points]), [['20 (1)',3], ['21',10], ['21',10], ['21',8]]);
assert.deepEqual(recurringPositions(sample.papers, sample.rows), [
  {name:'济南中考数学', number:'21', hits:3, count:4}
]);
assert.deepEqual(recurringPositions(sample.papers.slice(0, 2), sample.rows), []);
const sameYear = papers.slice(0,3).map(row => ({...row, year:2023}));
const sameYearRows = sample.rows.filter(row => row.number === '21').map(row => ({...row, paper:{...row.paper, year:2023}}));
assert.deepEqual(recurringPositions(sameYear, sameYearRows), []);
assert.deepEqual(recurringPositions(papers.map((row,i) => ({...row, series:String(i)})), sample.rows), []);
assert.deepEqual(recurringPositions([...papers, paper('e', 2026)], sample.rows), []);

const ranges = observedRanges([
  ...sample.rows,
  {paper:paper('mixed',2023,{total:120}),points:6},
  {paper:paper('unclassified',2021,{series:null}),points:20}
]);
assert.equal(ranges.length, 1);
assert.deepEqual([ranges[0].total, ranges[0].min, ranges[0].max], [150, 3, 10]);
assert.deepEqual(observedRanges([{paper:papers[0],points:3},{paper:papers[0],points:8}]), []);

const partial = categoryRows([offline, hit(english)], 'english', 'one');
assert.equal(partial.rows[0].points, 2.5);
assert.equal(partial.papers.length, 1);
assert.equal(partial.unavailable, 1);
assert.equal(categoryRows([hit(math), hit(math)], 'math', 'one').rows.length, 4);
assert.deepEqual(categoryRows([hit(english)], 'math', 'one'), {papers:[], rows:[], unavailable:0});
assert.throws(() => index({papers:[]}));
const catalog = new Map(require('../data/topics.json').map(topic => [topic.id, topic.subject || 'math']));
const publishedPapers = new Set();
for (const file of ['jinan', 'gaokao', 'gaokao-subjects']) {
  const published = require('../data/exam-evidence-' + file + '.json');
  const originals = new Map();
  const questions = new Set();
  for (const paper of published.papers) {
    assert.ok(!publishedPapers.has(paper.id), paper.id);
    assert.ok(Number.isInteger(paper.year) && paper.total > 0 && sourceLink(paper.source), paper.id);
    publishedPapers.add(paper.id);
    originals.set(paper.id, paper);
  }
  for (const row of published.items) {
    const paper = originals.get(row.paper);
    const id = row.paper + '/' + row.number;
    assert.ok(paper && row.number && !questions.has(id), id);
    questions.add(id);
    assert.ok(row.points > 0 && row.points <= paper.total, id);
    assert.ok(row.topics.length && row.topics.every(topic => catalog.get(topic) === paper.subject), id);
    if (row.source) assert.ok(sourceLink(row.source), id);
  }
}
async function testQuickReport() {
  const fs = require('node:fs');
  const vm = require('node:vm');
  class Element {
    constructor(tag) {
      this.tag = tag;
      this.children = [];
      this.isConnected = true;
    }
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = children; }
    setAttribute() {}
    addEventListener() {}
  }
  function find(element, predicate) {
    return [...(predicate(element) ? [element] : []), ...element.children.flatMap(child => find(child, predicate))];
  }
  const window = {};
  let fetches = 0;
  const data = {papers, items: [
    item('a', 21, 8, ['one', 'two']),
    item('d', 20, 12, ['one'], {url: 'https://example.org/page.pdf#page=4', label: '原卷第 4 页'})
  ]};
  vm.runInNewContext(fs.readFileSync(require.resolve('../assets/exam-evidence.js'), 'utf8'), {
    window, URL, URLSearchParams,
    document: {baseURI: 'https://example.org/diagnose/', createElement: tag => new Element(tag)},
    async fetch(url) {
      fetches++;
      if (url.includes('gaokao-subjects')) throw Error('offline');
      return {ok: true, json: async () => url.includes('jinan') ? data : {papers: [], items: []}};
    }
  });
  const parent = new Element('div');
  const context = {quick: true, subject: 'math', base: '../'};
  window.SiyueExamEvidence.report(parent, {...context, topics: []});
  assert.equal(fetches, 0);
  assert.equal(find(parent, el => el.textContent === '本次作答尚未识别出可对应真题的薄弱或待巩固知识点。').length, 1);
  window.SiyueExamEvidence.report(parent, {...context, topics: [
    {id: 'one', name: '知识点一'}, {id: 'two', name: '知识点二'}, {id: 'missing', name: '暂无样本'}
  ]});
  await new Promise(resolve => setImmediate(resolve));
  const topics = find(parent, el => el.className === 'exam-evidence-quick-topic');
  assert.equal(topics.length, 3);
  assert.deepEqual(topics.map(topic => topic.tag), ['div', 'details', 'details']);
  assert.ok(topics.slice(1).every(topic => !topic.open));
  assert.deepEqual(topics.slice(1).map(topic => topic.children[0].textContent), ['知识点二', '暂无样本']);
  const categories = find(topics[0], el => el.className === 'exam-evidence-category');
  const visibleList = categories[0].children.find(el => el.tag === 'ul');
  assert.deepEqual(find(visibleList, el => el.textContent).map(el => el.textContent), [
    '第 20 题', '2025 年 · 济南数学', '12 / 150 分 · 8%', '原卷第 4 页'
  ]);
  assert.equal(find(visibleList, el => el.tag === 'a')[0].href, 'https://example.org/page.pdf#page=4');
  const details = find(topics[0], el => el.tag === 'details');
  assert.equal(details.length, 1);
  assert.equal(find(details[0], el => el.textContent === '第 21 题').length, 1);
  assert.equal(find(topics[1], el => el.textContent === '第 21 题').length, 1);
  assert.equal(find(topics[2], el => el.tag === 'li').length, 0);
  assert.equal(find(topics[2], el => el.textContent === '已收录样卷暂无对应题目。').length, 1);
  assert.equal(find(topics[2], el => el.textContent === '部分资料未加载，暂无对应题目。').length, 1);
}

testQuickReport().then(() => console.log('exam-evidence pass')).catch(err => {
  console.error(err);
  process.exitCode = 1;
});
