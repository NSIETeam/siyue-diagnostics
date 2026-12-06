// One report renderer is used by both diagnosis flows and by saved records.
(function (win) {
  'use strict';
  const names = {math:'数学', chinese:'语文', english:'英语', physics:'物理', chemistry:'化学', biology:'生物', history:'历史', geography:'地理', science:'科学', morality:'道德与法治'};
  const cache = new Map();
  function json(url) {
    if (!cache.has(url)) cache.set(url, fetch(url).then(response => {
      if (!response.ok) throw Error('资料加载失败');
      return response.json();
    }).catch(err => { cache.delete(url); throw err; }));
    return cache.get(url);
  }
  function node(tag, value, cls) {
    const el = document.createElement(tag);
    if (value != null) el.textContent = value;
    if (cls) el.className = cls;
    return el;
  }
  function readRecord(owner, key) {
    return owner && win.SiyueChildren?.recordsOf(owner).find(record => record.key === key);
  }
  function attach(parent, ctx) {
    const record = ctx.record;
    const {states, buckets} = win.SiyueReportKnowledge.classify(record);
    const focus = [...new Set([...(record.roots || []), ...buckets.weak, ...buckets.shaky])]
      .filter(id => (states[id] === 'weak' || states[id] === 'shaky') && ctx.byId[id]).map(id => ctx.byId[id]);
    const unit = node('div', null, 'report-insights');
    parent.append(unit);
    unit.append(win.SiyueReportKnowledge.render(ctx));
    win.SiyueExamEvidence.report(unit, {topics: focus, subject: record.subject, base: ctx.base, quick: true});
    const saved = readRecord(ctx.owner, record.key);
    const answers = record.items || [];
    const saveObservation = saved ? observations => {
      if (!readRecord(ctx.owner, record.key)) return false;
      const ok = win.SiyueChildren.saveRecord(ctx.owner, {key: record.key, observations});
      if (ok) win.SiyuePlatform?.event('report_observation_saved', {subject:record.subject});
      return ok;
    } : undefined;
    unit.append(win.SiyueReportDimensions.render({topics:focus, subject:record.subject, answers, items:answers,
      questions:ctx.questions, observations:saved?.observations || record.observations || {}, onObservation:saveObservation}));
    if (focus.length) {
      const plan=node('section',null,'insights-lesson');
      plan.append(node('h2','试听课安排'));
      const priority=focus[0];
      const prerequisite=ctx.edges.filter(e=>e.topicId===priority.id&&e.strength==='hard')
        .map(e=>ctx.byId[e.prerequisiteId]).find(t=>t&&states[t.id]!=='mastered');
      const steps = node('dl', null, 'lesson-steps');
      for (const [label, text] of [
        ['选老师', (names[record.subject] || record.subject) + ' · 擅长讲解「' + priority.name + '」'],
        ['先练', prerequisite ? '用一道题核实「' + prerequisite.name + '」，再重做本次错题。' : '重做「' + priority.name + '」错题，讲出卡住的那一步。'],
        ['复测', '换一道同类题，独立完成并解释依据。']
      ]) {
        const row = node('div');
        row.append(node('dt',label), node('dd',text));
        steps.append(row);
      }
      plan.append(steps);
      unit.append(plan);
    }
    if (ctx.demo) return;
    const schoolFold=node('details', null, 'report-fold');
    const schoolBox=node('div');
    schoolFold.append(node('summary', '期中与期末考查'), schoolBox);
    const focusIds=new Set(focus.map(t=>t.id));
    const prerequisiteIds=[...new Set(ctx.edges.filter(edge=>focusIds.has(edge.topicId)
      && edge.strength==='hard' && !states[edge.prerequisiteId]).map(edge=>edge.prerequisiteId))].slice(0,2);
    const extras=prerequisiteIds.filter(id=>ctx.byId[id]).map(id=>({...ctx.byId[id],prerequisite:true}));
    const topics=focus.concat(extras);
    const schoolContext={topics:focus,subject:record.subject,grade:record.grade,base:ctx.base,byId:ctx.byId};
    const sheet=win.SiyueReportPractice.render({topics,questions:ctx.questions,
      subject:names[record.subject] || record.subject,subjectId:record.subject,grade:record.grade,base:ctx.base,
      custom:win.SiyueSchoolExams.matches({...schoolContext,topics}),
      seenIds:answers.map(a=>a.qid).filter(Boolean),historic:!Array.isArray(record.items)});
    if (ctx.questionsUnavailable) {
      const retry = node('button', '重新加载题库');
      retry.type = 'button';
      retry.onclick = () => location.reload();
      sheet.append(node('p', '诊断题库暂未加载，平台练习题待补充。'), retry);
    }
    unit.append(schoolFold);
    if (topics.length) unit.append(sheet);

    function renderSchool(data) {
      const publicTerms=win.SiyueReportExams.matches(data,record.subject,focus,record.grade).filter(row=>row.paper.category==='school');
      function refreshSheet() {
        sheet.updatePracticeSources?.(data,win.SiyueSchoolExams.matches({...schoolContext,topics}));
      }
      schoolBox.replaceChildren(win.SiyueSchoolExams.render({...schoolContext,publicTerms,onChange:refreshSheet}));
      refreshSheet();
    }

    async function loadPapers() {
      schoolBox.replaceChildren(node('p','正在读取校内试卷资料…'));
      let data;
      try {
        data=await json(ctx.base+'data/report-exams.json');
      } catch {
        if (!unit.isConnected) return;
        renderSchool(null);
        const retry=node('button','重新读取校内试卷资料');
        retry.type='button';retry.onclick=loadPapers;
        schoolBox.prepend(node('p','公开校内试卷资料暂未加载。'),retry);
        return;
      }
      if (unit.isConnected) renderSchool(data);
    }
    // Saved reports attach their detached result container after historical() resolves.
    queueMicrotask(loadPapers);
  }
  async function historical(parent, record, owner, byId) {
    const base = '../';
    const files = await Promise.all([json(base+'data/dependencies.json'),json(base+'data/questions.json').catch(() => null),
      byId || json(base+'data/topics.json').then(rows => Object.fromEntries(rows.map(t=>[t.id,t])))]);
    attach(parent, {record,owner,base,edges:files[0],questions:files[1] || [],questionsUnavailable:files[1] === null,byId:files[2]});
  }
  win.SiyueReportInsights = {attach,historical};
})(window);
