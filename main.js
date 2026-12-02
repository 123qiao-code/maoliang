const key = 'maoliang-demo-v2';
const defaults = {profile:'', favorites:[], applications:[], messages:{}, bookings:[], supports:[], comments:{}, likes:[], guide:[], pets:[], petLogs:[], reminders:[], reports:[]};
let state;
try {
  state = {...defaults, ...JSON.parse(localStorage.getItem(key) || '{}')};
} catch {
  state = {...defaults};
}
const home = document.querySelector('#home-page');
const page = document.querySelector('#route-page');
const toast = document.querySelector('#toast');
const money = n => Number(n).toLocaleString('zh-CN', {minimumFractionDigits:2, maximumFractionDigits:2});
const date = () => new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'medium'}).format(new Date());
const isoDate = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
const id = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
let toastTimer;
let chat = [];
let supportDraft;
let adoptionQuery = '';
let adoptionSex = '';
let topic = '全部';
let activityType = '全部';
const selectedEventSlots = new Map();

function notify(message) {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.hidden = false;
  toastTimer = setTimeout(() => { toast.hidden = true; }, 3300);
}
// 全局兜底：未捕获异常时给出友好提示（不阻断浏览器默认的错误日志）
window.onerror = () => {
  notify('网络开小差了');
};
function persist(message) {
  try {
    localStorage.setItem(key, JSON.stringify(state));
    notify(message);
  } catch {
    notify(message + '。当前浏览器无法持久保存，本次打开期间可查看。');
  }
}
// 把服务端返回的个人数据合并进本地态，并同步点赞/评论聚合字段
function applyAccountState(me) {
  Object.assign(state, {
    profile: me.profile, favorites: me.favorites, applications: me.applications,
    messages: me.messages, bookings: me.bookings, supports: me.supports,
    guide: me.guide, pets: me.pets, petLogs: me.petLogs, reminders: me.reminders,
    reports: me.reports, signedIn: true,
  });
  syncLikesComments();
  try { localStorage.setItem(key, JSON.stringify(state)); } catch {}
}
function syncLikesComments() {
  state.likes = api.posts.filter(post => post.liked).map(post => post.id);
  state.comments = {};
  for (const post of api.posts) {
    if (post.comments && post.comments.length) state.comments[post.id] = post.comments;
  }
}
// 登录后（token 变化时）：重新拉取带 token 的公开内容与个人数据
async function syncAccount() {
  const me = await api.request('GET', '/me/state', undefined, { auth: true });
  const [cats, posts] = await Promise.all([
    api.request('GET', '/cats', undefined, { auth: true }),
    api.request('GET', '/posts', undefined, { auth: true }),
  ]);
  api.cats = cats;
  api.posts = posts;
  applyAccountState(me);
}
const allCats = () => api.cats;
const posts = () => api.posts;
const find = (arr, item) => arr.find(entry => entry.id === item);
const joinPath = (group, item, action) => '#' + [group,item,action].filter(Boolean).join('/');
const icon = name => '<svg class="spring-icon" aria-hidden="true" viewBox="0 0 16 16"><use href="#icon-' + name + '"></use></svg>';
const link = (url, text, style = 'secondary') => '<a class="' + style + (style === 'primary' ? ' icon-control' : '') + '" href="' + url + '">' + (style === 'primary' ? icon('paw') : '') + text + '</a>';
const primary = (url, text) => link(url,text,'primary');
const tag = value => '<span class="pill">' + esc(value) + '</span>';
const para = value => '<p class="long-text">' + esc(value) + '</p>';
const empty = text => '<p class="empty">' + text + '</p>';
const buttonIcons = {favorite:'bookmark', like:'heart', share:'share'};
const btn = (action, item, text, pressed = null) => {
  const name = Object.hasOwn(buttonIcons,action) ? buttonIcons[action] : '';
  return '<button type="button" class="secondary' + (name ? ' icon-control' : '') + '" data-action="' + action + '" data-item="' + item + '"' + (pressed === null ? '' : ' aria-pressed="' + pressed + '"') + '>' + (name ? icon(name) : '') + text + '</button>';
};
const input = (label, name, options = '') => '<label>' + label + '<input name="' + name + '" ' + options + '></label>';
const area = (label, name, options = '') => '<label>' + label + '<textarea name="' + name + '" rows="4" ' + options + '></textarea></label>';
const select = (label, name, items, selected) => '<label>' + label + '<select name="' + name + '" required>' + items.map(item => '<option' + (item === selected ? ' selected' : '') + '>' + esc(item) + '</option>').join('') + '</select></label>';
const upload = '<label>照片或短视频（选填）<input name="media" type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"><small>单个文件，最大 1 MB。</small></label>';
const form = (name, item, fields, submit) => '<form class="site-form" data-form="' + name + '" data-item="' + item + '">' + fields + '<button class="primary icon-control" type="submit">' + icon('check') + submit + '</button></form>';
const group = (title, markup) => '<section class="panel"><h2>' + title + '</h2>' + markup + '</section>';
const meta = (label, value) => '<div><dt>' + label + '</dt><dd>' + esc(value) + '</dd></div>';
const list = items => '<ul class="clean-list">' + items.map(item => '<li>' + esc(item) + '</li>').join('') + '</ul>';
function picture(item) {
  if (item.attachment?.type.startsWith('image/')) return '<div class="picture">' + attachmentView(item.attachment) + '</div>';
  if (item.photo && /^[a-z-]+$/.test(item.photo)) {
    return '<div class="picture demo-picture"><img src="assets/demo-cats/' + item.photo + '.webp" alt="' + esc(item.alt) + '" width="380" height="508" loading="lazy" decoding="async"><span class="demo-picture-label">示意照片</span></div>';
  }
  if (item.image === 'chestnut') return '<div class="picture"><img src="assets/photo.jpg" alt="栗子档案示意图" loading="lazy"></div>';
  if (['sesame','nori','peach'].includes(item.image)) return '<div class="picture cat-photo ' + item.image + '" role="img" aria-label="' + esc(item.name || '猫咪') + '的示意图"></div>';
  return '<div class="picture picture-fallback"><img src="assets/cutout-adopt.webp" alt="" loading="lazy"></div>';
}
// 首页「待领养猫咪」列表：动态渲染前三只（sprite 头像或真实照片）
function homePortrait(cat) {
  if (cat.attachment && cat.attachment.type && cat.attachment.type.startsWith('image/')) {
    return '<span class="b-portrait" style="background-image:url(' + esc(cat.attachment.url) + ');background-size:cover;background-position:center"></span>';
  }
  if (cat.photo && /^[a-z-]+$/.test(cat.photo)) {
    return '<span class="b-portrait" style="background-image:url(assets/demo-cats/' + cat.photo + '.webp);background-size:cover;background-position:center"></span>';
  }
  const cls = ['sesame','nori','peach'].includes(cat.image) ? cat.image : 'sesame';
  return '<span class="b-portrait ' + cls + '"></span>';
}
function homeCatItem(cat) {
  return '<a href="' + joinPath('adopt', cat.id) + '">' + homePortrait(cat) +
    '<span><strong>' + esc(cat.name) + '</strong><small>' + esc(cat.age) + ' · ' + esc(cat.traits) + '</small></span>' +
    '<span class="card-mark">' + icon('paw') + '</span></a>';
}
function renderHomeCats() {
  const list = document.querySelector('.b-cat-list');
  if (!list) return;
  const cats = api.cats.slice(0, 3);
  if (!cats.length) return; // 无数据时保留静态回退内容
  list.innerHTML = cats.map(homeCatItem).join('');
}
const sectionArtwork = {
  adopt: 'adopt',
  care: 'care',
  events: 'events',
  stories: 'stories',
  guide: 'tools',
  ask: 'ask',
};
const sectionSlogans = {
  events: '以爱为桥，让流浪猫咪拥有温暖归宿。',
  care: '一份善意投喂，点亮猫咪的小世界。',
  funds: '一碗猫粮、一袋猫砂，每一份照护都有迹可循。',
  stories: '故事有温度，陪伴有力量。',
  guide: '实用养猫指南，陪你从容照顾毛孩子。',
  tracker: '今天多喝了一点水，也值得在手账里记一笔。',
  report: '多留意一眼，就多一份了解它处境的线索。',
  ask: '第一次照顾小猫，有些拿不准的事，尽管问。',
  contact: '有想了解的事，可以从留下一句话开始。',
  about: '把一个个安静的角落，留给还在等家的小猫。',
};
function shell(name, title, note, body, controls = '', feature) {
  const currentRoute = location.hash.slice(1);
  const section = feature?.art || (Object.hasOwn(sectionArtwork,currentRoute) ? sectionArtwork[currentRoute] : '');
  const actions = controls ? '<div class="route-actions">' + controls + '</div>' : '';
  const slogan = Object.hasOwn(sectionSlogans,currentRoute) ? '<p class="slogan">' + sectionSlogans[currentRoute] + '</p>' : '';
  const intro = (feature?.parent ? '<p class="route-kicker">' + name + '</p>' : '') + '<h1 tabindex="-1">' + title + '</h1>' + (note ? para(note) : '') + slogan;
  const heading = section
    ? '<div class="route-heading illustrated' + (feature ? ' concept-heading' : '') + '" data-art="' + section + '"><div>' + intro + actions + '</div><img class="route-art" src="assets/cutout-' + section + '.webp" alt="" width="510" height="420" decoding="async"></div>'
    : '<div class="route-heading"><div>' + intro + '</div>' + actions + '</div>';
  const crumb = feature?.parent ? link(feature.parent,name,'') + '<span>/</span><span>' + title + '</span>' : name;
  return '<section class="route wrap"><div class="crumb">' + link('#home','首页','') + '<span>/</span>' + crumb + '</div>' + heading + body + '</section>';
}
function card(item, href, info, label) {
  return '<a class="module-card" href="' + href + '">' + picture(item) + '<div class="module-copy"><span class="card-mark">' + icon('paw') + '</span>' + (label ? tag(label) : '') + '<h2>' + esc(item.name) + '</h2>' + para(info) + '</div></a>';
}
function detail(item, details, actions) {
  return '<div class="detail-grid">' + picture(item) + '<div class="detail-copy">' + details + '<div class="actions">' + actions + '</div></div></div>';
}
function filteredAdoptionCats() {
  return allCats().filter(cat => (!adoptionSex || cat.sex === adoptionSex) &&
    [cat.name,cat.age,cat.traits,cat.area].some(value => value.includes(adoptionQuery)));
}
function renderAdopt(item, action, filtered) {
  if (!item) {
    const results = filtered.length
      ? renderAdoptionBook(filtered)
      : empty('暂时没有符合条件的小猫，试试清除筛选。');
    return shell('领养','它们正在等家','看清小猫的生活习惯和送养条件，再决定要不要见面。','<form class="filter" data-form="filter-adopt"><label>搜索猫咪<input type="search" name="query" value="' + esc(adoptionQuery) + '" placeholder="名字 / 性格 / 区域"></label><label>性别<select name="sex"><option value="">全部</option><option' + (adoptionSex === '公' ? ' selected' : '') + '>公</option><option' + (adoptionSex === '母' ? ' selected' : '') + '>母</option></select></label><button class="primary">筛选</button>' + (adoptionQuery || adoptionSex ? '<button type="button" class="secondary" data-action="reset-adopt">清除筛选</button>' : '') + '</form><p class="result-count">共 ' + filtered.length + ' 份档案</p>' + results + group('领养流程','<ol class="steps"><li>查看档案与送养要求</li><li>和送养人沟通</li><li>安排见面</li><li>确认领养与回访</li></ol>'),primary('#publish-cat','发布送养'));
  }
  const cat = find(allCats(),item);
  if (!cat) return missing();
  const back = link(joinPath('adopt',cat.id),'返回档案');
  if (action === 'apply') {
    const existing = state.applications.find(record => record.item === item);
    if (existing) {
      return shell('领养申请','申请已保存','申请已提交，送养方处理后会更新状态。',group('申请进度',tag(existing.status || '待处理') + '<dl class="fact-list">' + meta('猫咪',cat.name) + meta('填写日期',existing.date) + meta('称呼',existing.name) + '</dl>' + para(existing.plan) + '<div class="actions">' + link('#inbox','查看消息与进度') + '</div>'),back);
    }
    return shell('领养申请','申请领养' + esc(cat.name),'请使用示例资料，填写你会怎样为小猫准备新家。',group('领养信息',form('apply',item,input('称呼','name','required maxlength="24" autocomplete="name"') + input('示例联系方式','contact','required maxlength="60" placeholder="例如：演示联系人"') + input('所在城市（选填）','city','maxlength="40"') + select('同住人是否知情','household',['暂未沟通','已经知情','独自居住']) + area('居住环境和照护安排','plan','required maxlength="500"') + '<label class="check"><input name="consent" type="checkbox" required>我已阅读送养条件。</label>','保存演示申请')),back);
  }
  if (action === 'message') {
    const messages = state.messages[item] || [];
    return shell('领养沟通','与' + esc(cat.name) + '的送养人沟通','演示会话保存在这台设备。',group('会话','<div class="thread"><div class="bubble"><small>送养人 · 示例</small><p>你好，可以先聊聊你想了解的照护情况和见面安排。</p></div>' + messages.map(m => '<div class="bubble mine"><small>' + esc(m.date) + '</small>' + para(m.body) + '</div>').join('') + '</div>' + form('message',item,area('输入留言','body','required maxlength="500"'),'发送本机留言')),back);
  }
  if (action) return missing();
  const favorite = state.favorites.includes(item);
  return shell('领养档案',esc(cat.name),cat.area,detail(cat,tag(cat.status) + '<dl class="fact-list">' + meta('年龄',cat.age) + meta('性别',cat.sex) + meta('性格',cat.traits) + meta('健康记录',cat.health) + '</dl>' + para(cat.story),primary(joinPath('adopt',item,'apply'),'申请领养') + link(joinPath('adopt',item,'message'),'联系送养人') + btn('favorite',item,favorite ? '已收藏' : '收藏',favorite) + btn('share',item,'分享档案')) + group('送养条件',para(cat.needs)) + (cat.attachment?.type.startsWith('video/') ? group('猫咪视频',attachmentView(cat.attachment)) : ''),link('#adopt','全部领养档案'));
}
function publishCat() {
  return shell('领养','发布送养','填写小猫档案和照护要求，本机演示中新档案会显示在领养列表。',group('猫咪档案',form('cat','',input('猫咪名字','name','required maxlength="24"') + input('年龄','age','required maxlength="25" placeholder="例如：约 2 岁"') + select('性别','sex',['公','母','待确认']) + input('寄养区域','area','required maxlength="60"') + input('性格特点','traits','required maxlength="60"') + input('健康记录','health','required maxlength="100" placeholder="可填写待确认"') + area('猫咪的故事','story','required maxlength="500"') + area('送养条件','needs','required maxlength="500"') + upload,'发布本机档案')),link('#adopt','返回领养'));
}
function renderCare(item, action) {
  if (!item) {
    const cards = api.careCats.map(cat => card(cat,joinPath('care',cat.id),cat.age + ' · ' + cat.code,'猫良生态庄园')).join('');
    return shell('庄园云养','庄园里的小猫','查看猫咪近况，选择想支持的日常照护项目。','<div class="module-grid care-grid">' + cards + '</div>',link('#funds','查看资金公示'));
  }
  const cat = find(api.careCats,item);
  if (!cat) return missing();
  if (action === 'confirm' && supportDraft?.item === item) {
    return shell('庄园云养','确认模拟资助','这笔记录仅保存到当前设备。',group('资助明细','<dl class="fact-list">' + meta('猫咪',cat.name) + meta('用途',supportDraft.purpose) + meta('金额','¥' + money(supportDraft.amount)) + '</dl>' + form('confirm-support',item,'','确认并生成模拟凭证')),link(joinPath('care',item),'返回修改'));
  }
  return shell('庄园云养',esc(cat.name),cat.code + ' · ' + cat.age,detail(cat,tag('庄园照护') + para(cat.story) + '<dl class="fact-list">' + meta('健康近况',cat.health) + '</dl>',link('#funds','查看资金公示')) + '<div class="two-panels">' + group('养护记录',list(cat.notes)) + group('选择资助项目',form('support',item,select('资助用途','purpose',purposes) + '<fieldset><legend>金额</legend><div class="amounts">' + [20,30,50,100,'自定义'].map((value,index) => '<label><input type="radio" name="amount" value="' + value + '"' + (index === 0 ? ' checked' : '') + '><span>' + (index === 4 ? value : '¥' + value) + '</span></label>').join('') + '</div></fieldset><label id="custom-amount" hidden>自定义金额（元）<input name="custom" type="number" min="1" max="10000" step=".01" disabled></label>','核对资助信息')) + '</div>',link('#care','全部庄园档案'));
}
function renderFunds(item) {
  if (item && item !== 'report') return missing();
  const sample = [['猫粮',320,287],['猫砂',180,146],['猫咪保险',100,0],['就医',240,210]];
  const personal = state.supports.reduce((sum, entry) => sum + entry.amount, 0);
  const income = sample.reduce((sum,row) => sum + row[1],0);
  const spent = sample.reduce((sum,row) => sum + row[2],0);
  const nav = '<nav class="fund-nav" aria-label="庄园云养栏目">' + [['#care','云养项目'],['#funds','资金公示'],['#funds/report','公益报告']].map(([href,name]) =>
    '<a href="' + href + '"' + (href === (item ? '#funds/report' : '#funds') ? ' aria-current="page"' : '') + '>' + name + '</a>').join('') + '</nav>';
  const totals = '<div class="fund-totals">' + [['本期收入',income],['本期支出',spent],['本期结余',income-spent]].map(([label,amount]) =>
    '<div class="panel"><span>' + label + '</span><strong>¥' + money(amount) + '</strong></div>').join('') + '</div>';
  const ledger = group('按用途查看','<div class="table-wrap"><table><thead><tr><th scope="col">资助用途</th><th scope="col">本期收入</th><th scope="col">本期支出</th><th scope="col">本期结余</th></tr></thead><tbody>' + sample.map(([purpose,rowIncome,rowSpent]) =>
    '<tr><th scope="row">' + purpose + '</th><td>' + money(rowIncome) + '</td><td>' + money(rowSpent) + '</td><td>' + money(rowIncome-rowSpent) + '</td></tr>').join('') + '</tbody></table></div>');
  const heading = '<div class="fund-period"><h2>2026 年 11 月收支</h2>' + tag('示例台账 · 人民币元') + '</div>';
  const records = group('我的模拟资助',para('本机累计模拟资助 ¥' + money(personal) + '。') + link('#me','查看资助凭证'));
  return shell('庄园云养',item ? '公益报告' : '资金公示',item ? '查看本月示例台账及各项照护支出。' : '查看庄园月度收支，了解各项照护资金的去向。',nav + heading + totals + ledger + records,'',{art:'care',parent:'#care'});
}
function tabs(kind, values, active) {
  return '<div class="filter-tabs" role="group" aria-label="筛选类别">' + values.map(value => btn(kind,value,esc(value),active === value)).join('') + '</div>';
}
function renderEvents(item, action) {
  if (!item) {
    const shown = api.events.filter(event => activityType === '全部' || event.type === activityType);
    const categories = tabs('event-filter',['全部','庄园开放','志愿招募','物资募集'],activityType);
    const cards = shown.map(event => '<article><div>' + tag(event.type) + '<h2>' + esc(event.title) + '</h2>' +
      para(event.date + ' · ' + event.time) + para(event.about) + '</div>' +
      link(joinPath('events',event.id),'查看活动详情') + '</article>').join('');
    return shell('公益活动','公益活动','浏览庄园开放日、志愿招募和物资募集。活动及报名资料为演示。',
      categories + '<div class="listing event-listing">' + cards + '</div>',primary('#events/open','查看庄园开放日'),{art:'events'});
  }
  const event = find(api.events,item);
  if (!event) return missing();
  const booking = state.bookings.find(record => record.item === item);
  if (action === 'book') return shell('活动预约',event.title,event.date + ' · ' + event.time,group('报名信息',booking ? para('你已在本机预约 ' + booking.slot + '。') + link('#me','查看我的预约') : form('book',item,input('姓名','name','required maxlength="24" autocomplete="name"') + input('年龄','age','type="number" min="1" max="120" required') + input('联系方式','contact','required maxlength="60" autocomplete="tel"') + select('参与时段','slot',event.slots,selectedEventSlots.get(item)) + area('备注（选填）','note','maxlength="300"') + '<label class="check"><input type="checkbox" required>我知道这是本机演示预约。</label>','提交演示预约')),link(joinPath('events',item),'返回活动'));
  if (action) return missing();
  const schedule = group('活动安排','<dl class="fact-list">' + meta('日期',event.date) + meta('地点',event.place) + meta('活动时段',event.time) + meta('示例名额',event.seats + ' 人') + '</dl>');
  const slots = '<fieldset class="event-slots"><legend class="event-slot-legend">选择参与时段</legend>' + event.slots.map(slot =>
    '<label class="event-slot"><input type="radio" name="slot" value="' + esc(slot) + '"' + (slot === (selectedEventSlots.get(item) || event.slots[0]) ? ' checked' : '') + '><span>' + esc(slot) + '</span><small>可报名</small></label>').join('') + '</fieldset>';
  const bookingPanel = booking ? para('你已在本机预约 ' + booking.slot + '。') + link('#me','查看我的预约') : form('event-slot',item,slots + para('选好场次后，填写参加人和联系方式。'),'填写报名信息');
  return shell('公益活动',esc(event.title),event.about,'<div class="event-details"><div>' + schedule + group('到场须知',para(event.needs)) + '</div>' + group('选择报名场次',tag('报名示例') + bookingPanel) + '</div>','',{art:'events',parent:'#events'});
}
const storyHasImage = post => post.photo || post.image || post.attachment?.type.startsWith('image/');
function renderStories(item) {
  if (!item) {
    const shown = posts().filter(post => topic === '全部' || topic === post.topic);
    const featured = topic === '全部' ? find(api.posts,'window') : undefined;
    const recent = shown.filter(post => post.id !== featured?.id);
    const storyCard = post => {
      const url = joinPath('stories',post.id);
      const summary = post.summary || (post.body.length > 110 ? post.body.slice(0,110) + '…' : post.body);
      const cover = storyHasImage(post) ? '<a class="community-cover" href="' + url + '" aria-label="阅读全文：' + esc(post.title) + '">' + picture(post) + '</a>' : '';
      return '<article class="community-card">' + cover + '<div class="community-copy">' + tag(post.topic) + '<h2>' + esc(post.title) + '</h2><p class="community-meta">' + esc(post.author + ' · ' + post.date) + '</p>' + para(summary) + '<div class="community-actions">' + link(url,'阅读全文') + likeButton(post.id) + '</div></div></article>';
    };
    const lead = featured
      ? '<article class="story-lead">' + picture({...featured,name:'桃子'}) + '<div>' + tag(featured.topic) + '<h2>' + esc(featured.title) + '</h2>' + para(featured.body) + '<div class="community-actions">' + primary(joinPath('stories',featured.id),'读桃子的故事') + likeButton(featured.id) + '</div></div></article>'
      : '';
    const articles = recent.length ? '<div class="listing story-list">' + recent.map(storyCard).join('') + '</div>' : '';
    return shell('猫良社区','小猫的生活日记','从庄园午睡到领养后的第一晚，看看小猫们最近过得怎么样。',
      lead + '<section class="story-stream"><h2>' + (featured ? '最近的故事' : '按话题读故事') + '</h2>' +
      tabs('topic-filter',['全部','庄园日常','照护心得','领养交流','回家故事'],topic) +
      (shown.length ? articles : empty('这个话题还没有帖子，欢迎分享第一篇。')) + '</section>',
      primary('#write','写一篇猫咪日记'));
  }
  const post = find(posts(),item);
  if (!post) return missing();
  const comments = state.comments[item] || [];
  const items = comments.length ? comments.map(comment => '<article class="comment"><strong>' + esc(comment.author) + '</strong><small>' + esc(comment.date) + '</small>' + para(comment.body) + '</article>').join('') : empty('还没有留言。');
  const image = storyHasImage(post) ? picture(post.id === 'window' ? {...post,name:'桃子'} : post) : '';
  const video = post.attachment?.type.startsWith('video/') ? attachmentView(post.attachment) : '';
  const article = '<div class="community-article">' + image + '<div>' + tag(post.topic) + para(post.body) + video + '<div class="actions">' + likeButton(item) + btn('share',item,'分享故事') + '</div></div></div>';
  return shell('猫良社区',esc(post.title),post.author + ' · ' + post.date,group('故事正文',article) + group('留言',items + form('comment',item,area('写下你的想法','body','required maxlength="300"'),'发布留言')),link('#stories','返回社区'));
}
function likeButton(item) {
  const liked = state.likes.includes(item);
  return btn('like',item,liked ? '已点赞' : '点赞',liked);
}
function writeStory() {
  return shell('猫良社区','分享一篇故事','写下你亲历的日常或照护经验。',group('发帖内容',form('post','',select('话题','topic',['庄园日常','照护心得','领养交流','回家故事']) + input('标题','title','required maxlength="65"') + area('正文','body','required maxlength="2000"') + upload,'发布本机帖子')),link('#stories','返回社区'));
}
function renderAsk() {
  const suggestions = questions.map((question,index) =>
    btn('question',index,esc(question[0]) + '<span aria-hidden="true">↗</span>')
  ).join('');
  const sidebar = '<aside class="ask-sidebar">' + btn('new-chat','','<span aria-hidden="true">＋</span> 新对话') +
    '<div class="ask-suggestions"><h2>你可以这样问</h2>' + suggestions + '</div>' + link('#contact','给志愿者留言','text-button') + '</aside>';
  const welcome = {text:'你好，我是猫良。你可以问我怎么领养小猫、报名公益活动，或者为刚到家的小猫准备什么。'};
  const messages = [welcome,...chat].map(entry => '<div class="ask-message' + (entry.user ? ' is-user' : '') + '">' +
    '<span class="ask-avatar">' + icon(entry.user ? 'user' : 'paw') + '</span><div class="ask-message-content"><strong>' +
    (entry.user ? '你' : '猫良') + '</strong><div class="ask-bubble">' + para(entry.text) +
    (entry.url ? link(entry.url,entry.label,'text-button') : '') + '</div></div></div>').join('');
  const composer = '<form class="ask-composer" data-form="ask" data-item=""><input name="question" aria-label="你的问题" placeholder="例如，怎么报名庄园开放日？" required maxlength="160"><button class="primary" type="submit">发送 <span aria-hidden="true">↑</span></button></form>';
  const room = '<section class="ask-room" aria-label="猫良对话"><div class="ask-room-heading"><span class="ask-avatar">' +
    icon('paw') + '</span><div><h2>猫良助手</h2><p>站内知识库</p></div></div><div class="ask-transcript" role="log" aria-label="对话消息" tabindex="0">' +
    messages + '</div>' + composer + '</section>';
  return shell('问答','问猫良','想了解领养、云养、庄园活动或日常照护？在这里问问猫良。','<div class="ask-layout">' + sidebar + room + '</div>');
}
function answer(question, selected) {
  const match = selected || questions.find(q => q[4].test(question));
  chat = [...chat.slice(-18),{user:true,text:question},match ? {text:match[1],url:match[2],label:match[3]} : {text:'问题库暂时没有匹配的答案。可以留下你的问题，或查看社区里的相关经验。',url:'#contact',label:'给志愿者留言'}];
  render();
  const transcript = document.querySelector('.ask-transcript');
  transcript.scrollTop = transcript.scrollHeight;
  document.querySelector('[name="question"]').focus({preventScroll:true});
}
function renderContact() {
  return shell('联系猫良','给志愿者留言','留言只保存在本机演示记录中。',group('留言内容',((state.messages.platform || []).length ? '<div class="thread">' + state.messages.platform.map(entry => '<div class="bubble mine"><small>' + esc(entry.date) + '</small>' + para(entry.body) + '</div>').join('') + '</div>' : '') + form('contact','',input('称呼','name','required maxlength="24"') + input('联系方式','contact','required maxlength="60"') + area('想咨询的问题','body','required maxlength="500"'),'保存本机留言')),link('#ask','返回问答'));
}
function renderMe(receipt,section) {
  if (receipt) {
    const record = state.supports.find(entry => entry.id === receipt);
    if (!record) return missing();
    return shell('我的云养','模拟资助凭证','仅供流程演示。',group('凭证明细','<dl class="fact-list">' + meta('凭证编号','ML-' + record.id.slice(0,8).toUpperCase()) + meta('猫咪',record.cat) + meta('金额','¥' + money(record.amount)) + meta('用途',record.purpose) + meta('日期',record.date) + '</dl>'),link('#me','返回个人中心'));
  }
  return accountContent(section);
}
function about() {
  return shell('关于猫良','给小猫安个家','猫良连接领养人、照护志愿者和庄园里的猫。',group('在猫良可以做什么',list(['查看待领养猫咪的档案并了解送养条件','查看庄园小猫近况与云养用途','预约公益活动并分享照护故事']) + '<div class="actions">' + primary('#adopt','看看待领养小猫') + link('#contact','给志愿者留言') + '</div>') + group('演示数据与隐私',para('本网站展示猫良的产品流程。猫咪资料、活动和收支均为示例。记录保存在当前浏览器，建议填写示例联系方式。')));
}
function missing() {
  return shell('页面导航','暂时找不到这条内容','这条记录可能只存在于原来的设备。',primary('#home','返回首页'));
}
function render(reset = false) {
  const route = location.hash.slice(1) || 'home';
  const [view,item,action] = route.split('/');
  syncAccountLink();
  if (reset) {
    setMenu(false);
  }
  if (!signingIn() && loginDestination(route) === route) {
    location.replace('#login/' + encodeURIComponent(route));
    return;
  }
  const roots = ['home','sanctuary','adoption','home-services','activities','community','main','top'];
  const isHome = roots.includes(view);
  home.hidden = !isHome;
  page.hidden = isHome;
  for (const el of document.querySelectorAll('.nav a[href^="#"]')) {
    const current = el.getAttribute('href') === '#' + (view === 'funds' ? 'care' : view);
    if (current) el.setAttribute('aria-current','page');
    else el.removeAttribute('aria-current');
  }
  if (isHome) {
    document.title = '猫良 · 给小猫安个家';
    if (reset) {
      const target = document.getElementById(view);
      if (target) target.scrollIntoView();
      else scrollTo(0,0);
    }
    return;
  }
  const adoptionCats = view === 'adopt' && !item ? filteredAdoptionCats() : undefined;
  const routes = {
    adopt:() => renderAdopt(item,action,adoptionCats),
    'publish-cat':publishCat,
    care:() => renderCare(item,action),
    funds:() => renderFunds(item),
    events:() => renderEvents(item,action),
    stories:() => renderStories(item),
    write:writeStory,
    ask:renderAsk,
    contact:renderContact,
    me:() => renderMe(undefined,item),
    login:() => renderLogin(item),
    privacy:renderPrivacy,
    receipt:() => renderMe(item),
    guide:renderGuide,
    tracker:() => renderTracker(item,action),
    report:() => renderReport(item),
    inbox:renderInbox,
    search:renderSearch,
    about,
  };
  page.innerHTML = Object.hasOwn(routes,view) ? routes[view]() : missing();
  if (adoptionCats?.length) mountAdoptionBook(page.querySelector('.adoption-book'),adoptionCats);
  if (!reset && page.firstElementChild) page.firstElementChild.classList.add('no-enter');
  const heading = page.querySelector('h1');
  document.title = heading.textContent + ' · 猫良';
  if (reset) {
    scrollTo({top:0,behavior:'instant'});
    heading.focus({preventScroll:true});
  }
}
function go(hash) {
  if (location.hash === hash) render(true);
  else location.hash = hash;
}
function restoreButton(action,item) {
  [...document.querySelectorAll('[data-action]')].find(button => button.dataset.action === action && button.dataset.item === item)?.focus({preventScroll:true});
}
function clean(formElement) {
  return Object.fromEntries([...new FormData(formElement)].map(([name,value]) => [name,typeof value === 'string' ? value.trim() : value]));
}
// 创建类操作：已登录且后端在线时走接口并采用服务端记录（含服务端生成的 id/date）；
// 后端不可达（离线）时退化为本机记录；后端返回业务错误（校验/重复等）则提示并放弃。
async function commit(payload, path, local, apply) {
  if (signingIn()) {
    try {
      const record = await api.request('POST', path, payload, { auth: true });
      apply(record);
      return;
    } catch (error) {
      if (!error.offline) { notify(error.message); return; }
    }
  }
  apply(local());
}

