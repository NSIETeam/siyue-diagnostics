(function () {
  'use strict';
  const focusId='cnm_006';
  const prerequisiteId='cnm_005';
  // Demonstration inputs are separate from every real session and history record.
  const submissions=[
    {qid:'cnm_006_q1',topicId:focusId,your:'7，3/4，5',result:'wrong'},
    {qid:'cnm_006_q4',topicId:focusId,your:'-1',result:'wrong'},
    {qid:'cnm_005_q1',topicId:prerequisiteId,your:'2',result:'correct'},
    {qid:'cnm_005_q2',topicId:prerequisiteId,your:'3',result:'correct'}
  ];
  function node(tag,text,cls) {
    const n=document.createElement(tag);
    if (text!=null) n.textContent=text;
    if (cls)n.className=cls;
    return n;
  }
  async function load(name) {
    const res=await fetch('data/'+name+'.json');
    if(!res.ok)throw new Error('无法读取诊断资料');
    return res.json();
  }
  function answerLabel(q,value) {
    const choice=q.choices?.find(c=>c.key===value);
    return choice?choice.key+'．'+choice.text:String(value);
  }
  function answers(questions) {
    const box=document.querySelector('#sample-answers');
    const bank=new Map(questions.map(q=>[q.id,q]));
    submissions.forEach((s,i)=>{
      const q=bank.get(s.qid),row=node('details',null,'answer-row');
      const summary=node('summary'),lead=node('div'),status=node('span',s.result==='correct'?'答对':'答错','verdict-tag '+s.result);
      lead.append(node('span','第 '+(i+1)+' 题','question-index'),node('strong',q.prompt));
      summary.append(lead,status);
      const detail=node('div',null,'answer-detail');
      detail.append(node('p','示例作答　'+answerLabel(q,s.your)),node('p','参考答案　'+answerLabel(q,q.answer)),
        node('p',q.explanation),node('small','平台诊断题 · '+q.id));
      row.append(summary,detail);window.SiyueQuestionMath.render(row);box.append(row);
    });
    const correct=submissions.filter(a=>a.result==='correct').length;
    document.getElementById('sample-score').textContent='答对 '+correct+' / '+submissions.length+' 题';
  }
  async function render() {
    const status=document.getElementById('sample-status');
    status.textContent='正在读取知识图谱与题目…';
    try{
      const [topics,questions,edges,data]=await Promise.all([load('topics'),window.SiyueQuestionSearch.load(),load('dependencies'),load('report-exams')]);
      const byId=Object.fromEntries(topics.map(topic=>[topic.id,topic]));
      const record={key:'wizard|sample',subject:'math',grade:7,weak:[focusId],
        mastered:[prerequisiteId],items:submissions};
      const {buckets}=window.SiyueReportKnowledge.classify(record);
      const focus=buckets.weak.concat(buckets.shaky).map(id=>byId[id]);
      const ctx={topics:focus,subject:record.subject,grade:record.grade,base:''};
      document.getElementById('knowledge').append(window.SiyueReportKnowledge.render({record,byId,edges,base:ctx.base}));
      window.SiyueExamEvidence.report(document.getElementById('exams'), {...ctx,quick:true});
      const observations={method:{score:2,note:'两次提示后写出 a + b = 0。'}};
      document.getElementById('abilities').append(window.SiyueReportDimensions.render({
        ...ctx,answers:submissions,questions,observations
      }));
      answers(questions);
      const sheet=window.SiyueReportPractice.render({...ctx,questions,subject:'数学',subjectId:record.subject,
        evidence:data,seenIds:submissions.map(s=>s.qid)});
      document.getElementById('practice').append(sheet);
      document.querySelector('.sample-content').hidden=false;status.hidden=true;
      if (location.hash) {
        const target = document.getElementById(location.hash.slice(1));
        if (target?.tagName === 'DETAILS') target.open = true;
        target?.scrollIntoView();
      }
    }catch{
      for(const id of ['knowledge','exams','abilities','sample-answers','practice'])document.getElementById(id).replaceChildren();
      status.textContent='示例资料未加载。';const retry=node('button','重新加载');retry.type='button';retry.onclick=render;status.append(' ',retry);
    }
  }
  render();
})();
