let codeCountdown;
let codeResendUntil = 0;
const PHONE_RE = /^1[3-9]\d{9}$/;
const accountLink = document.querySelector('.account');
const accountDropdown = document.querySelector('#account-dropdown');
const menuToggle = document.querySelector('.menu-toggle');
const siteNav = document.querySelector('#site-nav');

function signingIn() {
  return state.signedIn === true;
}

// 登录态同步：右上角账号链接显示当前昵称，链接指向 #me（未登录则「登录」→ #login）
function syncAccountLink() {
  const signedIn = signingIn();
  accountLink.querySelector('.account-label').textContent = signedIn ? (state.profile || '我的猫良') : '登录';
  accountLink.setAttribute('href', signedIn ? '#me' : '#login');
  if (!signedIn) setAccountMenu(false);
}
function setAccountMenu(open) {
  accountLink.setAttribute('aria-expanded', String(open));
  accountDropdown.hidden = !open;
}

function setMenu(open) {
  menuToggle.setAttribute('aria-expanded', String(open));
  menuToggle.querySelector('.menu-label').textContent = open ? '收起' : '菜单';
  siteNav.classList.toggle('is-open', open);
}

menuToggle.addEventListener('click', () => setMenu(menuToggle.getAttribute('aria-expanded') !== 'true'));
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (menuToggle.getAttribute('aria-expanded') === 'true') {
    setMenu(false);
    menuToggle.focus();
  }
  if (!accountDropdown.hidden) {
    setAccountMenu(false);
    accountLink.focus();
  }
});
// 账号下拉菜单：已登录点击切换；未登录保持默认跳转 #login
accountLink.addEventListener('click', event => {
  if (!signingIn()) return;
  event.preventDefault();
  setAccountMenu(accountDropdown.hidden);
});
accountDropdown.addEventListener('click', event => {
  if (event.target.closest('[data-action="logout"]')) {
    setAccountMenu(false);
    accountActions.logout();
    return;
  }
  if (event.target.closest('a')) setAccountMenu(false);
});
document.addEventListener('click', event => {
  if (!accountDropdown.hidden && !event.target.closest('.account-menu')) setAccountMenu(false);
});

function startCountdown() {
  codeResendUntil = Date.now() + 60000;
  if (codeCountdown) { tickCountdown(); return; }
  codeCountdown = setInterval(tickCountdown, 1000);
  tickCountdown();
}
function tickCountdown() {
  const button = document.querySelector('[data-action="send-code"]');
  const left = Math.ceil((codeResendUntil - Date.now()) / 1000);
  if (left <= 0) {
    clearInterval(codeCountdown);
    codeCountdown = null;
    codeResendUntil = 0;
  }
  if (!button) return;
  if (left > 0) {
    button.disabled = true;
    button.textContent = '重新发送(' + left + 's)';
  } else {
    button.disabled = false;
    button.textContent = '发送验证码';
  }
}
function loginDestination(value) {
  const allowed = /^(me(?:\/(?:applications|bookings|supports|favorites|published|settings))?|inbox|write|publish-cat|contact|adopt\/[a-z0-9-]+\/(?:apply|message)|events\/[a-z0-9-]+\/book|care\/[a-z0-9-]+\/confirm|receipt\/[a-z0-9-]+)$/;
  return allowed.test(value || '') ? value : 'me';
}

function renderLogin(encodedDestination) {
  let next = 'me';
  try { next = loginDestination(decodeURIComponent(encodedDestination || '')); } catch {}
  const context = next.endsWith('/apply') ? '登录后继续填写领养申请。' : next.endsWith('/book') ? '登录后继续预约活动。' : '登录后查看保存在这里的猫咪记录。';
  const savedPhone = localStorage.getItem('maoliang-phone') || '';
  const resendLeft = Math.ceil((codeResendUntil - Date.now()) / 1000);
  const sendButton = '<button type="button" class="secondary" data-action="send-code"' + (resendLeft > 0 ? ' disabled' : '') + '>' + (resendLeft > 0 ? '重新发送(' + resendLeft + 's)' : '发送验证码') + '</button>';
  return '<section class="route wrap"><div class="crumb">' + link('#home','首页','') + '<span>/</span>登录</div><div class="auth-grid"><div class="auth-art"><img src="assets/window-cats.webp" alt="" width="1200" height="900"></div><div class="auth-copy"><h1 tabindex="-1">登录猫良</h1>' + para(context) +
    '<p class="note">开发模式：点「发送验证码」后，验证码会直接显示在下面，不会真实发送短信。</p><p id="dev-code" style="font-weight:700;font-size:16px;color:#303e63;background:#f0ece0;border:1px dashed #deb575;border-radius:8px;padding:8px 12px;margin:8px 0;min-height:20px"></p>' +
    '<form class="site-form" data-form="login" data-item="' + esc(next) + '">' +
    input('手机号','phone','type="tel" inputmode="numeric" autocomplete="tel" maxlength="11" placeholder="请输入手机号" value="' + esc(savedPhone) + '" required') +
    '<div class="inline-row">' + sendButton + '</div>' +
    input('验证码','code','inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="one-time-code"') +
    input('昵称（选填）','name','maxlength="24" value="' + esc(state.profile) + '" autocomplete="nickname"') +
    '<label class="check"><input name="remember" type="checkbox" checked>保持登录（30 天内免登录）</label>' +
    '<p class="form-error" id="login-error" role="alert"></p><button class="primary icon-control" type="submit">' + icon('user') + '登录</button></form>' +
    '<div class="inline-row">' + link('#home','继续浏览','text-button') + link('#privacy','演示隐私说明','text-button') + '</div></div></div></section>';
}

