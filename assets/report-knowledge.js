(function (win) {
  'use strict';

  const labels = {
    weak: '已测未掌握',
    shaky: '待巩固',
    mastered: '已掌握',
    skipped: '仅跳过',
    unconfirmed: '待确认',
    needsRetest: '需重测',
    inferredMastered: '推断掌握',
    historicMastered: '历史掌握待核实'
  };
  const assessed = ['weak', 'shaky', 'mastered'];
  const pending = ['skipped', 'unconfirmed', 'needsRetest', 'inferredMastered', 'historicMastered'];

  function classify(record) {
    const states = Object.create(null);
    const evidence = new Map();
    for (const {topicId, result} of record.items || []) {
      if (!topicId || !['correct', 'wrong', 'skip'].includes(result)) continue;
      if (!evidence.has(topicId)) evidence.set(topicId, {correct: 0, wrong: 0, skip: 0});
      evidence.get(topicId)[result]++;
    }

    const wizard = (record.key || '').startsWith('wizard|');
    const explicitInference = Array.isArray(record.inferredMastered);
    for (const id of record.mastered || []) {
      if (wizard || explicitInference || evidence.get(id)?.correct) states[id] = 'mastered';
      else states[id] = Array.isArray(record.items) ? 'inferredMastered' : 'historicMastered';
    }
    for (const state of ['inferredMastered', 'shaky', 'weak', 'unconfirmed']) {
      for (const id of record[state] || []) states[id] = state;
    }
    for (const id of record.skipped || []) states[id] = 'skipped';
    for (const [id, {correct, wrong, skip}] of evidence) {
      const state = states[id];
      if (!correct && !wrong) states[id] = 'skipped';
      else if (!state || state === 'skipped' || (skip && (
        correct + wrong < 2 ||
        state === 'weak' && wrong < 2 ||
        state === 'shaky' && (!wrong || !correct) ||
        state === 'mastered' && correct < 2
      ))) states[id] = 'unconfirmed';
    }
    for (const id of record.needsRetest || []) states[id] = 'needsRetest';

    const buckets = Object.fromEntries(Object.keys(labels).map(state => [state, []]));
    for (const [id, state] of Object.entries(states)) buckets[state].push(id);
    return {states, buckets};
  }

  function node(tag, value, className) {
    const item = document.createElement(tag);
    if (value != null) item.textContent = value;
    if (className) item.className = className;
    return item;
  }

  function render({record, byId, edges, base}) {
    const {states, buckets} = classify(record);
    const section = node('section', null, 'report-knowledge');
    const name = id => byId[id]?.name || id;
    const reportFragment = 'report=' + encodeURIComponent(JSON.stringify(states)) + '#';
    function topicUrl(id) {
      return base + 'explore/?subject=' + encodeURIComponent(record.subject || 'math') + '#' + reportFragment + encodeURIComponent(id);
    }
    function link(id) {
      const item = node('a', name(id));
      item.href = topicUrl(id);
      return item;
    }
    function badge(state) {
      return node('span', labels[state] || '本次无作答结论', 'report-knowledge-badge ' + (state || 'unknown'));
    }
    const body = node('div', null, 'report-knowledge-body');
    const overview = node('div', null, 'report-knowledge-overview');
    overview.append(node('h2', '知识点掌握情况'));
    body.append(overview);
    section.append(body);
    const ids = assessed.flatMap(state => buckets[state]);
    if (!ids.length) overview.append(node('p', '本次作答证据不足，暂无法判定掌握情况。', 'report-knowledge-note'));
    else {
      const counts = node('ul', null, 'report-knowledge-counts');
      const graph = node('div', null, 'report-knowledge-graph');
      const heading = node('div', null, 'report-knowledge-relation-head');
      const atlasLink = link(ids[0]);
      atlasLink.className = 'report-knowledge-atlas';
      const icon = node('span', '→');
      icon.setAttribute('aria-hidden', 'true');
      atlasLink.replaceChildren('查看图谱', icon);
      heading.append(node('h3', '知识关系'), atlasLink);
      const controls = new Map();
      const incident = new Map(ids.map(id => [id, {before: [], after: []}]));
      for (const edge of edges || []) {
        incident.get(edge.topicId)?.before.push(edge);
        incident.get(edge.prerequisiteId)?.after.push(edge);
      }

      function topicList(topicIds) {
        const list = node('ul', null, 'report-knowledge-names');
        for (const id of topicIds) {
          const button = node('button', name(id));
          button.type = 'button';
          button.setAttribute('aria-pressed', 'false');
          button.addEventListener('click', () => update(id));
          controls.set(id, button);
          const item = node('li');
          item.append(button);
          list.append(item);
        }
        return list;
      }
      for (const state of assessed) {
        const topicIds = buckets[state];
        if (!topicIds.length) continue;
        const item = node('li', null, 'report-knowledge-status');
        item.dataset.state = state;
        const title = node('h3', labels[state], 'report-knowledge-count-title');
        title.append(node('span', topicIds.length, 'report-knowledge-count'));
        const topics = node('div', null, 'report-knowledge-topics');
        topics.append(topicList(topicIds.slice(0, 4)));
        item.append(title, topics);
        if (topicIds.length > 4) {
          const more = node('details');
          more.append(node('summary', '再看 ' + (topicIds.length - 4) + ' 个'), topicList(topicIds.slice(4)));
          topics.append(more);
        }
        counts.append(item);
      }

      function column(title, entries, field) {
        const group = node('div', null, 'report-knowledge-column');
        group.append(node('h4', title));
        const list = node('ul');
        const rest = node('ul');
        const ordered = entries.slice().sort((a,b) =>
          Number(assessed.includes(states[b[field]])) - Number(assessed.includes(states[a[field]])) ||
          Number(a.strength === 'soft') - Number(b.strength === 'soft'));
        for (const [index, edge] of ordered.entries()) {
          const neighbor = edge[field];
          const item = node('li');
          item.append(link(neighbor));
          if (states[neighbor]) item.append(badge(states[neighbor]));
          if (edge.strength === 'soft') item.append(node('small', '辅助先修'));
          (index < 2 ? list : rest).append(item);
        }
        group.append(list);
        if (entries.length > 2) {
          const more = node('details');
          more.append(node('summary', '另有 ' + (entries.length - 2) + ' 个关联点'), rest);
          group.append(more);
        }
        return group;
      }
      let active;
      function update(id) {
        if (active) controls.get(active).setAttribute('aria-pressed', 'false');
        controls.get(id).setAttribute('aria-pressed', 'true');
        active = id;
        const {before, after} = incident.get(id);
        const focus = node('div', null, 'report-knowledge-focus');
        atlasLink.href = topicUrl(id);
        atlasLink.setAttribute('aria-label', '在图谱中查看' + name(id));
        focus.append(node('h4', '当前'), node('strong', name(id)));
        const parts = [focus];
        if (before.length) parts.unshift(column('先修', before, 'prerequisiteId'));
        if (after.length) parts.push(column('后续', after, 'topicId'));
        if (!before.length && !after.length) focus.append(node('small', '暂无直接关联'));
        graph.replaceChildren(...parts);
      }
      graph.setAttribute('role', 'group');
      graph.setAttribute('aria-label', '先修知识、当前知识点及后续知识');
      const relations = node('div', null, 'report-knowledge-relations');
      relations.append(heading, graph);
      overview.append(counts);
      body.append(relations);
      update(ids[0]);
    }

    const missing = pending.flatMap(state => buckets[state]);
    if (missing.length) {
      const details = node('details', null, 'report-knowledge-pending');
      details.open = missing.length <= 5;
      details.append(node('summary', '直接证据不足（' + missing.length + '）'));
      const list = node('ul');
      for (const id of missing) {
        const item = node('li');
        item.append(link(id), badge(states[id]));
        list.append(item);
      }
      details.append(list);
      section.append(details);
    }
    return section;
  }

  win.SiyueReportKnowledge = {classify, render};
})(window);
