const assert = require('assert');
const D = require('../assets/report-dimensions.js');
function node(tag) { return { tag, children: [], style: {}, className: '', appendChild(x) { this.children.push(x); }, setAttribute() {}, addEventListener() {} }; }
const doc = { createElement: tag => node(tag) };
const m = D.calculate({ answers: [{ result: 'correct' }, { result: 'wrong' }, { result: 'skip' }], observations: { habit: { score: 2, note: '两次观察' } } });
assert.strictEqual(m.dimensions.length, 5);
assert.deepStrictEqual(
  { ...m.dimensions[0].evidence, note: undefined },
  { correct: 1, total: 2, skipped: 1, note: undefined }
);
assert.match(m.dimensions[0].note, /1\/2/);
assert.strictEqual(m.dimensions.find(x => x.key === 'ability').status, '待核实');
assert.strictEqual(m.dimensions.find(x => x.key === 'habit').observation, '两次观察');
assert.strictEqual(m.plans.find(x => x.key === 'ability').status, '采集证据');
assert.strictEqual(m.plans.find(x => x.key === 'habit').status, '练习与复核');

const el = D.render({ document: doc, answers: [{ result: 'correct' }], onObservation() {} });
assert.strictEqual(el.className, 'report-dimensions');
const output = node => [node.textContent, ...node.children.flatMap(output)].filter(Boolean);
assert(output(el).includes('答对 1/1 题'));
assert(output(el).includes('保存观察'));
assert(!output(el).some(s => /5\/5|可能漏读|雷达图/.test(s)));

const chartDoc = {
  createElement: doc.createElement,
  createElementNS(_, tag) {
    const el = node(tag);
    el.attrs = {};
    el.setAttribute = (name, value) => { el.attrs[name] = value; };
    return el;
  }
};
const chart = input => D.render({ document: chartDoc, ...input })
  .children.find(el => el.className === 'dimension-layout')
  .children.find(el => el.tag === 'figure').children.find(el => el.tag === 'svg');
assert.strictEqual(chart({}).children.filter(el => el.tag === 'circle').length, 0);
const sparseChart = chart({
  answers: [{ result: 'wrong' }],
  observations: { ability: { score: 3, note: '提示一次后完成' }, habit: { score: 5, note: '' } }
});
const points = sparseChart.children.filter(el => el.tag === 'circle');
assert.deepStrictEqual(points.map(el => el.attrs['data-dimension']), ['knowledge', 'ability']);
assert.strictEqual(points[0].attrs.cy, 137);
assert(sparseChart.attrs['aria-label'].includes('习惯：待核实'));
assert(sparseChart.children.some(el => el.attrs.class === 'dimension-target'));
assert(!sparseChart.children.some(el => el.attrs.class === 'dimension-current'));
const fullChart = chart({
  observations: Object.fromEntries(D.dimensions.map(d => [d.key, { score: 4, note: '独立完成当前任务' }]))
});
assert.strictEqual(fullChart.children.filter(el => el.tag === 'circle').length, 5);
assert(fullChart.children.some(el => el.attrs.class === 'dimension-current'));

