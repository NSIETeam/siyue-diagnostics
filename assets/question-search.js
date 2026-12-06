/* 顶栏与诊断共用原始题库。只有输入搜索词时才建立文本索引。 */
(function (root) {
  'use strict';
  const subjects = {cnm: 'math', cnc: 'chinese', cne: 'english', cnp: 'physics', cnk: 'chemistry',
    cnb: 'biology', cnh: 'history', cng: 'geography', cns: 'science', cnd: 'morality'};
  const url = typeof document === 'undefined' ? 'data/questions.json' :
    new URL('../data/questions.json', document.currentScript.src).href;
  let bankRequest;
  let index;
  let topics = [];

  function subjectOf(topicId) {
    return subjects[topicId.split('_')[0]] || 'math';
  }
  function normalize(value) {
    return String(value ?? '').replace(/²/g, '^2').replace(/³/g, '^3').normalize('NFKC')
      .toLowerCase().replace(/[×✕✖]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-')
      .replace(/([a-z0-9)])(?:的)?平方/g, '$1^2')
      .replace(/圆周率|(?<![a-z])pi(?=[a-z]?(?:[^a-z]|$))|(?<=[0-9])派|^派$|派(?=\s*[a-z0-9])/g, 'π')
      .replace(/根号(?:下)?|sqrt\s*/g, '√').replace(/√\(\s*([\d.]+|[a-z])\s*\)/g, '√$1')
      .replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
  }
  const compact = text => normalize(text).replace(/\s/g, '');
  function load(source = url) {
    if (!bankRequest) {
      bankRequest = fetch(source).then(response => {
        if (!response.ok) throw new Error('题库加载失败 ' + response.status);
        return response.json();
      }).then(rows => {
        if (!Array.isArray(rows)) throw new Error('题库格式有误');
        return rows;
      }).catch(error => { bankRequest = null; throw error; });
    }
    return bankRequest;
  }
  function setTopics(data) {
    topics = data;
    index = null;
  }
  function buildIndex(bank) {
    const rows = [];
    const seen = new Set();
    function add(question, isSample) {
      const prompt = compact(question.prompt);
      const key = question.topicId + '\n' + prompt;
      if (isSample && seen.has(key)) return;
      seen.add(key);
      rows.push({
        question, subject: question.subject || subjectOf(question.topicId), prompt,
        choices: (question.choices || []).map(c => compact(c.text)).join('\n')
      });
    }
    for (const q of bank) add(q, false);
    for (const topic of topics) {
      const sample = topic.diagnostic_question;
      if (sample?.question) add({id: topic.id + ':sample', topicId: topic.id,
        prompt: sample.question, answer: sample.answer, subject: topic.subject, type: 'sample'}, true);
    }
    return rows;
  }
  async function search(query, {subject, fullQuery, preferredSubject = subject, topicIds, allowedTopics, limit = 12, url: source} = {}) {
    const normalized = normalize(query);
    const terms = normalized.split(' ').filter(Boolean);
    const phrase = terms.join('');
    const literal = subject && phrase && fullQuery ? compact(fullQuery) : '';
    if (!phrase && !topicIds?.size && !subject) return [];
    const bank = await load(source);
    if (!index) index = buildIndex(bank);
    const hits = [];
    for (const row of index) {
      // “科学家……”也可能是语文题，完整题干匹配优先于从开头推断的学科。
      const literalHit = literal && row.prompt.includes(literal);
      if (subject && row.subject !== subject && !literalHit) continue;
      const q = row.question;
      if (allowedTopics && !allowedTopics.has(q.topicId)) continue;
      let rank;
      if (literalHit) rank = row.prompt === literal ? -2 : 2;
      else if (q.id === normalized) rank = 0;
      else if (row.prompt === phrase) rank = 1;
      else if (q.topicId === normalized || (phrase && q.id.startsWith(normalized))) rank = 2;
      else if (phrase && row.prompt.includes(phrase)) rank = 3;
      else if (terms.length > 1 && terms.every(word => row.prompt.includes(word))) rank = 4;
      else if (phrase && row.choices.includes(phrase)) rank = 5;
      else if (topicIds?.has(q.topicId) || (!phrase && subject && !topicIds?.size)) rank = 6;
      else continue;
      hits.push({row, rank: rank * 2 + Number(row.subject !== preferredSubject)});
    }
    hits.sort((a, b) => a.rank - b.rank);
    return hits.slice(0, limit).map(hit => hit.row.question);
  }
  root.SiyueQuestionSearch = { load, search, setTopics, normalize, subjectOf };
})(typeof window !== 'undefined' ? window : globalThis);
