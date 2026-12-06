const h = React.createElement;
const {Button, Input, Select, Table, Tag, Drawer, Checkbox, ConfigProvider, Space} = antd;
const initial = [
 ['A','数学','七年级上册','相反数','待登记'],['B','英语','七年级上册','一般现在时','已登记'],
 ['C','数学','九年级上册','配方法','已加入线索池'],['D','物理','八年级上册','速度的计算','待登记'],
 ['E','语文','七年级上册','记叙顺序','已登记'],['F','数学','九年级上册','直接开平方法','待登记']
].map(([key,subject,grade,focus,status])=>({key,subject,grade,focus,status,name:status==='待登记'?'':'示例学生 '+key,note:''}));
function icon(key) {
 const paths={records:'M4 4h16v16H4zM8 9h8M8 13h8M8 17h5',leads:'M3 20v-2c0-3 3-5 7-5s7 2 7 5v2M15 5a4 4 0 0 1 0 7M5 8a4 4 0 1 0 8 0 4 4 0 1 0-8 0',home:'m2 11 10-8 10 8M5 10v11h5v-7h4v7h5V10'};
 return h('svg',{viewBox:'0 0 24 24','aria-hidden':true},h('path',{d:paths[key]}));
}
function App(){
 const [rows,setRows]=React.useState(initial),[view,setView]=React.useState('records'),[q,setQ]=React.useState(''),[subject,setSubject]=React.useState('全部'),[draft,setDraft]=React.useState(null),[error,setError]=React.useState(''),[message,setMessage]=React.useState('');
 const label=view==='records'?'诊断记录':'线索池';
 const filtered=rows.filter(r=>(view==='records'||r.status==='已加入线索池')&&(subject==='全部'||r.subject===subject)&&[r.name,'示例 '+r.key,r.focus].some(v=>v.includes(q.trim())));
 const open=r=>{setError('');setMessage('');setDraft({...r,lead:r.status==='已加入线索池'});};
 const save=()=>{if(!draft.name.trim()){setError('请输入用于预览的学生称呼');return;}
   setRows(rows.map(r=>r.key===draft.key?{...r,name:draft.name.trim(),note:draft.note,status:draft.lead?'已加入线索池':'已登记'}:r));setMessage('已更新这条示例记录');setDraft(null);};
 const nav=(key,text)=>h('button',{type:'button','aria-current':view===key?'page':undefined,onClick:()=>{setView(key);setQ('');setSubject('全部');setMessage('')}},icon(key),text);
 const columns=[
 {title:'学生 / 记录',key:'id',render:(_,r)=>h('strong',null,r.name||'示例 '+r.key)},
 {title:'科目',dataIndex:'subject'},{title:'学期',dataIndex:'grade'},{title:'复核知识点',dataIndex:'focus'},
 {title:'登记状态',key:'status',render:(_,r)=>h(Tag,{color:({'待登记':'gold','已登记':'blue','已加入线索池':'green'})[r.status]},r.status)},
 {title:'操作',key:'open',render:(_,r)=>h(Button,{type:'link',onClick:()=>open(r)},r.status==='待登记'?'登记学生':'查看记录')}];
 return h(React.Fragment,null,
 h('header',{className:'bar'},h('img',{className:'logo',src:'../../assets/icons/siyue-peiyou-logo.png',alt:'思跃培优'}),h('span',{className:'brand'},'学情诊断'),h('div',{className:'trailing'},h(Tag,{color:'blue'},'本地演示'),h('a',{className:'top-link',href:'https://preview.pro.ant.design/list/table-list/',target:'_blank',rel:'noopener'},'对照官方模板'))),
 h('div',{className:'wrap'},h('nav',{className:'rail','aria-label':'诊断导航'},h('a',{href:'../'},icon('home'),'设计预览'),nav('records','诊断记录'),nav('leads','线索池')),
 h('main',{className:'main'},h('div',{className:'crumb'},'学情诊断　/　'+label),h('div',{className:'title'},h('div',null,h('h1',null,label),h('p',null,'示例学生数据，可试用登记、筛选和线索跟进。'))),
 h('section',{className:'panel filters','aria-label':'筛选记录'},h('label',null,'学生或知识点',h(Input,{allowClear:true,value:q,placeholder:'输入学生称呼或知识点',onChange:e=>setQ(e.target.value)})),
 h('label',null,'科目',h(Select,{value:subject,onChange:setSubject,options:['全部','数学','英语','物理','语文'].map(value=>({value,label:value}))})),h(Button,{onClick:()=>{setQ('');setSubject('全部')}},'重置')),
 h('section',{className:'panel table-panel'},h('div',{className:'panel-head'},h('h2',null,label+'列表'),h('span',null,'共 '+filtered.length+' 条')),message&&h('div',{role:'status',className:'state-line'},message),h(Table,{columns,dataSource:filtered,rowKey:'key',pagination:false,scroll:{x:700},locale:{emptyText:'没有符合条件的示例记录'}})))),
 h(Drawer,{open:Boolean(draft),onClose:()=>setDraft(null),title:draft?.status==='待登记'?'登记学生':'查看记录',size:Math.min(414,window.innerWidth-12),footer:h(Space,null,h(Button,{type:'primary',onClick:save},'保存登记'),h(Button,{onClick:()=>setDraft(null)},'取消'))},draft&&h(React.Fragment,null,
 h('h2',{className:'drawer-heading'},draft.name||'示例 '+draft.key),h('div',{className:'drawer-meta'},h('p',null,draft.subject+' · '+draft.grade),h('p',null,'复核知识点　'+draft.focus)),
 h('label',{className:'field'},'学生称呼',h(Input,{value:draft.name,maxLength:32,placeholder:'例如：示例学生 A',status:error?'error':undefined,onChange:e=>{setDraft({...draft,name:e.target.value});setError('')}})),error&&h('p',{role:'alert'},error),
 h('label',{className:'field'},'跟进备注',h(Input.TextArea,{rows:3,value:draft.note,maxLength:240,placeholder:'记录试听意向或下次沟通安排',onChange:e=>setDraft({...draft,note:e.target.value})})),
 h(Checkbox,{checked:draft.lead,onChange:e=>setDraft({...draft,lead:e.target.checked})},'加入线索池'),h('p',{className:'footnote'},'仅供试用，刷新后恢复示例数据。'))));
}
ReactDOM.createRoot(document.getElementById('app')).render(h(ConfigProvider,{theme:{token:{colorPrimary:'#1766cd',borderRadius:6,fontFamily:'Inter,"PingFang SC","Microsoft YaHei",sans-serif'}}},h(App)));