const historic = D.calculate({ observations: { knowledge: { score: 4, note: '能解释例题' } } });
assert.strictEqual(historic.dimensions[0].evidence.total, 0);
assert.strictEqual(historic.dimensions[0].observation, '能解释例题');
assert.strictEqual(historic.dimensions[0].observedPerformance, '独立完成现场任务');
assert.strictEqual(D.calculate({ items: [{ result: 'skip' }] }).dimensions[0].source, 'missing');
const english = D.calculate({
  subject: 'english', topics: [{ id: 'eng', name: '一般过去时' }],
  answers: [{ topicId: 'x', qid: 'unrelated', result: 'wrong' }, { topicId: 'eng', qid: 'old', result: 'wrong' }],
  questions: [
    { id: 'unrelated', topicId: 'x', prompt: '其他题' },
    { id: 'old', topicId: 'eng', prompt: 'What did she do?' },
    { id: 'new', topicId: 'eng', prompt: 'When did he leave?' }
  ]
});
assert(english.plans[0].action.includes('重做同点错题'));
assert.strictEqual(english.focus, '一般过去时');
assert(english.plans[4].action.includes('短对话'));
assert(english.plans.every(plan => plan.check && plan.action));
const includeVisible = el => [
  el.textContent,
  ...(el.tag === 'details' ? el.children.slice(0, 1) : el.children).flatMap(includeVisible)
].filter(Boolean);
const compact = D.render({
  document: chartDoc, subject: 'english', topics: [{id:'eng', name:'一般过去时'}],
  answers: [{topicId:'eng', result:'correct'}, {topicId:'eng', result:'skip'}],
  observations: {habit:{score:3, note:'一次提醒后核对题号'}},
  questions: [{topicId:'eng', prompt:'A full example should stay out of the report.'}]
});
const visible = includeVisible(compact);
assert(visible.includes('答对 1/1 题 · 跳过 1 题'));
assert(visible.includes('经一次提示完成 · 一次提醒后核对题号'));
assert.equal(visible.filter(s => s.includes('待观察')).length, 1);
assert(!visible.some(s => s.includes('复核：')));
assert(!output(compact).some(s => s.includes('A full example')));
const rows = compact.children.find(node => node.className === 'dimension-layout')
  .children.find(node => node.className === 'dimension-evidence')
  .children.filter(node => node.tag === 'details');
assert.strictEqual(rows.length, 5);
assert(rows.every(row => row.children[1].textContent.includes('复核：')));
const fs=require('fs'),vm=require('vm'),path=require('path');
const win={}; const sandbox={window:win,console};
for (const file of ['report-practice','report-exams','report-school-exams']) {
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../assets',file+'.js'),'utf8'),sandbox);
}
const data=require('../data/report-exams.json'), topics=require('../data/topics.json'), ids=Object.fromEntries(topics.map(t=>[t.id,t]));
for (const paper of data.papers) {
  assert(data.sources.some(source=>source.id===paper.sourceId && source.url.startsWith('https://')));
  for (const q of paper.items) {assert.strictEqual(ids[q.topicId].name,q.topic);assert(q.score>0 && q.score<=paper.fullScore);}
}
const focus=[ids.cnm_006], ctx={subject:'math',byId:ids};
assert.equal(win.SiyueReportExams.matches(data,'english',focus).length,0);
assert.equal(win.SiyueReportExams.matches(data,'math',[]).length,0);
assert(win.SiyueReportExams.matches(data,'math',focus,7).every(r=>!r.paper.grade));
const fake={subject:'math',school:'测试校',grade:7,term:'上',examType:'期中',paper:'测试卷',source:'验收原卷',year:2024,
  fullScore:100,reviewedTopicIds:['cnm_006'],items:[{no:'1',topicId:'cnm_006',score:4,meanScore:3,students:30}]};
const S=win.SiyueSchoolExams;
assert.throws(()=>S.validate({...fake,items:[{...fake.items[0],meanScore:5}]},ctx));
assert.throws(()=>S.validate({...fake,items:[...fake.items,...fake.items]},ctx));
assert.throws(()=>S.validate({...fake,reviewedTopicIds:['unknown']},ctx));
const reviewed=S.validate(fake,ctx),miss=S.validate({...fake,year:2025,items:[]},ctx);
const separate=S.validate({...fake,examType:'期末'},ctx);
const stats=S.stats([reviewed,miss,separate,{...reviewed,reviewedTopicIds:[]}],focus);
assert.equal(stats[0].hit,1);assert.equal(stats[0].reviewed,2);assert.equal(stats[1].reviewed,1);
const practice=win.SiyueReportPractice.choose([{id:'old',topicId:'x',difficulty:'basic',prompt:'做过'},
  {id:'a',topicId:'x',difficulty:'basic',prompt:'简单'},{id:'b',topicId:'x',difficulty:'standard',prompt:'巩固'},
  {id:'c',topicId:'x',difficulty:'challenge',prompt:'拓展'}],[{id:'x'}],['old']);
assert.equal(practice.get('x').map(q=>q.id).join(','),'a,b');

console.log('test_report_dimensions: ok');
