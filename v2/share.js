/* 免登录只读分享页：按 token 取单次试卷诊断报告，不提供任何写操作。 */
(function (win) {
  'use strict';

  var base = win.location.pathname.replace(/\/$/, '');
  var app = document.getElementById('app');

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }
  function pct(score, total) {
    return total ? Math.round((score / total) * 1000) / 10 : 0;
  }
  function subjectName(code) {
    return ({ math: '数学', chinese: '语文', english: '英语', physics: '物理', chemistry: '化学', biology: '生物',
      history: '历史', geography: '地理', science: '科学', morality: '道德与法治' })[code] || '试卷';
  }
  function fail(msg) {
    app.innerHTML = '';
    var box = el('div', 'share-error');
    box.appendChild(el('h1', null, '打不开这份报告'));
    box.appendChild(el('p', null, msg || '链接可能已失效，或者创建者已经撤销分享。'));
    app.appendChild(box);
  }

  function render(record) {
    app.innerHTML = '';
    var bar = el('div', 'share-bar');
    bar.appendChild(el('span', 'share-tag', '只读分享'));
    bar.appendChild(el('span', 'share-note', '本页只展示这一次试卷的诊断结果，不能修改。'));
    app.appendChild(bar);

    var head = el('div', 'report-head');
    var left = el('div');
    left.appendChild(el('h1', null, record.title || '试卷诊断报告'));
    left.appendChild(el('div', 'meta',
      (record.student_name || '') + ' · ' + subjectName(record.subject) + ' · ' + (record.created_at || '').slice(0, 10)));
    if (record.note) left.appendChild(el('div', 'meta', '总评：' + record.note));
    var score = record.score || 0;
    var total = record.total || 0;
    var big = el('div', 'score-big', pct(score, total) + '%');
    big.appendChild(el('small', null, '得分 ' + score + ' / ' + total + ' 题'));
    head.appendChild(left);
    head.appendChild(big);
    app.appendChild(head);

    var verdicts = record.verdicts || [];
    var right = verdicts.filter(function (v) { return v.verdict === 'right'; });
    var half = verdicts.filter(function (v) { return v.verdict === 'half'; });
    var wrong = verdicts.filter(function (v) { return v.verdict === 'wrong'; });
    var grid = el('div', 'report-grid');

    var summary = el('div', 'panel');
    summary.appendChild(el('h3', null, '这次卷子的情况'));
    var ul = el('ul');
    ul.appendChild(el('li', null, '共 ' + verdicts.length + ' 题：对 ' + right.length + '，半对 ' + half.length + '，错 ' + wrong.length));
    var weakest = {};
    verdicts.forEach(function (v) {
      if (v.verdict === 'right') return;
      var key = v.topic || '未标注知识点';
      weakest[key] = (weakest[key] || 0) + 1;
    });
    var top = Object.keys(weakest).sort(function (a, b) { return weakest[b] - weakest[a]; }).slice(0, 5);
    if (top.length) ul.appendChild(el('li', null, '最需要补的：' + top.map(function (k) { return k + '（' + weakest[k] + ' 题）'; }).join('、')));
    else ul.appendChild(el('li', null, '这次没有错题，可以试着加一档难度再测。'));
    summary.appendChild(ul);
    grid.appendChild(summary);

    var reasons = el('div', 'panel');
    reasons.appendChild(el('h3', null, '错因分布'));
    var counts = {};
    verdicts.forEach(function (v) {
      if (v.verdict === 'right') return;
      var r = v.reason || '未标注';
      counts[r] = (counts[r] || 0) + 1;
    });
    var ru = el('ul');
    var rk = Object.keys(counts);
    if (rk.length) rk.forEach(function (k) { ru.appendChild(el('li', null, k + '：' + counts[k] + ' 题')); });
    else ru.appendChild(el('li', null, '还没有标错因。'));
    reasons.appendChild(ru);
    grid.appendChild(reasons);
    app.appendChild(grid);

    var table = el('table', 'verdicts');
    var tr = el('tr');
    ['题号', '判定', '知识点', '错因'].forEach(function (t) { tr.appendChild(el('th', null, t)); });
    var thead = el('thead');
    thead.appendChild(tr);
    table.appendChild(thead);
    var tbody = el('tbody');
    verdicts.forEach(function (v) {
      var row = el('tr');
      row.appendChild(el('td', null, v.n));
      var label = v.verdict === 'right' ? '对' : v.verdict === 'half' ? '半对' : '错';
      row.appendChild(el('td', 'v-' + v.verdict, label));
      row.appendChild(el('td', null, v.topic || '—'));
      row.appendChild(el('td', null, v.reason || '—'));
      tbody.appendChild(row);
    });
    table.appendChild(tbody);
    app.appendChild(table);

    var pages = record.pages || {};
    var roles = [['original', '原卷'], ['student', '学生作答'], ['answer', '标准答案']];
    var hasImages = roles.some(function (r) { return (pages[r[0]] || 0) > 0; });
    if (hasImages) {
      var details = el('details', 'share-papers');
      var summaryEl = el('summary', null, '查看三份卷面原图（原卷 / 学生作答 / 标准答案）');
      details.appendChild(summaryEl);
      roles.forEach(function (pair) {
        var n = pages[pair[0]] || 0;
        if (!n) return;
        var sec = el('section', 'paper-set');
        sec.appendChild(el('h3', null, pair[1] + ' · ' + n + ' 页'));
        for (var i = 1; i <= n; i++) {
          var img = el('img');
          img.loading = 'lazy';
          img.alt = pair[1] + ' 第 ' + i + ' 页';
          img.src = base + '/file?role=' + pair[0] + '&page=' + i;
          sec.appendChild(img);
        }
        details.appendChild(sec);
      });
      app.appendChild(details);
    }
    app.appendChild(el('p', 'share-foot', '思跃培优 · 学情诊断'));
  }

  fetch(base + '/data', { credentials: 'omit' }).then(function (res) {
    if (!res.ok) throw new Error(res.status);
    return res.json();
  }).then(render).catch(function (err) {
    fail(err && err.message === '404' ? '' : '读取失败，请检查网络后重试。');
  });
})(window);