const formHandlers = {
  ...extraForms,
  login,
  'filter-adopt':(data) => { adoptionQuery = data.query; adoptionSex = data.sex; render(); document.querySelector('input[name="query"]').focus(); },
  apply:(data,item) => {
    const cat = find(allCats(),item);
    if (!cat || state.applications.some(record => record.item === item)) return;
    return commit(
      {item,name:data.name,contact:data.contact,city:data.city,household:data.household,plan:data.plan},
      '/applications',
      () => ({item,cat:cat.name,name:data.name,contact:data.contact,city:data.city,household:data.household,plan:data.plan,date:date()}),
      (record) => { state.applications.unshift(record); persist('领养申请已保存'); render(true); }
    );
  },
  message:(data,item) => {
    (state.messages[item] ||= []).push({body:data.body,date:date()});
    persist('留言已保存'); render();
    document.querySelector('[name="body"]').focus({preventScroll:true});
    if (signingIn()) api.request('POST','/messages',{item,body:data.body},{auth:true}).catch(error => notify(error.message));
  },
  cat:async data => {
    const attachment = await readAttachment(data.media);
    delete data.media;
    const payload = {name:data.name,age:data.age,sex:data.sex,area:data.area,traits:data.traits,health:data.health,story:data.story,needs:data.needs,attachment};
    return commit(payload,'/cats',
      () => ({...payload,id:id(),status:'待领养'}),
      (record) => { api.cats.unshift(record); renderHomeCats(); persist('猫咪档案已发布到本机'); go(joinPath('adopt',record.id)); }
    );
  },
  support:(data,item) => {
    const amount = Number(data.amount === '自定义' ? data.custom : data.amount);
    if (!Number.isFinite(amount) || amount < 1 || amount > 10000 || Math.abs(Math.round(amount * 100) - amount * 100) > 0.000001) {
      notify('请输入 1–10,000 元之间的金额，最多两位小数。');
      return;
    }
    supportDraft = {item,purpose:data.purpose,amount};
    go(joinPath('care',item,'confirm'));
  },
  'confirm-support':(_data,item) => {
    const cat = find(api.careCats,item);
    if (!cat || supportDraft?.item !== item) return;
    const draft = supportDraft;
    supportDraft = undefined;
    return commit(
      {item,purpose:draft.purpose,amount:draft.amount},
      '/supports',
      () => ({...draft,cat:cat.name,id:id(),date:date()}),
      (record) => { state.supports.unshift(record); persist('模拟资助凭证已生成'); go(joinPath('receipt',record.id)); }
    );
  },
  'event-slot':(data,item) => {
    const event = find(api.events,item);
    if (!event?.slots.includes(data.slot)) return;
    selectedEventSlots.set(item,data.slot);
    go(joinPath('events',item,'book'));
  },
  book:(data,item) => {
    const event = find(api.events,item);
    if (!event || state.bookings.some(record => record.item === item)) return;
    return commit(
      {item,name:data.name,age:data.age,contact:data.contact,slot:data.slot,note:data.note},
      '/bookings',
      () => ({...data,item,title:event.title,id:id(),date:date()}),
      (record) => { state.bookings.unshift(record); persist('演示预约已保存'); render(true); }
    );
  },
  post:async data => {
    const attachment = await readAttachment(data.media);
    delete data.media;
    const payload = {topic:data.topic,title:data.title,body:data.body,attachment};
    return commit(payload,'/posts',
      () => ({...payload,id:id(),author:state.profile || '社区访客',date:isoDate()}),
      (record) => { api.posts.unshift(record); persist('帖子已发布到本机'); go(joinPath('stories',record.id)); }
    );
  },
  comment:(data,item) => {
    (state.comments[item] ||= []).push({body:data.body,author:state.profile || '社区访客',date:date()});
    persist('留言已发布'); render();
    document.querySelector('[name="body"]').focus({preventScroll:true});
    if (signingIn()) api.request('POST','/posts/' + item + '/comments',{body:data.body},{auth:true}).catch(error => notify(error.message));
  },
  ask:(data) => answer(data.question),
  contact:(data) => {
    (state.messages.platform ||= []).push({...data,date:date()});
    persist('志愿者留言已保存到本机'); go('#me');
    if (signingIn()) api.request('POST','/messages',{item:'platform',name:data.name,contact:data.contact,body:data.body},{auth:true}).catch(error => notify(error.message));
  },
  profile:(data) => {
    state.profile = data.name;
    persist('昵称已更新'); render();
    document.querySelector('[name="name"]').focus({preventScroll:true});
    if (signingIn()) api.request('PATCH','/me/profile',{name:data.name},{auth:true}).catch(error => notify(error.message));
  },
};

