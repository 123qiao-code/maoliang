const guideItems = [
  ['window','检查门窗、阳台和纱窗'],
  ['room','准备一间安静、可以躲藏的房间'],
  ['supplies','备好食物、饮水、猫砂盆和航空箱'],
  ['household','和同住人商量照护及开支'],
  ['records','向送养人询问饮食习惯和健康记录'],
];
const careKinds = ['体重','饮食','看诊','疫苗或驱虫','日常观察'];
let searchQuery = '';

function toolCard(path,title,note) {
  return '<a class="tool-tile" href="' + path + '"><h2>' + title + '</h2>' + para(note) + '</a>';
}
function fieldDate(label,name,value = '') {
  return input(label,name,'type="date" required' + (value ? ' value="' + esc(value) + '"' : ''));
}
function renderGuide() {
  const answers = [
    ['刚到家怎么布置？','把饮水和猫砂盆分开放，准备一个可以躲藏的窝。让猫咪先熟悉一个房间，再慢慢探索。'],
    ['见送养人前可以问什么？','了解猫咪的饮食、作息、健康记录、性格和与其他动物相处的情况。提前谈好交接及回访安排。'],
    ['家里已有猫怎么办？','先准备独立空间和用具。让猫咪逐渐熟悉彼此的气味和声音，再安排短时间、有看护的接触。'],
  ];
  return shell('养猫工具','给小猫准备一个家','领养前可以逐项准备。清单会保存在当前浏览器。',
    '<div class="tool-grid">' + toolCard('#tracker','照护手账','记录小猫的体重、饮食和看诊。') + toolCard('#report','发现流浪猫','记录观察线索，日后可以回来查看。') + toolCard('#ask','问猫良','查找领养、公益活动和云养常见问题。') + '</div>' +
    group('领养前准备清单','<p class="note">' + guideItems.filter(([key]) => state.guide.includes(key)).length + ' / ' + guideItems.length + ' 项已完成</p><ul class="check-list">' + guideItems.map(([key,title]) => '<li><p>' + title + '</p>' + btn('guide-check',key,state.guide.includes(key) ? '已完成' : '标记完成',state.guide.includes(key)) + '</li>').join('') + '</ul>') +
    group('到家后的头几天',answers.map(([title,text]) => '<details><summary>' + title + '</summary>' + para(text) + '</details>').join('')));
}

function renderTracker(item,action) {
  if (!item) {
    const cards = state.pets.map(pet => toolCard(joinPath('tracker',pet.id),esc(pet.name),pet.birthday ? '生日或纪念日 · ' + pet.birthday : '查看这只猫的照护记录'));
    return shell('照护手账','记下小猫的一天天','为自己的猫建立本机手账，记录日常和接下来的照护待办。',
      (cards.length ? '<div class="tool-grid">' + cards.join('') + '</div>' : '') +
      group('新增我的猫咪',form('pet','',input('猫咪名字','name','required maxlength="24"') + input('生日或到家纪念日（选填）','birthday','type="date"') + area('照护备注（选填）','note','maxlength="240" placeholder="例如：平时吃的猫粮、喜欢的玩具"'),'建立照护手账')),link('#guide','回到养猫工具'));
  }
  const pet = find(state.pets,item);
  if (!pet) return missing();
  const reminders = state.reminders.filter(entry => entry.pet === item).sort((a,b) => Number(a.done) - Number(b.done) || a.when.localeCompare(b.when));
  const logs = state.petLogs.filter(entry => entry.pet === item).sort((a,b) => b.when.localeCompare(a.when));
  const label = pet.birthday ? '生日或纪念日 · ' + pet.birthday : '把小猫的日常记下来。';
  const current = logs.find(entry => entry.kind === '体重' && entry.weight);
  const history = logs.length ? '<ul class="record-list">' + logs.map(entry => '<li><div><strong>' + esc(entry.kind) + (entry.weight ? ' · ' + esc(entry.weight) + ' kg' : '') + '</strong> <small>' + esc(entry.when) + '</small>' + para(entry.note) + '</div></li>').join('') + '</ul>' : empty('还没有照护记录。');
  const tasks = reminders.length ? '<ul class="check-list">' + reminders.map(entry => '<li><div><strong>' + esc(entry.title) + '</strong>' + para(entry.when + ' · ' + (entry.done ? '已完成' : entry.when < isoDate() ? '已过期' : entry.when === isoDate() ? '今天' : '待完成')) + '</div>' + btn('reminder-toggle',entry.id,entry.done ? '重新打开' : '标记完成',entry.done) + '</li>').join('') + '</ul>' : empty('暂时没有待办。');
  return shell('照护手账',esc(pet.name),label,
    (pet.note ? '<p class="note long-text">' + esc(pet.note) + '</p>' : '') +
    (current ? '<p class="note">最近一次体重 ' + esc(current.weight) + ' kg · ' + esc(current.when) + '</p>' : '') +
    '<div class="two-panels">' +
    group('照护记录',history + '<details' + (action === 'log' ? ' open' : '') + '><summary>添加一条记录</summary>' + form('pet-log',item,select('记录类型','kind',careKinds) + fieldDate('记录日期','when',isoDate()) + input('体重（kg，体重记录填写）','weight','type="number" min="0.1" max="30" step=".01"') + area('观察或备注','note','maxlength="360"'),'保存照护记录') + '</details>') +
    group('照护待办',tasks + '<details' + (action === 'reminder' ? ' open' : '') + '><summary>新增待办</summary>' + para('到期状态会在手账内更新。') + form('reminder',item,input('待办事项','title','required maxlength="55" placeholder="例如：记录复诊日期"') + fieldDate('计划日期','when'),'添加待办') + '</details>') +
    '</div>',link('#tracker','我的猫咪'));
}

