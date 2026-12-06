/* 用小型 fake DOM 从真实 boot 走用户点击路径。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const Engine = require(path.join(root, 'diagnose/engine.js'));

class FakeNode {
  constructor(tag) { this.tagName = tag; this.children = []; this.listeners = {}; this.attrs = {}; this.style = {}; this.nodeType = 1; }
  appendChild(child) { this.children.push(child); return child; }
  removeChild(child) { this.children = this.children.filter(c => c !== child); }
  setAttribute(name, value) { this.attrs[name] = String(value); }
  getAttribute(name) { return this.attrs[name]; }
  addEventListener(name, fn) { this.listeners[name] = fn; }
  querySelector(selector) {
    return allNodes(this).find(node => selector.split(', ').includes(node.tagName)) || null;
  }
  focus() {}
  click() { if (this.listeners.click) this.listeners.click({ target: this }); }
  get textContent() { return this._text || this.children.map(c => c.textContent || '').join(''); }
  set textContent(value) { this._text = String(value); }
  get firstChild() { return this.children[0] || null; }
  get classList() { return { add() {}, remove() {}, toggle() {} }; }
}

const elements = new Map();
const document = {
  getElementById(id) { if (!elements.has(id)) elements.set(id, new FakeNode('div')); return elements.get(id); },
  createElement(tag) { return new FakeNode(tag); },
  createTextNode(text) { const node = new FakeNode('#text'); node.textContent = text; return node; }
};

const store = new Map();
const context = {
  URLSearchParams,
  window: { addEventListener() {}, scrollTo() {}, DiagEngine: Engine, WizardSession: require('../assets/wizard-session.js') },
  document, console,
  fetch(url) {
    const file = path.join(root, url);
    return Promise.resolve({ ok: true, json: () => Promise.resolve(JSON.parse(fs.readFileSync(file, 'utf8'))) });
  },
  localStorage: {
    getItem: key => store.get(key) || null,
    setItem: (key, value) => store.set(key, value),
    removeItem: key => store.delete(key)
  },
  alert() {}, setTimeout, clearTimeout
};
context.window.window = context.window;

const wizard = fs.readFileSync(path.join(root, 'assets/wizard.js'), 'utf8');
vm.runInNewContext(wizard, context);

function flush() { return new Promise(resolve => setImmediate(resolve)); }
function allNodes(node) { return [node].concat(...node.children.map(allNodes)); }
function buttonsWithText(text) {
  const view = elements.get('view');
  return allNodes(view).filter(node => node.tagName === 'button' && node.textContent.includes(text));
}
async function clickText(text) {
  const button = buttonsWithText(text)[0];
  assert.ok(button, `找不到按钮：${text}`);
  button.click();
  await flush();
}

(async () => {
  await flush();
  await flush();
  await clickText('数学');
  await clickText('一上');
  assert.ok(buttonsWithText('苏教版').length > 0, '数学一上应显示苏教版');
  await clickText('苏教版');
  assert.ok(allNodes(elements.get('view')).some(node => node.attrs['data-id'] === 'cnm_p035'), '苏教一上知识点应含 cnm_p035');

  await clickText('上一步');
  await clickText('上一步');
  await clickText('上一步');

  // 独立确认科学的默认教材名称来自真实 UI 文案。
  await clickText('科学');
  await clickText('一上');
  assert.ok(buttonsWithText('教科版').length > 0, '科学一上应显示教科版');
  for (const [hash, destination] of [
    ['#cnm_110', 'explore/#cnm_110'],
    ['#cnm_ext_002', 'explore/#cnm_ext_002'],
    ['#cne_j004', 'explore/?subject=english#cne_j004']
  ]) {
    let next;
    context.window.location = { hash, search: '', replace(value) { next = value; } };
    vm.runInNewContext(wizard, context);
    await flush();
    assert.strictEqual(next, destination);
  }
  context.window.location = { hash: '', search: '?subject=english' };
  vm.runInNewContext(wizard, context);
  await flush();
  assert.ok(buttonsWithText('七上').length);
  await clickText('九上');
  assert.ok(buttonsWithText('37 个为补充技能').length, '九上英语有 37 个技能尚未确认对应教材课业');
  await clickText('人教版');
  assert.ok(allNodes(elements.get('view')).some(node => node.tagName === 'h3' && node.textContent.includes('补充技能')));

  // 刷新后的下一题取自未完成的会话，已经提交的题不再出现。
  const W = context.window.WizardSession;
  const topic = JSON.parse(fs.readFileSync(path.join(root, 'data/topics.json'))).find(t => t.id === 'cnm_p001');
  const questions = JSON.parse(fs.readFileSync(path.join(root, 'data/questions.json'))).filter(q => q.topicId === topic.id);
  const graph = Engine.buildGraph([topic], [], questions);
  const round = W.begin(graph, [topic.id], {quota: '20', seed: 'resume-acceptance'});
  round.current = W.next(graph, round);
  const first = round.current.question;
  round.session = W.answer(graph, round, 'correct', {qid: first.id, pin: true, text: first.answer});
  const next = W.next(graph, round).question;
  const draftKey = 'kg:wizard:inProgress:v1';
  const reportKey = 'kg:wizard:lastReport:v1';
  store.set(draftKey, JSON.stringify({
    id: 'saved-test-round', ts: 1234, subject: 'math', grade: topic.grade, semester: topic.semester,
    line: '数学 · 一年级上册', before: round.before, plan: round.plan, pool: round.pool,
    targets: round.targets, roundTargets: round.roundTargets, rest: round.rest, elapsed: 15000,
    session: round.session, review: [{topicId: topic.id, topicName: topic.name, qid: first.id,
      prompt: first.prompt, correct: first.answer, your: first.answer, verdict: 'correct'}]
  }));
  context.window.location = { hash: '', search: '' };
  vm.runInNewContext(wizard, context);
  await flush();
  await clickText('继续本次答题');
  const nodes = allNodes(elements.get('view'));
  assert.ok(nodes.some(node => node.attrs['data-question-id'] === next.id));
  assert.notStrictEqual(next.id, first.id);
  assert.notStrictEqual(JSON.parse(store.get(draftKey)).id, 'saved-test-round');
  const activeDraft = JSON.parse(store.get(draftKey));
  const field = nodes.find(node => node.className === 'answer-input');
  if (field) {
    field.value = next.answer;
    await clickText('提交');
  } else {
    const buttons = nodes.filter(node => node.className === 'choice');
    buttons[next.choices.findIndex(ch => ch.key === next.answer)].click();
    await flush();
  }
  await clickText('看报告');
  assert.deepStrictEqual(JSON.parse(store.get(reportKey)).session.answers.map(a => a.qid), [first.id, next.id]);
  assert.ok(JSON.parse(store.get(reportKey)).elapsed >= 15000);
  assert.ok(!store.has(draftKey));
  const finishedReport = store.get(reportKey);
  store.set(draftKey, JSON.stringify(activeDraft));
  vm.runInNewContext(wizard, context);
  await flush();
  await clickText('继续本次答题');
  // 模拟后台标签页还没收到 storage 事件，另一个标签页已接手或已出报告。
  store.set(draftKey, JSON.stringify(Object.assign({}, activeDraft, {id: 'other-window'})));
  await clickText('不会，跳过');
  assert.ok(buttonsWithText('继续本次答题').length);
  assert.strictEqual(JSON.parse(store.get(draftKey)).id, 'other-window');
  assert.strictEqual(store.get(reportKey), finishedReport);
  await clickText('继续本次答题');
  store.delete(draftKey);
  await clickText('不会，跳过');
  assert.ok(buttonsWithText('查看报告').length);
  assert.ok(!buttonsWithText('不会，跳过').length);
  assert.strictEqual(store.get(reportKey), finishedReport);
  const record = JSON.parse(finishedReport);
  assert.deepStrictEqual(record.review[1].choices, next.choices || null);
  record.review[0].prompt = '学生作答时的题干';
  record.review[0].choices = [{key: 'A', text: '学生作答时的选项'}];
  store.set(reportKey, JSON.stringify(record));
  vm.runInNewContext(wizard, context);
  await flush();
  await clickText('查看报告');
  assert.ok(allNodes(elements.get('view')).some(n => n.tagName === 'li' && n.textContent.includes('学生作答时的选项')));
  console.log('wizard UI: PASS (editions, bookmarks, saved progress, tab ownership and report snapshots)');
})().catch(error => { console.error(error); process.exitCode = 1; });