function readAttachment(file) {
  if (!file?.size) return Promise.resolve(null);
  const allowed = ['image/jpeg','image/png','image/webp','video/mp4','video/webm'];
  if (!allowed.includes(file.type) || file.size > 1024 * 1024) throw Error('请选择 1 MB 以内的 JPG、PNG、WebP、MP4 或 WebM 文件。');
  return new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(Error('附件读取失败，请重新选择。'));
    reader.onload = () => resolve({type:file.type,url:reader.result});
    reader.readAsDataURL(file);
  });
}
function attachmentView(attachment) {
  if (!attachment || !/^data:(image\/(jpeg|png|webp)|video\/(mp4|webm));base64,[A-Za-z0-9+/=]+$/.test(attachment.url)) return '';
  const url = esc(attachment.url);
  return attachment.type.startsWith('video/')
    ? '<video class="attachment" src="' + url + '" controls preload="metadata"></video>'
    : '<img class="attachment" src="' + url + '" alt="发布者上传的附件">';
}
function toggle(field,item,on,off,path) {
  const active = state[field].includes(item);
  state[field] = active ? state[field].filter(value => value !== item) : [...state[field],item];
  persist(active ? off : on);
  render();
  if (path && signingIn()) api.request('POST',path,undefined,{auth:true}).catch(error => notify(error.message));
}
const actions = {
  ...extraActions,
  ...accountActions,
  favorite:(item) => toggle('favorites',item,'已收藏猫咪','已取消收藏','/favorites/' + item),
  like:(item) => toggle('likes',item,'已点赞','已取消点赞','/posts/' + item + '/like'),
  'reset-adopt':() => { adoptionQuery = ''; adoptionSex = ''; render(); document.querySelector('input[name="query"]').focus(); },
  'event-filter':(item) => { activityType = item; render(); },
  'topic-filter':(item) => { topic = item; render(); },
  question:(item) => { const selected = questions[Number(item)]; if (selected) answer(selected[0],selected); },
  'new-chat':() => { chat = []; render(); document.querySelector('[name="question"]').focus({preventScroll:true}); },
  'cancel-booking':(item) => {
    if (!window.confirm('取消这条演示预约？')) return;
    state.bookings = state.bookings.filter(record => record.id !== item);
    persist('预约已取消'); render();
    if (signingIn()) api.request('DELETE','/bookings/' + item,undefined,{auth:true}).catch(error => notify(error.message));
  },
  share:async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      notify('页面链接已复制');
    } catch {
      window.prompt('复制当前页面地址', location.href);
    }
  },
};
page.addEventListener('click',event => {
  const control = event.target.closest('[data-action]');
  if (!control) return;
  const {action,item} = control.dataset;
  if (!Object.hasOwn(actions,action)) return;
  actions[action](item);
  if (action !== 'question' && action !== 'new-chat') restoreButton(action,item);
});
page.addEventListener('submit',async event => {
  const target = event.target;
  const {form:name,item} = target.dataset;
  if (!Object.hasOwn(formHandlers,name)) return;
  event.preventDefault();
  const values = clean(target);
  for (const field of target.querySelectorAll('input[required],textarea[required]')) {
    if (field.type !== 'checkbox' && !String(values[field.name] ?? '').trim()) {
      field.focus(); notify('请填写必填内容。'); return;
    }
  }
  const submit = target.querySelector('button[type="submit"]');
  if (submit?.disabled) return;
  if (submit) submit.disabled = true;
  try {
    await formHandlers[name](values,item);
  } catch (error) {
    notify(error.message || '暂时无法保存，请稍后重试。');
  } finally {
    if (submit) submit.disabled = false;
  }
});
page.addEventListener('change', event => {
  if (event.target.name !== 'amount') return;
  const wrapper = document.querySelector('#custom-amount');
  const inputElement = wrapper.querySelector('input');
  const custom = event.target.value === '自定义';
  wrapper.hidden = !custom;
  inputElement.disabled = !custom;
  inputElement.required = custom;
  if (custom) inputElement.focus();
});
window.addEventListener('hashchange',() => render(true));
document.querySelector('.skip').addEventListener('click',event => {
  event.preventDefault();
  const main = document.getElementById('main');
  main.focus({preventScroll:true});
  main.scrollIntoView();
});
render(Boolean(location.hash));
api.init().then(me => {
  if (me) {
    // 后端在线且登录态有效：以服务端数据为准，覆盖本地缓存
    applyAccountState(me);
  } else {
    // 未登录 / 后端不可达：登录态以 token 是否存在为准，其余沿用本地缓存
    state.signedIn = !!api.token;
  }
  renderHomeCats();
  render(Boolean(location.hash));
});