function renderReport(item) {
  if (item) {
    const report = find(state.reports,item);
    if (!report) return missing();
    return shell('发现流浪猫','发现记录',report.when + ' · ' + report.area,group('线索详情','<dl class="fact-list">' + meta('记录编号',report.id.slice(0,8).toUpperCase()) + meta('观察情况',report.status) + meta('记录状态','已保存在本机') + '</dl>' + para(report.body) + attachmentView(report.attachment)),link('#report','返回发现记录'));
  }
  return shell('发现流浪猫','在路上遇见了它','记下时间、附近地标和你观察到的情况。记录保存在这台设备。',
    '<div class="two-panels">' + group('记录线索',form('report','',fieldDate('发现日期','when',isoDate()) + input('附近地标或大致区域','area','required maxlength="80"') + select('观察情况','status',['日常观察','疑似走失','疑似受伤','其他']) + area('外观和现场情况','body','required maxlength="500"') + upload,'保存发现记录')) +
    group('我的发现记录','<p class="note">请保持安全距离。遇到明显受伤的猫，可联系附近的动物救助组织或宠物医院。</p>' + (state.reports.length ? '<ul class="record-list">' + state.reports.map(report => '<li>' + esc(report.when + ' · ' + report.area) + link(joinPath('report',report.id),'查看记录','text-button') + '</li>').join('') + '</ul>' : empty('还没有发现记录。'))) + '</div>',link('#guide','养猫工具'));
}

function dayKey(value) {
  const parts = String(value).match(/\d+/g) || [];
  return parts.slice(0,3).map(part => part.padStart(2,'0')).join('-');
}

function renderInbox() {
  const rows = [
    ...state.applications.map(record => [record.date,'领养申请','已保存 · ' + record.cat,joinPath('adopt',record.item,'apply')]),
    ...state.bookings.map(record => [record.date,'公益活动',record.title + ' · ' + record.slot,joinPath('events',record.item)]),
    ...state.supports.map(record => [record.date,'云养凭证',record.cat + ' · ' + record.purpose,joinPath('receipt',record.id)]),
    ...state.reports.map(report => [report.when,'发现记录',report.area,joinPath('report',report.id)]),
    ...Object.entries(state.messages).flatMap(([item,messages]) => {
      const last = messages.at(-1);
      const cat = find(allCats(),item);
      return last && (cat || item === 'platform') ? [[last.date,'会话',cat ? cat.name + '的送养人 · ' + messages.length + ' 条' : '志愿者咨询 · ' + messages.length + ' 条',cat ? joinPath('adopt',item,'message') : '#contact']] : [];
    }),
  ].sort((a,b) => dayKey(b[0]).localeCompare(dayKey(a[0])));
  return shell('个人中心','消息与进度','在这里回看你已经参与的事。',group('本机活动记录',rows.length ? '<ul class="record-list">' + rows.map(([when,type,title,url]) => '<li><div>' + tag(type) + '<strong class="row-title">' + esc(title) + '</strong>' + para(when) + '</div>' + link(url,'查看详情','text-button') + '</li>').join('') + '</ul>' : empty('还没有参与记录。可以先认识几只待领养的猫咪。') + primary('#adopt','看看待领养猫咪')),link('#me','我的猫良'));
}

