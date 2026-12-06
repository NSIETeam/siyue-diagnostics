/* 搜索和页面按钮共用同一跳转地址、同一套操作。 */
(function (root) {
  'use strict';
  const aliases = {
    '开始诊断': ['首页', '学情诊断', '新建诊断', '开始测试'],
    '知识图谱': ['打开图谱', '查看知识图谱'],
    '高级诊断': ['自适应诊断'],
    '中高考真题': ['查真题', '真题库', '原卷', '试卷题位'],
    '诊断记录': ['诊断历史', '打开历史', '查看历史记录', '查看诊断报告', '登记学生信息'],
    '线索池': ['查看线索', '查看线索池'],
    '学生档案': ['管理学生', '打开档案'],
    '错题本': ['查看错题', '复习错题', '打开错题本'],
    '期末补漏': ['期末复习'],
    '知识点索引': ['查看知识点目录']
  };
  function visible(node) {
    return node && !node.disabled && node.getClientRects().length > 0;
  }
  function available(doc) {
    const items = Array.from(doc.querySelectorAll('#atlas-menu .page-links a'), link => {
      const label = link.textContent.trim();
      return { id: 'page-' + label, label, words: aliases[label] || [], href: link.href, target: link.target };
    });
    function control(id, label, words, node) {
      if (!visible(node)) return;
      items.push({ id, label, words, node, href: node.href });
    }
    const directory = ['side-collapse', 'list-toggle'].map(id => doc.getElementById(id)).find(visible);
    if (directory) {
      const open = directory.getAttribute('aria-expanded') === 'true';
      control('directory', open ? '收起知识点目录' : '展开知识点目录',
        open ? ['收起目录', '折叠目录', '关闭目录'] : ['展开目录', '打开目录'], directory);
    }
    if (visible(doc.getElementById('cy'))) {
      control('zoom-in', '放大图谱', ['放大', '放大知识图谱'], doc.getElementById('btn-zoom-in'));
      control('zoom-out', '缩小图谱', ['缩小', '缩小知识图谱'], doc.getElementById('btn-zoom-out'));
      control('fit-graph', '适配画面', ['复位', '重置缩放', '适应图谱', '图谱居中'], doc.getElementById('btn-fit'));
    }
    control('diagnose-topic', '诊断当前知识点', ['去诊断', '测试这个知识点'], doc.querySelector('#detail .diag-btn'));
    for (const button of doc.querySelectorAll('.last-card button')) {
      if (button.textContent === '继续本次答题') {
        control('resume', '继续上次答题', ['继续答题', '继续本次答题', '恢复答题', '继续诊断'], button);
      } else if (button.textContent === '查看报告') {
        control('report', '查看上次报告', ['查看报告', '上次诊断报告'], button);
      }
    }
    return items;
  }
  function discover(query, doc = root.document) {
    const needle = query.toLowerCase().replace(/\s+/g, '');
    return available(doc).flatMap(item => {
      const names = [item.label, ...item.words];
      const exact = names.includes(needle);
      if (!exact && !names.some(word => word.includes(needle))) return [];
      return [{ ...item, exact }];
    }).sort((a, b) => Number(b.exact) - Number(a.exact));
  }
  const api = { discover };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SiyueSearchActions = api;
})(typeof window === 'undefined' ? globalThis : window);
