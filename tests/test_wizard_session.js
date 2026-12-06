/* wizard-session 生产 API 回归：真实八上数据、限额续测、全选、先修与跳过。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const E = require('../diagnose/engine.js');
const W = require('../assets/wizard-session.js');
const root = path.join(__dirname, '..');
const topics = JSON.parse(fs.readFileSync(path.join(root, 'data/topics.json'), 'utf8'));
const deps = JSON.parse(fs.readFileSync(path.join(root, 'data/dependencies.json'), 'utf8'));
const questions = JSON.parse(fs.readFileSync(path.join(root, 'data/questions.json'), 'utf8'));
const graph = E.buildGraph(topics, deps, questions);
const eight = topics.filter(t => !t.external && E.subjectOf(t) === 'math' && E.parseChapter(t.chapter).volume === '八上').map(t => t.id);
assert.strictEqual(eight.length, 57, '真实八上数学应有 57 个可测目标');

function run(round, result) {
  while ((round.current = W.next(graph, round))) round.session = W.answer(graph, round, result, { pin: true, qid: round.current.question.id });
  return round;
}

// 10 题档位：目标/剩余互斥，第二轮累计作答且 rest 缩小。
let r1 = W.begin(graph, eight, { quota: '10', seed: 'session-test' });
assert.strictEqual(r1.roundTargets.length, 5);
run(r1, 'correct');
const c1 = W.coverage(r1);
assert(c1.direct.length >= r1.roundTargets.length);
assert.strictEqual(c1.rest.length + c1.unasked.length, 52);
let r2 = W.begin(graph, c1.rest, { quota: '10', prior: r1 });
run(r2, 'correct');
const c2 = W.coverage(r2);
assert(r2.session.answers.length > r1.session.answers.length, '续测应累计答题数');
assert(c2.rest.length < c1.rest.length, 'rest 应逐轮缩小');
assert.strictEqual(new Set(c2.direct).size, c2.direct.length);
assert.deepStrictEqual(r2.targets.filter(id => c2.rest.includes(id)), [], 'targets/rest 必须互斥');

// 全选必二：整册全部成为 roundTargets，并且每个目标都有 direct evidence。
const full = run(W.begin(graph, eight, { quota: 'full', seed: 'full-test' }), 'correct');
const fc = W.coverage(full);
assert.strictEqual(full.roundTargets.length, 57);
assert.strictEqual(fc.rest.length, 0);
assert.strictEqual(fc.pending.length, 0);
assert(eight.every(id => W.evidence(full.session, id).kind === 'mastered'));

// 跳过与全错：证据口径应区分 skipped / weak（而不是未答）。
const skipped = W.begin(graph, [eight[0]], { quota: '10', seed: 'skip-test' });
run(skipped, 'skip');
assert.strictEqual(W.evidence(skipped.session, eight[0]).kind, 'skipped');
const wrong = W.begin(graph, [eight[1]], { quota: '10', seed: 'wrong-test' });
run(wrong, 'wrong');
assert.strictEqual(W.evidence(wrong.session, eight[1]).kind, 'weak');

// Skip is neither a confirmation error nor evidence of unstable performance.
for (const [status, results, expected] of [
  ['weak', ['skip', 'wrong'], 'unconfirmed'],
  ['shaky', ['skip', 'correct'], 'unconfirmed'],
  ['weak', ['skip', 'wrong', 'wrong'], 'weak'],
  ['shaky', ['skip', 'wrong', 'correct'], 'shaky']
]) {
  const session = {
    attempts: { demo: results.map(result => ({result})) },
    status: { demo: {s:status, src:'direct'} }
  };
  assert.deepStrictEqual(W.evidence(session, 'demo'), {kind:expected, count:results.length});
}

// 先修推断：找一个八上目标拥有可测先修，答对目标后引擎产生 inferred；向导答案口径保持 direct 目标。
const withPrereq = eight.find(id => E.ancestors(graph, id).size && graph.prereqs[id].some(p => E.isTestable(graph, p.id)));
if (withPrereq) {
  const inferred = W.begin(graph, [withPrereq], { quota: '10', seed: 'ancestor-test' });
  run(inferred, 'correct');
  assert.strictEqual(W.evidence(inferred.session, withPrereq).kind, 'mastered');
  const anc = graph.prereqs[withPrereq].find(p => E.isTestable(graph, p.id));
  assert.notStrictEqual(W.evidence(inferred.session, anc.id).kind, 'mastered', '先修应保留推断/未测口径');
}

// 一次答错的先修点仍待确认，不应遮住已由两次作答证实的复习起点。
{
  const round = W.begin(graph, eight.slice(0, 5), {quota: '10', seed: 'confirmed-root'});
  const pattern = ['wrong', 'wrong', 'wrong', 'correct'];
  let n = 0;
  while ((round.current = W.next(graph, round))) {
    round.session = W.answer(graph, round, pattern[n++ % pattern.length], {pin: true, qid: round.current.question.id});
  }
  const weak = Object.keys(round.session.attempts).filter(id => W.evidence(round.session, id).kind === 'weak');
  assert.deepStrictEqual(W.weakRoots(graph, weak), ['cnm_110']);
  assert.strictEqual(W.evidence(round.session, 'cnm_p122').kind, 'unconfirmed');
}

console.log('test_wizard_session: ok');