function renderSearch() {
  const keywords = searchQuery.toLowerCase().split(/\s+/).filter(Boolean);
  const entries = [
    ...allCats().map(cat => [cat.name,'领养档案',cat.age + ' · ' + cat.area + ' · ' + cat.traits,joinPath('adopt',cat.id)]),
    ...api.careCats.map(cat => [cat.name,'庄园小猫',cat.story,joinPath('care',cat.id)]),
    ...api.events.map(event => [event.title,'公益活动',event.type + ' · ' + event.about,joinPath('events',event.id)]),
    ...posts().map(post => [post.title,'社区故事',post.topic + ' · ' + post.body,joinPath('stories',post.id)]),
    ['养猫指南','养猫工具','新手准备、领养清单和适应环境','#guide'],
    ['照护手账','养猫工具','体重、健康记录、看诊与待办','#tracker'],
    ['发现流浪猫','养猫工具','附近地标、观察和救助线索','#report'],
    ['资金公示','庄园云养','猫粮、猫砂、保险和就医资助','#funds'],
  ];
  const matches = keywords.length ? entries.filter(entry => keywords.every(word => entry.slice(0,3).join(' ').toLowerCase().includes(word))) : [];
  const results = !keywords.length ? '<div class="inline-row">' + [ ['找猫领养','#adopt'],['公益活动','#events'],['日常照护','#guide'] ].map(([title,path]) => link(path,title)).join('') + '</div>' :
    para('找到 ' + matches.length + ' 条结果') + (matches.length ? '<ul class="record-list">' + matches.map(([title,type,summary,url]) => '<li><div>' + tag(type) + '<strong class="row-title">' + esc(title) + '</strong>' + para(summary.length > 88 ? summary.slice(0,88) + '…' : summary) + '</div>' + link(url,'打开','text-button') + '</li>').join('') + '</ul>' : empty('没有找到匹配内容，可以试试猫咪名字或换一个关键词。'));
  return shell('全站搜索','你想找什么？','可以搜猫咪档案、活动、故事和养猫工具。',group('搜索',form('site-search','',input('关键词','query','type="search" required maxlength="80" value="' + esc(searchQuery) + '" placeholder="例如：栗子、开放日、体重"'),'搜索') + results));
}

const extraForms = {
  'site-search':data => { searchQuery = data.query; render(); document.querySelector('[name="query"]').focus(); },
  pet:data => {
    const item = id();
    state.pets.unshift({...data,id:item});
    persist('猫咪手账已建立');
    go(joinPath('tracker',item));
  },
  'pet-log':(data,item) => {
    if (!find(state.pets,item)) return;
    if (data.kind === '体重' && !data.weight) { notify('请填写这次测得的体重。'); return; }
    if (data.kind !== '体重' && !data.note) { notify('请填写这次的观察或备注。'); return; }
    state.petLogs.unshift({...data,weight:data.kind === '体重' ? data.weight : '',id:id(),pet:item});
    persist('照护记录已保存');
    go(joinPath('tracker',item,'log'));
  },
  reminder:(data,item) => {
    if (!find(state.pets,item)) return;
    state.reminders.unshift({...data,id:id(),pet:item,done:false});
    persist('待办已添加');
    go(joinPath('tracker',item,'reminder'));
  },
  report:async data => {
    const item = id();
    const attachment = await readAttachment(data.media);
    delete data.media;
    state.reports.unshift({...data,attachment,id:item});
    persist('发现记录已保存');
    go(joinPath('report',item));
  },
};
const extraActions = {
  'guide-check':item => {
    if (guideItems.some(([key]) => key === item)) toggle('guide',item,'准备事项已完成','准备事项已重新打开','/guide/' + item);
  },
  'reminder-toggle':item => {
    const entry = find(state.reminders,item);
    if (!entry) return;
    entry.done = !entry.done;
    persist(entry.done ? '待办已完成' : '待办已重新打开');
    render();
    if (signingIn()) api.request('PATCH','/reminders/' + item,{done:entry.done},{auth:true}).catch(error => notify(error.message));
  },
};

