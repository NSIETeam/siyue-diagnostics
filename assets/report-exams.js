(function (win) {
  'use strict';
  function element(tag, text) {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    return el;
  }
  function matches(data, subject, topics, grade) {
    const wanted = new Set(topics.map(t => t.id));
    const sources = new Map((data?.sources || []).map(s => [s.id,s]));
    return (data?.papers || []).filter(p => p.subject === subject && (!p.grade || !grade || p.grade===Number(grade))).flatMap(paper =>
      paper.items.filter(item => wanted.has(item.topicId)).map(item => {
        const source = sources.get(paper.sourceId);
        return {paper,item,source,url:source?.url + (item.page ? '#page=' + item.page : '')};
      }));
  }
  function render({topics,subject,data,grade,custom=[]}) {
    const box = element('section'); box.className='report-exams';
    box.append(element('h2','中高考题位与分值'));
    const rows = matches(data,subject,topics,grade).concat(custom).filter(row=>row.paper.category!=='school');
    if (!rows.length) {
      box.append(element('p',topics.length ? '本次薄弱点暂未匹配到已核对的中高考题位。' : '本次没有需要对应考试题位的薄弱点。'));
      return box;
    }
    for (const {paper,item,source,url} of rows) {
      const entry=element('article'), link=element('a','查看原卷第 '+item.no+' 题');
      if (url) {link.href=url;link.target='_blank';link.rel='noopener';}
      entry.append(element('strong',item.topic+' · 第 '+item.no+' 题'),
        element('p',paper.year+' 年 '+paper.exam+' · '+item.section+' · '+item.score+' 分 / 全卷 '+paper.fullScore+' 分（'+(100*item.score/paper.fullScore).toFixed(2)+'%）'),
        element('p',(item.prompt?item.prompt+' · ':'')+source.label));
      if(item.students) entry.append(element('p','实测难度系数 '+(item.meanScore/item.score).toFixed(2)+' · 均分 '+item.meanScore+' / '+item.score+' 分 · '+item.students+' 人'));
      if(url)entry.append(link);
      box.append(entry);
    }
    box.append(element('p','占比按该题整题分值计算。综合题同时考查多个知识点，同一道题的分值只计一次。难度系数以该题实测均分除以题目满分；缺少均分和样本人数的题位暂不估计。'));
    return box;
  }
  win.SiyueReportExams={render,matches};
})(window);
