// Comparable school papers are grouped before computing a historical frequency.
(function (win) {
  'use strict';
  const key='kg:reports:school-papers:v1';
  const store=()=>win.SiyueStorage || win.localStorage;
  const read=()=>JSON.parse(store().getItem(key)||'[]');
  const write=papers=>store().setItem(key,JSON.stringify(papers));
  const sameGroup=p=>[p.school,p.subject,p.grade,p.term,p.examType];
  const id=p=>JSON.stringify([...sameGroup(p),p.year,p.paper]);
  const short=(v,n=120)=>typeof v==='string' && v.trim().length>0 && v.length<=n;
  const positive=v=>typeof v==='number'&&Number.isFinite(v)&&v>0;
  function validate(p,ctx) {
    if (!p || p.subject!==ctx.subject || !short(p.school) || !short(p.paper) || !short(p.source,500)
      || !['期中','期末','中考','高考'].includes(p.examType) || !['上','下','全'].includes(p.term)
      || !Number.isInteger(p.grade) || p.grade<1 || p.grade>12 || !Number.isInteger(p.year)
      || p.year<2000 || p.year>new Date().getFullYear() || !positive(p.fullScore) || p.fullScore>1000)
      throw Error('请填写本学科的学校、试卷名称、年级（1–12）、学期（上 / 下 / 全）、考试类型（期中、期末、中考、高考）、年份、满分与原卷来源。');
    const topicKnown=t=>typeof t==='string' && Object.hasOwn(ctx.byId,t) && (ctx.byId[t].subject||'math')===ctx.subject;
    if (!Array.isArray(p.reviewedTopicIds) || !p.reviewedTopicIds.every(topicKnown) || !Array.isArray(p.items) || p.items.length>500)
      throw Error('已全卷核查的知识点和题目标注须使用本学科目录里的知识点编号。');
    const seen=new Set();
    const items=p.items.map(q=>{
      if (!q || !short(String(q.no??''),20) || seen.has(String(q.no)) || !positive(q.score) || q.score>p.fullScore
        || !topicKnown(q.topicId)) throw Error('请检查题号是否唯一、题分是否合理，以及知识点编号。综合题可按评分细则拆成小题。');
      seen.add(String(q.no));
      const measured=q.meanScore!=null || q.students!=null;
      if (measured && (!Number.isInteger(q.students)||q.students<1||!Number.isFinite(q.meanScore)||q.meanScore<0||q.meanScore>q.score))
        throw Error('实测数据须同时提供有效人数、介于零与该题满分之间的平均得分。');
      if (q.practice!=null && !short(q.practice,2000)) throw Error('用于打印的题面须为 1–2000 字的文字。');
      if (q.solution!=null && !short(q.solution,1500)) throw Error('参考答案与解析须为 1–1500 字的文字。');
      return {no:String(q.no).trim(),score:q.score,topicId:q.topicId,...(q.practice?{practice:q.practice}:{}),...(q.solution?{solution:q.solution}:{}),...(measured?{students:q.students,meanScore:q.meanScore}:{})};
    });
    if (items.reduce((s,q)=>s+q.score,0)>p.fullScore+.00001) throw Error('已标注的题分合计超过卷面满分。');
    if (!p.reviewedTopicIds.length && !items.length) throw Error('请至少提供一个核查过的知识点或题位。');
    return {school:p.school.trim(),paper:p.paper.trim(),source:p.source.trim(),year:p.year,grade:p.grade,term:p.term,
      subject:p.subject,examType:p.examType,fullScore:p.fullScore,reviewedTopicIds:[...new Set(p.reviewedTopicIds)],items};
  }
  function stats(papers,focus) {
    const groups=new Map();
    for (const p of papers) {
      const group=JSON.stringify(sameGroup(p));
      if (!groups.has(group)) groups.set(group,[]);
      groups.get(group).push(p);
    }
    const rows=[];
    for (const group of groups.values()) for (const t of focus) {
      const reviewed=group.filter(p=>p.reviewedTopicIds.includes(t.id));
      const hit=reviewed.filter(p=>p.items.some(q=>q.topicId===t.id)).length;
      const matches=group.flatMap(p=>p.items.filter(q=>q.topicId===t.id).map(q=>({p,q})));
      if (reviewed.length||matches.length) rows.push({topic:t,scope:group[0],reviewed:reviewed.length,hit,matches,
        years:[...new Set(reviewed.map(p=>p.year))].sort((a,b)=>a-b)});
    }
    return rows;
  }
  function el(tag,text) {const e=document.createElement(tag);if(text!=null)e.textContent=text;return e;}
  function render(ctx) {
    const box=el('section');box.className='school-exams';
    box.append(el('h2','期中与期末试卷'));
    for(const {paper,item,url} of ctx.publicTerms||[]){
      const a=el('a','原卷第 '+item.no+' 题');a.href=url;a.target='_blank';a.rel='noopener';
      const row=el('article');row.append(el('strong',item.topic+' · '+paper.year+' 年 '+paper.exam),
        el('p',item.section+' · '+item.score+' / '+paper.fullScore+' 分（'+(100*item.score/paper.fullScore).toFixed(2)+'%） · '+item.prompt),a);
      box.append(row);
    }
    const results=el('div'),manage=el('details'),summary=el('summary','管理本机校卷样本'),msg=el('p'),inventory=el('div');
    manage.className='school-paper-manage';msg.setAttribute('role','status');
    const status=el('p','使用本校已授权的匿名试卷标注。模板中的 reviewedTopicIds 只填写逐题核对过全卷的知识点，未出现也应保留编号。可导入期中、期末、中考和高考卷。题位可选填 meanScore 与 students（实测均分和人数），practice 与 solution（获授权的题面和解法，可随题单打印）。样本保存在当前账号的本机浏览器。');
    const template=el('button','下载标注模板');template.type='button';
    const sampleTopic=ctx.topics[0] || Object.values(ctx.byId).find(t=>(t.subject||'math')===ctx.subject);
    template.onclick=()=>{
      const example={school:'请填写学校',paper:'请填写真实试卷名称',grade:Number(ctx.grade||sampleTopic?.grade||7),term:'上',examType:'期中',
        year:new Date().getFullYear(),subject:ctx.subject,source:'请填写原卷文件名或地址',fullScore:100,
        reviewedTopicIds:[], items:[{no:'1',topicId:sampleTopic.id,score:4}]};
      const a=el('a');a.download='校卷标注模板.json';a.href=URL.createObjectURL(new Blob([JSON.stringify(example,null,2)],{type:'application/json'}));
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
    };
    const label=el('label','导入已核试卷　'),input=el('input');input.type='file';input.accept='.json,application/json';label.append(input);
    input.onchange=async()=>{
      const file=input.files[0];if(!file)return;
      try {
        if(file.size>2e6)throw Error('每个文件最多 2 MB。');
        const raw=JSON.parse(await file.text()), list=Array.isArray(raw)?raw:[raw];
        if (!list.length||list.length>200)throw Error('一次请导入 1–200 套试卷。');
        const clean=list.map(p=>validate(p,ctx));
        if(clean.some(p=>p.school==='请填写学校'||p.paper==='请填写真实试卷名称'||p.source==='请填写原卷文件名或地址'))throw Error('请先用真实试卷资料替换模板示例。');
        const merged=new Map(read().map(p=>[id(p),p]));
        clean.forEach(p=>merged.set(id(p),p));
        write([...merged.values()]);draw();ctx.onChange?.();msg.textContent='已保存 '+new Set(clean.map(id)).size+' 套试卷。';
        win.SiyuePlatform?.event('school_paper_updated',{subject:ctx.subject});
      } catch(e){msg.textContent='导入失败。'+e.message;} finally{input.value='';}
    };
    function draw() {
      let papers;
      try {papers=read().filter(p=>p.subject===ctx.subject);}catch {results.textContent='无法读取本机校卷样本。';return;}
      results.replaceChildren();inventory.replaceChildren();
      const rows=stats(papers.filter(p=>['期中','期末'].includes(p.examType)&&(!ctx.grade||p.grade===Number(ctx.grade))),ctx.topics);
      if(!rows.length)results.append(el('p',ctx.topics.length?'尚无本机导入的可比样本。历史出现率与实测难度待补。':'本次记录没有待对应的薄弱点。'));
      for(const row of rows){
        const p=row.scope,article=el('article');
        article.append(el('strong',row.topic.name+' · '+p.school+' '+p.grade+'年级'+p.term+'学期 '+p.examType));
        if(row.reviewed)article.append(el('p',row.years.join('、')+' 年样本 · 命中 '+row.hit+' / '+row.reviewed+' 套全卷核查试卷'+(row.reviewed>1?' · 历史出现率 '+(100*row.hit/row.reviewed).toFixed(1)+'%':' · 仅一套，暂不估计出现概率')));
        for(const {p:paper,q} of row.matches)article.append(el('p',paper.year+' 年 '+paper.paper+' · 第 '+q.no+' 题 · '+q.score+' / '+paper.fullScore+' 分（'+(100*q.score/paper.fullScore).toFixed(2)+'%） · '+(q.students?'实测难度系数 '+(q.meanScore/q.score).toFixed(2)+'（均分 '+q.meanScore+'，'+q.students+' 人）':'实测难度待补')+' · 来源：'+paper.source));
        results.append(article);
      }
      if(rows.length)results.append(el('p','历史出现率只描述已核对的可比试卷。难度系数用样本平均得分除以题目满分，值越高表示这批学生得分越容易。'));
      for(const paper of papers){
        const line=el('p',paper.year+' · '+paper.school+' · '+paper.paper+'　'),rm=el('button','移除该卷');rm.type='button';
        rm.onclick=()=>{try{write(read().filter(p=>id(p)!==id(paper)));draw();ctx.onChange?.();msg.textContent='已移除该卷。';win.SiyuePlatform?.event('school_paper_updated',{subject:ctx.subject});}catch{msg.textContent='移除失败。';}};line.append(rm);inventory.append(line);
      }
    }
    manage.append(summary,status,template,label,msg,inventory);box.append(results,manage);draw();return box;
  }
  function matches(ctx) {
    const focus=new Set(ctx.topics.map(t=>t.id));
    let papers;try{papers=read();}catch{return [];}
    return papers.filter(p=>p.subject===ctx.subject && (['中考','高考'].includes(p.examType)||!ctx.grade||p.grade===Number(ctx.grade))).flatMap(p=>{
      const school=['期中','期末'].includes(p.examType);
      const paper={...p, sourceId:id(p), exam:p.school+' · '+p.paper+'（'+p.examType+'）',category:school?'school':'entrance'};
      let url='';try {const u=new URL(p.source);if(['http:','https:'].includes(u.protocol))url=u.href;}catch{}
      return p.items.filter(q=>focus.has(q.topicId)).map(q=>({paper,item:{...q,topic:ctx.byId[q.topicId]?.name||q.topicId,
        section:'校区原卷标注',prompt:q.practice||''},source:{label:'校区标注 · '+p.source},url}));
    });
  }
  win.SiyueSchoolExams={render,validate,stats,matches};
})(typeof window==='undefined'?globalThis:window);
