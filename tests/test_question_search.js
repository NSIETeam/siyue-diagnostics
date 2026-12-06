'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('assets/question-search.js', 'utf8');
const questions = JSON.parse(fs.readFileSync('data/questions.json', 'utf8'));
const topics = JSON.parse(fs.readFileSync('data/topics.json', 'utf8'));
const byId = new Map(questions.map(q => [q.id, q]));
const sample = topics.find(t => t.id === 'cnm_221').diagnostic_question;
const repeated = topics.find(t => t.id === 'cnm_p001').diagnostic_question;

function createSearch(fetch) {
  const context = {globalThis: {}, fetch};
  vm.runInNewContext(source, context);
  return context.globalThis.SiyueQuestionSearch;
}
async function checkSamples(api) {
  const included = await api.search(sample.question);
  assert.equal(included[0].id, 'cnm_221:sample');
  assert.equal(included[0].answer, sample.answer);
  const duplicate = await api.search(repeated.question, {limit: 100});
  assert.equal(duplicate.filter(q => q.topicId === 'cnm_p001' && q.prompt === repeated.question).length, 1);
  assert(!duplicate.some(q => q.id === 'cnm_p001:sample'));
}

(async () => {
  let attempts = 0;
  const api = createSearch(async () => {
    if (++attempts === 1) throw Error('offline');
    return { ok: true, json: async () => questions };
  });
  api.setTopics(topics);
  await assert.rejects(api.load());
  const pending = api.load();
  assert.equal(api.load(), pending);
  assert.equal(await pending, questions);
  assert.equal(attempts, 2);
  await checkSamples(api);
  for (const prefix of ['cnm', 'cne', 'cnp', 'cnc', 'cns', 'cnd', 'cnh', 'cng', 'cnb', 'cnk']) {
    const {id} = questions.find(q => q.id.startsWith(prefix + '_'));
    assert.equal((await api.search(id.toUpperCase()))[0].id, id);
  }
  for (const [term, token] of [['x^2', 'x²'], ['2 pi r', '2πr'], ['sqrt2', '√2'], ['根号2', '√2']]) {
    assert((await api.search(term)).some(q => q.prompt.includes(token)), term);
  }
  assert((await api.search('光 合作 用')).some(q => q.id === 'cnb_j004_q4'));
  assert.equal((await api.search('', {topicIds: new Set(['cnb_j004'])}))[0].topicId, 'cnb_j004');
  const {prompt} = byId.get('cnc_p245_q1');
  assert.equal((await api.search(prompt.slice(2), {subject: 'science', fullQuery: prompt}))[0].id, 'cnc_p245_q1');
  const englishChoice = questions.find(q => q.id.startsWith('cne_') && q.choices?.some(c => c.text.length > 20 && !q.prompt.includes(c.text)));
  const option = englishChoice.choices.find(c => c.text.length > 20 && !englishChoice.prompt.includes(c.text));
  assert((await api.search(option.text, {subject: 'english', limit: 200})).some(q => q.id === englishChoice.id));
  const reverse = createSearch(async () => ({ok: true, json: async () => questions}));
  await reverse.load();
  await reverse.search(sample.question);
  reverse.setTopics(topics);
  await checkSamples(reverse);
  console.log('question search: real bank, samples, subjects, choices, symbols and retry passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