function login(data,item) {
  const phone = String(data.phone || '').replace(/\D/g, '');
  const code = String(data.code || '').trim();
  if (!PHONE_RE.test(phone)) {
    document.querySelector('#login-error').textContent = '请输入正确的手机号';
    document.querySelector('[name="phone"]').focus();
    return;
  }
  if (!/^\d{6}$/.test(code)) {
    document.querySelector('#login-error').textContent = '请输入 6 位验证码';
    document.querySelector('[name="code"]').focus();
    return;
  }
  localStorage.setItem('maoliang-phone', phone);
  api.login(phone, code, data.name, data.remember === 'on').then(async profile => {
    state.signedIn = true;
    state.profile = data.name || profile || state.profile || '猫良访客';
    try { await syncAccount(); } catch {}
    persist('已登录');
    go('#' + loginDestination(item));
  }).catch(error => {
    document.querySelector('#login-error').textContent = error.offline
      ? '无法连接服务器，请确认后端已启动。'
      : (error.message || '登录失败，请稍后重试。');
    document.querySelector('[name="code"]').focus();
  });
}

const accountActions = {
  'send-code':() => {
    const phoneInput = document.querySelector('[name="phone"]');
    const phone = String(phoneInput?.value || '').replace(/\D/g, '');
    const errorEl = document.querySelector('#login-error');
    if (!PHONE_RE.test(phone)) {
      errorEl.textContent = '请输入正确的手机号';
      phoneInput?.focus();
      return;
    }
    if (phoneInput) phoneInput.value = phone;
    localStorage.setItem('maoliang-phone', phone);
    errorEl.textContent = '';
    api.request('POST', '/auth/send-code', { phone }).then((data) => {
      const devCode = data && data.devCode ? data.devCode : '见后端控制台';
      const el = document.querySelector('#dev-code');
      if (el) el.textContent = '你的验证码：' + devCode;
      notify('验证码：' + devCode);
      startCountdown();
    }).catch(error => {
      errorEl.textContent = error.offline ? '无法连接服务器，请确认后端已启动。' : error.message;
    });
  },
  logout:() => {
    api.logout();
    state.signedIn = false;
    persist('已退出体验账号');
    go('#home');
  },
};

function renderPrivacy() {
  return shell('帮助','演示隐私说明','猫良网页演示使用示例资料。',group('记录如何保存',para('体验账号、申请、预约、手账、留言和模拟资助记录保存在当前浏览器。退出体验账号会结束登录状态，清除本网站的浏览器数据可删除这些本机记录。')) + group('填写资料',para('请使用示例姓名、联系方式和地点。演示流程不会发送短信、联系送养方或收取款项。')),link('#home','返回首页'));
}

function accountContent(section) {
  const records = (rows, message) => rows.length ? '<ul class="record-list">' + rows.map(row => '<li>' + row + '</li>').join('') + '</ul>' : empty(message);
  const favorites = state.favorites.map(item => find(allCats(),item)).filter(Boolean);
  const sections = {
    overview:['总览','<div class="account-summary">' + [['applications','领养申请'],['bookings','活动预约'],['supports','云养记录']].map(([key,label]) => '<a href="#me/' + key + '"><strong>' + state[key].length + '</strong>' + label + '</a>').join('') + '</div>' + group('参与记录',para('在这里查看已保存的申请、活动、模拟资助和会话。') + '<div class="actions">' + link('#inbox','消息与进度') + link('#tracker','照护手账') + link('#report','发现记录') + '</div>')],
    applications:['领养申请',group('我的申请',records(state.applications.map(record => esc(record.cat + ' · ' + record.date + ' · ' + (record.status || '待处理')) + link(joinPath('adopt',record.item,'apply'),'查看进度','text-button')),'暂无领养申请。') + link('#adopt','认识待领养小猫','text-button'))],
    bookings:['活动预约',group('我的预约',records(state.bookings.map(record => link(joinPath('events',record.item,'book'),esc(record.title + ' · ' + record.slot),'text-button') + btn('cancel-booking',record.id,'取消预约')),'暂无活动预约。'))],
    supports:['云养记录',group('我的云养',records(state.supports.map(record => esc(record.cat + ' · ' + record.purpose + ' · ¥' + money(record.amount)) + link(joinPath('receipt',record.id),'查看凭证','text-button')),'暂无模拟资助。'))],
    favorites:['我的收藏',group('收藏的小猫',records(favorites.map(cat => link(joinPath('adopt',cat.id),esc(cat.name),'text-button')),'暂无收藏。'))],
    published:['我的发布',group('本机发布',records([...api.cats.filter(cat => cat.owned).map(cat => link(joinPath('adopt',cat.id),esc(cat.name),'text-button')), ...api.posts.filter(post => post.owned).map(post => link(joinPath('stories',post.id),esc(post.title),'text-button'))],'暂无本机发布。'))],
    settings:['账号设置',group('个人资料',form('profile','',input('昵称','name','required maxlength="24" value="' + esc(state.profile) + '"'),'保存昵称') + '<div class="actions">' + btn('logout','','退出体验账号') + link('#privacy','演示隐私说明','text-button') + '</div>')],
  };
  const current = section || 'overview';
  if (!Object.hasOwn(sections,current)) return missing();
  const title = current === 'overview' ? '我的猫良' : sections[current][0];
  const sidebar = '<nav class="account-side" aria-label="个人中心">' + Object.entries(sections).map(([key,[label]]) => '<a href="' + (key === 'overview' ? '#me' : '#me/' + key) + '"' + (current === key ? ' aria-current="page"' : '') + '>' + label + '</a>').join('') + '</nav>';
  return shell('个人中心',title,'你好，' + (state.profile || '猫良访客') + '。你的体验记录保存在当前浏览器。','<div class="account-layout">' + sidebar + '<div class="account-content">' + sections[current][1] + '</div></div>');
}
