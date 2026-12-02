// 前端 API 客户端沙箱测试：在 Node 中用 vm 加载 content.js + api.js，
// 对着真实后端验证 init/login/favorite/logout 流程。
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const root = path.join(__dirname, '..');
const storage = new Map();
const context = {
  console,
  fetch,
  localStorage: {
    getItem: k => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: k => storage.delete(k),
  },
  location: { port: '', protocol: 'file:', origin: 'null' },
};
vm.createContext(context);
vm.runInContext(
  fs.readFileSync(path.join(root, 'content.js'), 'utf8') + '\n' +
  fs.readFileSync(path.join(root, 'api.js'), 'utf8') + '\n' +
  ';globalThis.__api = api;',
  context
);

let failed = false;
function check(name, cond, extra = '') {
  console.log((cond ? '  ✓ ' : '  ✗ ') + name + (cond ? '' : '  ' + extra));
  if (!cond) failed = true;
}

(async () => {
  const api = context.__api;

  const me0 = await api.init();
  check('匿名 init：在线、拉取公开内容、未返回个人数据', api.online && api.cats.length >= 7 && api.posts.length >= 7 && me0 === null,
    `online=${api.online} cats=${api.cats.length} posts=${api.posts.length} me=${JSON.stringify(me0)}`);

  const testPhone = '13900001111';
  await api.request('POST', '/auth/send-code', { phone: testPhone });
  const testDb = new DatabaseSync(path.join(__dirname, 'maoliang.db'), { readOnly: true });
  const testCode = testDb.prepare('SELECT code FROM verification_codes WHERE phone = ?').get(testPhone).code;
  testDb.close();
  const profile = await api.login(testPhone, testCode, '测试昵称');
  check('登录：返回昵称、token 已保存', profile === '测试昵称' && !!api.token, 'profile=' + profile);

  const me = await api.init();
  check('登录后 init：返回个人数据（含 profile）', me && me.profile === '测试昵称' && Array.isArray(me.favorites), JSON.stringify(me && me.profile));

  const catsAuth = api.cats;
  check('带 token 拉取的公开内容带 owned 标记字段', catsAuth.every(c => Object.prototype.hasOwnProperty.call(c, 'owned')));

  const fav = await api.request('POST', '/favorites/sesame', undefined, { auth: true });
  check('收藏 sesame 后 favorites 含 sesame', fav.favorites.includes('sesame'));

  await api.logout();
  check('登出后 token 已清除', !api.token);

  console.log(failed ? '\n存在失败项' : '\n客户端沙箱测试全部通过');
  process.exitCode = failed ? 1 : 0;
})().catch(err => { console.error(err); process.exitCode = 1; });
