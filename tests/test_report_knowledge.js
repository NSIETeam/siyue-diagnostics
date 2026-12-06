const assert = require('node:assert/strict');

global.window = {};
require('../assets/report-knowledge.js');
const { classify } = window.SiyueReportKnowledge;

function check(record, expectedStates) {
  const { states, buckets } = classify(record);
  assert.deepEqual({ ...states }, expectedStates);
  const entries = Object.entries(buckets).flatMap(([state, ids]) => ids.map(id => [id, state]));
  assert.equal(entries.length, new Set(entries.map(([id]) => id)).size, 'Each topic must belong to one bucket');
  assert.deepEqual(Object.fromEntries(entries), expectedStates);
}

// Saved wizard classifications already represent direct evidence.
check({
  key: 'wizard|legacy',
  weak: ['weak'],
  shaky: ['shaky'],
  mastered: ['mastered']
}, { weak: 'weak', shaky: 'shaky', mastered: 'mastered' });

// Older advanced reports can combine direct and inferred mastery.
check({
  key: 'math|legacy|with-items',
  mastered: ['direct', 'inferred'],
  items: [{ topicId: 'direct', result: 'correct' }]
}, { direct: 'mastered', inferred: 'inferredMastered' });

check({
  key: 'math|legacy|no-items',
  mastered: ['historic']
}, { historic: 'historicMastered' });

// New advanced reports identify inferred points separately.
check({
  key: 'math|new|explicit-inference',
  mastered: ['direct', 'overlap'],
  inferredMastered: ['inferred', 'overlap']
}, { direct: 'mastered', inferred: 'inferredMastered', overlap: 'inferredMastered' });

check({
  key: 'math|new|no-inference',
  mastered: ['direct'],
  inferredMastered: []
}, { direct: 'mastered' });

check({
  key: 'math|new|mixed-evidence',
  weak: ['only-skip', 'mixed', 'pending', 'retest'],
  shaky: ['unstable', 'also-pending'],
  skipped: ['explicit-skip', 'retest'],
  unconfirmed: ['pending', 'also-pending', 'explicit-skip'],
  needsRetest: ['retest'],
  targets: ['untested-target'],
  items: [
    { topicId: 'only-skip', result: 'skip' },
    { topicId: 'mixed', result: 'skip' },
    { topicId: 'mixed', result: 'wrong' },
    { topicId: 'unclassified', result: 'wrong' }
  ]
}, {
  'only-skip': 'skipped',
  mixed: 'unconfirmed',
  pending: 'unconfirmed',
  retest: 'needsRetest',
  unstable: 'shaky',
  'also-pending': 'unconfirmed',
  'explicit-skip': 'skipped',
  unclassified: 'unconfirmed'
});

check({
  key: 'wizard|legacy|mixed-with-skips',
  weak: ['two-wrongs'],
  shaky: ['skip-and-correct', 'wrong-and-correct'],
  mastered: ['premature-mastery'],
  items: [
    ...['skip', 'wrong', 'wrong'].map(result => ({topicId: 'two-wrongs', result})),
    ...['skip', 'correct'].map(result => ({topicId: 'skip-and-correct', result})),
    ...['skip', 'wrong', 'correct'].map(result => ({topicId: 'wrong-and-correct', result})),
    ...['skip', 'correct'].map(result => ({topicId: 'premature-mastery', result}))
  ]
}, {
  'two-wrongs': 'weak',
  'skip-and-correct': 'unconfirmed',
  'wrong-and-correct': 'shaky',
  'premature-mastery': 'unconfirmed'
});

console.log('report knowledge classification tests passed');
