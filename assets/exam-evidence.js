(function (win) {
  'use strict';

  const categories = [
    {files: ['jinan'], label: '济南中考'},
    {files: ['gaokao', 'gaokao-subjects'], label: '全国高考'}
  ];
  const cache = new Map();
  const percent = new Intl.NumberFormat('zh-CN', {style: 'percent', maximumFractionDigits: 2});

  function sourceLink(value) {
    const url = typeof value === 'string' ? value : value?.url;
    if (typeof url !== 'string') return null;
    try {
      const parsed = new URL(url);
      if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) return null;
      return {url: parsed.href, label: typeof value?.label === 'string' ? value.label : '查看来源'};
    } catch {
      return null;
    }
  }

  function index(data) {
    if (!Array.isArray(data?.papers) || !Array.isArray(data?.items)) throw new Error('真题资料格式无效');
    const papers = new Map();
    const papersBySubject = new Map();
    for (const paper of data.papers) {
      if (!paper || typeof paper.id !== 'string' || typeof paper.subject !== 'string' ||
          typeof paper.label !== 'string' || !Number.isInteger(paper.year) ||
          !Number.isFinite(paper.total) || paper.total <= 0 || papers.has(paper.id)) continue;
      papers.set(paper.id, paper);
      if (!papersBySubject.has(paper.subject)) papersBySubject.set(paper.subject, []);
      papersBySubject.get(paper.subject).push(paper);
    }
    const byTopic = new Map();
    const questions = new Map();
    const seen = new Set();
    for (const item of data.items) {
      if (!item) continue;
      const paper = papers.get(item.paper);
      const number = typeof item.number === 'string' ? item.number.trim() : String(item.number ?? '');
      const source = sourceLink(item.source) || sourceLink(paper?.source);
      if (!paper || !number || !Number.isFinite(item.points) || item.points <= 0 ||
          item.points > paper.total || !source || !Array.isArray(item.topics)) continue;
      const position = JSON.stringify([paper.id, number]);
      if (!questions.has(position)) questions.set(position, {paper, number, points: item.points, kind: item.kind, source, topics: new Set()});
      for (const id of item.topics) {
        if (typeof id !== 'string') continue;
        questions.get(position).topics.add(id);
        const key = JSON.stringify([paper.id, number, id]);
        if (seen.has(key)) continue;
        seen.add(key);
        if (!byTopic.has(id)) byTopic.set(id, []);
        byTopic.get(id).push({paper, number, points: item.points, kind: item.kind, source});
      }
    }
    return {papersBySubject, byTopic, questions};
  }

  function compareRows(a, b) {
    return b.paper.year - a.paper.year || a.paper.label.localeCompare(b.paper.label, 'zh-CN') ||
      a.number.localeCompare(b.number, 'zh-CN', {numeric: true});
  }

  function load(base, category) {
    const url = new URL(base + 'data/exam-evidence-' + category + '.json', document.baseURI).href;
    if (!cache.has(url)) {
      cache.set(url, fetch(url).then(response => {
        if (!response.ok) throw new Error('真题资料加载失败');
        return response.json();
      }).then(index).catch(err => {
        cache.delete(url);
        throw err;
      }));
    }
    return cache.get(url);
  }

  function recurringPositions(papers, rows) {
    const series = new Map();
    for (const paper of papers) {
      if (typeof paper.series !== 'string' || !paper.series.trim()) continue;
      if (!series.has(paper.series)) series.set(paper.series, []);
      series.get(paper.series).push(paper);
    }
    const results = [];
    for (const [name, sample] of series) {
      if (sample.length < 3) continue;
      const ids = new Set(sample.map(paper => paper.id));
      const byNumber = new Map();
      for (const {paper, number} of rows) {
        if (!ids.has(paper.id)) continue;
        if (!byNumber.has(number)) byNumber.set(number, new Map());
        byNumber.get(number).set(paper.id, paper.year);
      }
      const recurring = [...byNumber].filter(([, hits]) =>
        new Set(hits.values()).size >= 3 && hits.size * 3 >= sample.length * 2
      );
      if (recurring.length === 1) {
        const [number, hits] = recurring[0];
        results.push({name, number, hits: hits.size, count: sample.length});
      }
    }
    return results;
  }

  function observedRanges(rows) {
    const groups = new Map();
    for (const {paper, points} of rows) {
      const series = typeof paper.series === 'string' ? paper.series.trim() : '';
      if (!series) continue;
      const key = JSON.stringify([series, paper.total]);
      if (!groups.has(key)) groups.set(key, {series, total: paper.total, min: points, max: points, papers: new Set()});
      const group = groups.get(key);
      group.papers.add(paper.id);
      group.min = Math.min(group.min, points);
      group.max = Math.max(group.max, points);
    }
    return [...groups.values()].filter(group => group.papers.size > 1);
  }

  function node(tag, value, cls) {
    const el = document.createElement(tag);
    if (value != null) el.textContent = value;
    if (cls) el.className = cls;
    return el;
  }

  function categoryRows(results, subject, id) {
    const papers = new Map();
    const rows = new Map();
    let unavailable = 0;
    for (const result of results) {
      if (result.status === 'rejected') {
        unavailable++;
        continue;
      }
      for (const paper of result.value.papersBySubject.get(subject) || []) papers.set(paper.id, paper);
      for (const row of result.value.byTopic.get(id) || []) {
        if (row.paper.subject === subject) rows.set(JSON.stringify([row.paper.id, row.number]), row);
      }
    }
    return {papers: [...papers.values()], rows: [...rows.values()].sort(compareRows), unavailable};
  }

  function renderRows(rows, quick = false) {
    const list = node('ul', null, 'exam-evidence-rows');
    for (const {paper, number, points, kind, source} of rows) {
      const item = node('li');
      const label = paper.label.includes(String(paper.year)) ? paper.label : paper.year + ' 年 · ' + paper.label;
      const position = node('strong', '第 ' + number + ' 题' +
        (!quick && typeof kind === 'string' && kind ? ' · ' + kind : ''));
      const paperLabel = node('span', label);
      const share = percent.format(points / paper.total);
      if (quick) {
        item.append(position, paperLabel, node('span', points + ' / ' + paper.total + ' 分 · ' + share, 'exam-evidence-score'));
      } else {
        item.append(paperLabel, position, node('span', '整题 ' + points + ' 分 / 全卷 ' + paper.total + ' 分 · ' + share));
      }
      const link = node('a', quick && source.label === '查看来源' ? '原题来源' : source.label);
      link.href = source.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.setAttribute('aria-label', link.textContent + '（' + paper.label + '第 ' + number + ' 题）');
      item.append(link);
      list.append(item);
    }
    return list;
  }

  function appendSampleRanges(group, papers, rows, unavailable) {
    for (const {name, number, hits, count} of (unavailable ? [] : recurringPositions(papers, rows))) {
      group.append(node('p', name + '样本中较常见于第 ' + number + ' 题（' + hits + ' / ' + count + ' 份卷，覆盖至少 3 个年份）。'));
    }
    for (const {series, total, min, max} of observedRanges(rows)) {
      const scores = min === max ? String(min) : min + '–' + max;
      const first = percent.format(min / total);
      const share = min === max ? first : first + '–' + percent.format(max / total);
      group.append(node('p', series + '（满分 ' + total + ' 分）已收录题目中，单题 ' + scores + ' 分，占全卷 ' + share + '。'));
    }
  }

  function renderQuickCategory(category, results, subject, id) {
    const group = node('div', null, 'exam-evidence-category');
    group.append(node('h4', category.label));
    const {papers, rows, unavailable} = categoryRows(results, subject, id);
    if (!rows.length) {
      const message = unavailable === results.length ? '真题资料暂未加载。'
        : unavailable ? '部分资料未加载，暂无对应题目。'
        : papers.length ? '已收录样卷暂无对应题目。'
        : '暂未收录本学科样卷。';
      group.append(node('p', message));
      return group;
    }
    const [latest, ...remaining] = rows;
    group.append(renderRows([latest], true));
    if (unavailable) group.append(node('p', '部分真题资料暂未加载。'));
    if (remaining.length) {
      const details = node('details', null, 'exam-evidence-details');
      details.append(node('summary', '其余 ' + remaining.length + ' 道真题'));
      appendSampleRanges(details, papers, rows, unavailable);
      details.append(renderRows(remaining, true));
      group.append(details);
    }
    return group;
  }

  function renderCategory(category, results, subject, id) {
    const group = node('div', null, 'exam-evidence-category');
    group.append(node('strong', category.label));
    const {papers, rows, unavailable} = categoryRows(results, subject, id);
    if (unavailable === results.length) {
      group.append(node('p', '真题资料暂未加载。'));
      return group;
    }
    if (unavailable) group.append(node('p', '部分真题资料暂未加载，以下仅显示已加载样本。'));
    if (!rows.length) {
      group.append(node('p', papers.length
        ? '本学科已收录 ' + papers.length + ' 份样卷，暂未收录对应题目。'
        : '暂未收录本学科的样卷与题目。'));
      return group;
    }
    const matched = new Set(rows.map(row => row.paper.id)).size;
    group.append(node('p', '已收录 ' + matched + ' 份卷中的 ' + rows.length + ' 道对应题 · 本学科共收录 ' + papers.length + ' 份样卷'));
    appendSampleRanges(group, papers, rows, unavailable);
    const list = renderRows(rows);
    if (rows.length > 3) {
      const details = node('details', null, 'exam-evidence-details');
      details.append(node('summary', '查看全部 ' + rows.length + ' 道真题及来源'), list);
      group.append(details);
    } else {
      group.append(list);
    }
    return group;
  }

  function mount(container, {topics, subject, base, lazy = false, quick = false}) {
    const body = node('div', null, quick ? 'exam-evidence-content exam-evidence-quick' : 'exam-evidence-content');
    container.append(body);
    if (!topics.length) {
      body.append(node('p', quick ? '本次作答尚未识别出可对应真题的薄弱或待巩固知识点。' : '本次没有需要对应真题的薄弱或不稳知识点。'));
      return;
    }
    const status = node('div');
    status.setAttribute('role', 'status');
    body.append(status);
    function render() {
      status.textContent = '正在读取真题资料…';
      Promise.all(categories.map(category => Promise.allSettled(category.files.map(file => load(base, file))))).then(results => {
        if (!container.isConnected) return;
        status.replaceChildren();
        if (results.flat().some(result => result.status === 'rejected')) {
          const retry = node('button', '重新加载真题资料');
          retry.type = 'button';
          retry.addEventListener('click', render);
          status.append(retry);
        }
        const note = node('p', quick ? '占比按整题分值计算，多个考点不可相加。' : '卷面占比按含该考点的整题分值计算。同一道综合题可对应多个考点，各考点的分值和占比不能相加。当前样本仅包含已收录的试卷与题目，其他试卷或题目仍可能考查该知识点。', 'exam-evidence-note');
        const entries = topics.map((topic, i) => {
          const renderGroup = quick ? renderQuickCategory : renderCategory;
          const groups = categories.map((category, j) => renderGroup(category, results[j], subject, topic.id));
          if (quick) {
            const entry = node(i === 0 ? 'div' : 'details', null, 'exam-evidence-quick-topic');
            const columns = node('div', null, 'exam-evidence-quick-categories');
            columns.append(...groups);
            entry.append(node(i === 0 ? 'h3' : 'summary', topic.name || topic.id), columns);
            return entry;
          }
          if (results.some(files => files.some(file => file.status === 'fulfilled' &&
              file.value.byTopic.get(topic.id)?.some(row => row.paper.subject === subject)))) {
            const link = node('a', '在真题库中查看同考点题目');
            link.href = base + 'v2/?' + new URLSearchParams({exam: topic.name || topic.id, examSubject: subject});
            groups.push(link);
          }
          if (topics.length === 1) return lazy ? groups : [node('h3', topic.name), ...groups];
          const entry = node('details', null, 'exam-evidence-topic');
          entry.open = i === 0;
          entry.append(node('summary', topic.name), ...groups);
          return entry;
        }).flat();
        body.replaceChildren(status, ...entries, note);
      });
    }
    if (lazy && !container.open) {
      function onToggle() {
        if (!container.open) return;
        container.removeEventListener('toggle', onToggle);
        render();
      }
      container.addEventListener('toggle', onToggle);
    } else {
      render();
    }
  }

  function report(parent, context) {
    const block = node('section', null, 'exam-evidence');
    block.append(node('h2', '济南中考与全国高考真题'));
    parent.append(block);
    mount(block, context);
  }

  async function practiceSources({topics, subject, base}) {
    const results = await Promise.allSettled(categories.flatMap(category => category.files.map(file => load(base, file))));
    return {
      byTopic: new Map(topics.map(topic => [topic.id, categoryRows(results, subject, topic.id).rows])),
      unavailable: results.filter(result => result.status === 'rejected').length
    };
  }

  async function examRows(base) {
    const files = categories.flatMap(category => category.files);
    const results = await Promise.allSettled(files.map(file => load(base, file)));
    const rows = new Map();
    results.forEach((result, i) => {
      if (result.status === 'rejected') return;
      const exam = files[i] === 'jinan' ? 'jinan' : 'gaokao';
      for (const [position, row] of result.value.questions) {
        const known = rows.get(position);
        if (known) {
          known.topics = [...new Set([...known.topics, ...row.topics])];
        } else {
          rows.set(position, {...row, paper: {...row.paper}, source: {...row.source}, topics: [...row.topics], exam});
        }
      }
    });
    return {rows: [...rows.values()].sort(compareRows), unavailable: results.filter(result => result.status === 'rejected').length};
  }

  win.SiyueExamEvidence = {mount, report, practiceSources, examRows};
  if (win.document) {
    const detail = document.querySelector('[data-exam-evidence-topic]');
    if (detail) mount(detail, {topics: [{id: detail.dataset.examEvidenceTopic}], subject: detail.dataset.examEvidenceSubject, base: '../', lazy: true});
  }
  if (typeof module === 'object' && module.exports) module.exports = {index, recurringPositions, sourceLink, categoryRows, observedRanges};
})(typeof window === 'undefined' ? {} : window);
