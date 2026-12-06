/* 五维诊断报告组件：只使用传入证据，不把正确率解释成心理成因。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(null);
  else root.SiyueReportDimensions = factory(root);
})(typeof window === 'undefined' ? globalThis : window, function (root) {
  'use strict';
  var DIMS = [
    ['knowledge', '知识', '概念、规则与事实是否掌握'],
    ['ability', '能力', '题目表述变化后如何选用已学知识'],
    ['method', '方法', '解题步骤、表达与检验方法'],
    ['habit', '习惯', '审题、复核和订正时观察到的学习行为'],
    ['application', '应用', '从实际材料中提取信息并解释结果']
  ];
  var RUBRIC = ['现场任务暂未完成', '在全程示范下完成', '经多次提示完成', '经一次提示完成', '独立完成现场任务', '独立完成多道任务并解释依据'];
  var MATERIALS = {
    math: '账单或测量表', english: '短对话或通知',
    chinese: '短文、通知或生活中的表达情境', physics: '生活现象或一组测量记录',
    chemistry: '现象描述或一组已有实验记录', biology: '图示、观察记录或资料图表',
    history: '简短史料或时间轴', geography: '地图、地形图或数据表',
    science: '观察记录或科学现象图示', morality: '校园或社区中的选择情境'
  };
  function answerEvidence(answers) {
    var total = answers.filter(function (answer) { return answer?.result === 'correct' || answer?.result === 'wrong'; }).length;
    var correct = answers.filter(function (answer) { return answer?.result === 'correct'; }).length;
    var skipped = answers.filter(function (answer) { return answer?.result === 'skip'; }).length;
    var note = total ? '答对 ' + correct + '/' + total + ' 题' : '';
    if (skipped) note += (note ? ' · ' : '') + '跳过 ' + skipped + ' 题';
    return { correct: correct, total: total, skipped: skipped, note: note };
  }
  function model(ctx) {
    ctx = ctx || {};
    var answers = ctx.answers || ctx.items || [];
    var evidence = answerEvidence(answers);
    var topic = ctx.topics?.find(function (t) { return t?.name; });
    var hasWrong = answers.some(function (answer) {
      return answer?.result === 'wrong' && (!topic || answer.topicId === topic.id);
    });
    var materials = MATERIALS[ctx.subject] || '一份同主题材料';
    var task = {
      knowledge: [hasWrong ? '重做同点错题，说明依据' : '辨别同点例题和反例', '隔天独立做一道同点新题'],
      ability: ['换个题面，找出相同条件', '独立做一道变式并说出依据'],
      method: ['边做边说关键步骤', '换题后独立写步骤并验答'],
      habit: ['练习圈条件、提交前核对', '用两题观察是否主动自查'],
      application: ['从' + materials + '中找出所需信息', '换材料，独立解释结果']
    };
    var dimensions = DIMS.map(function (d) {
      var key = d[0], obs = ctx.observations?.[key], observation = typeof obs?.note === 'string' ? obs.note.trim() : '';
      var fromAnswers = key === 'knowledge' && evidence.total > 0;
      return {
        key: key, title: d[1], description: d[2], status: observation || fromAnswers ? '已有证据' : '待核实',
        source: observation ? 'observation' : fromAnswers ? 'answers' : 'missing',
        note: key === 'knowledge' ? evidence.note : '',
        observation: observation, observedPerformance: observation ? RUBRIC[obs.score] || '' : '',
        evidence: key === 'knowledge' ? evidence : null,
        radarValue: fromAnswers ? evidence.correct / evidence.total
          : observation && Number.isInteger(obs.score) && RUBRIC[obs.score] ? obs.score / 5 : null
      };
    });
    var plans = dimensions.map(function (d) {
      return { key: d.key, title: d.title, status: d.source === 'missing' ? '采集证据' : '练习与复核',
        action: task[d.key][0], check: task[d.key][1] };
    });
    return { dimensions: dimensions, plans: plans, focus: topic?.name || '' };
  }
  function h(doc, tag, text, cls) { var n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function renderRadar(doc, dimensions) {
    if (!doc.createElementNS) return null;
    var figure = h(doc, 'figure', null, 'dimension-chart');
    var svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 360 275');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', '五维现状与练习目标雷达图。' + dimensions.map(function (d) {
      return d.title + '：' + (d.radarValue === null ? '待核实' : d.evidence?.total
        ? d.evidence.correct + '/' + d.evidence.total + ' 题' : d.observedPerformance);
    }).join('；'));
    figure.appendChild(svg);
    function shape(tag, attributes, label) {
      var element = doc.createElementNS('http://www.w3.org/2000/svg', tag);
      Object.keys(attributes).forEach(function (key) { element.setAttribute(key, attributes[key]); });
      if (label) element.textContent = label;
      svg.appendChild(element);
    }
    function point(index, value) {
      var angle = -Math.PI / 2 + index * Math.PI * 2 / dimensions.length;
      return [180 + Math.cos(angle) * 88 * value, 137 + Math.sin(angle) * 88 * value];
    }
    function ring(value) {
      return dimensions.map(function (_, i) { return point(i, value).join(','); }).join(' ');
    }
    [0.2, 0.4, 0.6, 0.8].forEach(function (value) {
      shape('polygon', { points: ring(value), class: 'dimension-grid' });
    });
    dimensions.forEach(function (d, i) {
      var axis = point(i, 1), label = point(i, 1.28);
      shape('line', { x1: 180, y1: 137, x2: axis[0], y2: axis[1], class: 'dimension-grid' });
      shape('text', { x: label[0], y: label[1], 'text-anchor': 'middle', class: 'dimension-axis-label' }, d.title);
    });
    shape('polygon', { points: ring(1), class: 'dimension-target' });
    var values = dimensions.map(function (d) { return d.radarValue; });
    if (values.every(function (value) { return value !== null; })) {
      shape('polygon', { points: dimensions.map(function (_, i) { return point(i, values[i]).join(','); }).join(' '), class: 'dimension-current' });
    }
    values.forEach(function (value, i) {
      if (value === null) return;
      var dot = point(i, value);
      shape('circle', { cx: dot[0], cy: dot[1], r: 4, class: 'dimension-current-point', 'data-dimension': dimensions[i].key });
    });
    figure.appendChild(h(doc, 'figcaption', '实点为现状 · 虚线为目标 · 空轴待观察'));
    var scale = h(doc, 'details', null, 'dimension-scale');
    scale.appendChild(h(doc, 'summary', '查看量尺'));
    scale.appendChild(h(doc, 'p', '知识轴用本次答对数 ÷ 有效题数（跳过不计），目标为本组全对。能否保持需换题复核。'));
    scale.appendChild(h(doc, 'p', '现场观察按 0–5 档等距排列，外圈为独立完成多道任务并说明依据。量尺用于设定练习目标。'));
    scale.appendChild(h(doc, 'p', RUBRIC.map(function (label, score) { return score + ' ' + label; }).join(' · ')));
    figure.appendChild(scale);
    return figure;
  }
  function render(ctx) {
    ctx = ctx || {}; var doc = (root && root.document) || ctx.document; if (!doc) throw new Error('需要 document 或 ctx.document');
    var m = model(ctx), box = h(doc, 'section', null, 'report-dimensions');
    box.appendChild(h(doc, 'h2', '五维学习表现'));
    var layout = h(doc, 'div', null, 'dimension-layout');
    var chart = renderRadar(doc, m.dimensions);
    if (chart) layout.appendChild(chart);
    var evidenceBox = h(doc, 'div', null, 'dimension-evidence');
    if (m.focus) evidenceBox.appendChild(h(doc, 'p', '先练「' + m.focus + '」', 'dimension-focus'));
    m.dimensions.forEach(function (d, index) {
      var plan = m.plans[index], row = h(doc, 'details', null, 'dimension-row');
      row.setAttribute('data-dimension', d.key);
      var summary = h(doc, 'summary');
      summary.appendChild(h(doc, 'strong', d.title));
      var evidence = [d.note, d.observedPerformance, d.observation].filter(Boolean).join(' · ');
      if (evidence) summary.appendChild(h(doc, 'span', evidence, 'dimension-note'));
      row.appendChild(summary);
      row.appendChild(h(doc, 'p', plan.action + '。复核：' + plan.check + '。', 'dimension-activity'));
      evidenceBox.appendChild(row);
    });
    layout.appendChild(evidenceBox);
    box.appendChild(layout);
    if (ctx.onObservation) {
      var edit=h(doc,'details',null,'dimension-edit');
      edit.appendChild(h(doc,'summary','记录现场观察'));
      var form=h(doc,'form',null,'dimension-observation'), fields={};
      form.appendChild(h(doc,'p','填写表现和依据；未观察的维度留空。'));
      DIMS.forEach(function(d) {
        var row=h(doc,'div',null,'observation-row'),sel=h(doc,'select'),note=h(doc,'input'),existing=ctx.observations?.[d[0]];
        sel.setAttribute('aria-label',d[1]+'任务表现');sel.name=d[0];
        var none=h(doc,'option','未观察');none.value='';sel.appendChild(none);
        RUBRIC.forEach(function(label,n){var o=h(doc,'option',label);o.value=String(n);sel.appendChild(o);});
        sel.value=existing ? String(existing.score) : '';
        note.type='text';note.maxLength=300;note.placeholder='具体行为或作答步骤';note.name=d[0]+'-note';note.setAttribute('aria-label',d[1]+'观察依据');note.value=existing?.note||'';
        row.appendChild(h(doc,'span',d[1]));row.appendChild(sel);row.appendChild(note);fields[d[0]]={sel:sel,note:note};form.appendChild(row);
      });
      var status=h(doc,'p');status.setAttribute('role','status');
      var submit=h(doc,'button','保存观察');submit.type='submit';form.appendChild(submit);form.appendChild(status);
      form.addEventListener('submit',function(e){
        e.preventDefault();var observations={};
        for (var d of DIMS) {
          var fieldsFor=fields[d[0]],value=fieldsFor.sel.value,note=fieldsFor.note.value.trim();
          if ((value==='')!==(!note)) {status.textContent='请同时填写'+d[1]+'的任务表现和依据，或将两项都留空。';return;}
          if(value!=='')observations[d[0]]={score:Number(value),note:note};
        }
        if(ctx.onObservation(observations)!==true){status.textContent='观察未保存，请检查当前记录和本机存储。';return;}
        var fresh=render(Object.assign({},ctx,{observations:observations}));
        var saved=h(doc,'p','现场观察已保存。');saved.setAttribute('role','status');fresh.appendChild(saved);box.parentNode?.replaceChild(fresh,box);
      });
      edit.appendChild(form);box.appendChild(edit);
    }
    return box;
  }
  return { dimensions: DIMS.map(function (d) { return { key: d[0], title: d[1], description: d[2] }; }), calculate: model, render: render };
});
