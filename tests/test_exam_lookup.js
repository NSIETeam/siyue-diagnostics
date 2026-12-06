'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {tokenize, matches} = require('../v2/exam-lookup.js');

const root = path.resolve(__dirname, '..');
const topics = new Map(require('../data/topics.json').map(topic => [topic.id, topic]));
const getTopic = id => topics.get(id);
const reads = [];
const context = {
  window: {}, document: {baseURI: 'https://exam.test/'}, URL, Intl,
  fetch: async url => {
    const file = new URL(url).pathname;
    reads.push(file);
    return {ok: true, json: async () => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'))};
  }
};
vm.runInNewContext(fs.readFileSync(path.join(root, 'assets/exam-evidence.js'), 'utf8'), context);

(async () => {
  const api = context.window.SiyueExamEvidence;
  const data = await api.examRows('./');
  assert.equal(data.unavailable, 0);
  assert.equal(new Set(data.rows.map(row => row.paper.id + '/' + row.number)).size, data.rows.length);
  assert.ok(data.rows.every(row => row.topics.every(id => getTopic(id))));
  assert.ok(data.rows.every(row => row.points / row.paper.total <= 1 && /^https?:\/\//.test(row.source.url)));
  const find = (query, subject = '', exam = '') => data.rows.filter(row => matches(row, tokenize(query), subject, exam, getTopic));
  const jinan = find('相反数 ２０２２ 第 １ 题', 'math', 'jinan');
  assert.equal(jinan.length, 1);
  assert.equal(jinan[0].points, 4);
  assert.equal(find('相反数 2022 1号', 'math', 'gaokao').length, 0);
  assert.equal(find('减数分裂 2022 1', 'biology', 'gaokao')[0].paper.id, 'gk-2022-stem-biology');
  assert.ok(find('并集 2020 新高考全国一卷 第1题', 'math', 'gaokao').length);
  assert.ok(find('').length > 12);
  assert.ok(find('第1题').every(row => row.number === '1'));
  await api.practiceSources({base:'./', subject:'math', topics:[{id:'cnm_006'}]});
  await api.examRows('./');
  assert.equal(reads.length, 3);
  console.log('exam-lookup pass');
})().catch(error => {console.error(error); process.exitCode = 1;});
