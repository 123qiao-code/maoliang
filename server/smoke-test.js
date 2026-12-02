// 后端冒烟测试：跑通登录（发送验证码→校验）+ 全部实体的增删改。
// 用法：先启动服务（node index.js），再另开终端 node smoke-test.js
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const BASE = 'http://localhost:3000/api';

async function call(method, path, body, token) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

function check(name, cond, extra = '') {
  if (cond) console.log('  ✓ ' + name);
  else { console.log('  ✗ ' + name + '  ' + extra); process.exitCode = 1; }
}

(async () => {
  console.log('== 健康检查 ==');
  let r = await call('GET', '/health');
  check('GET /health 返回 ok', r.status === 200 && r.data.ok === true);
  console.log('== 公开内容 ==');
  r = await call('GET', '/cats');
  check('GET /cats 返回 7 只种子猫', r.status === 200 && r.data.length === 7, JSON.stringify(r.data?.length));
  r = await call('GET', '/care-cats');
  check('GET /care-cats 返回 5 只庄园猫', r.status === 200 && r.data.length === 5);
  r = await call('GET', '/events');
  check('GET /events 返回 6 场活动', r.status === 200 && r.data.length === 6);
  r = await call('GET', '/posts');
  check('GET /posts 返回 7 篇帖子且带 comments/likes', r.status === 200 && r.data.length === 7 && Array.isArray(r.data[0].comments));

  console.log('== 认证（发送验证码 → 校验登录） ==');
  const testPhone = '13912345678';
  r = await call('POST', '/auth/send-code', { phone: testPhone });
  check('发送验证码(200)', r.status === 200 && r.data.ok === true);
  r = await call('POST', '/auth/send-code', { phone: testPhone });
  check('60 秒内重复发送被拒(429)', r.status === 429);
  const testDb = new DatabaseSync(path.join(__dirname, 'maoliang.db'), { readOnly: true });
  const codeRow = testDb.prepare('SELECT code FROM verification_codes WHERE phone = ?').get(testPhone);
  check('验证码已写入数据库', !!codeRow && /^\d{6}$/.test(codeRow.code));
  r = await call('POST', '/auth/login', { phone: testPhone, code: '000000' });
  check('错误验证码被拒绝(400)', r.status === 400);
  r = await call('POST', '/auth/login', { phone: testPhone, code: codeRow.code });
  check('正确验证码返回 token', r.status === 200 && !!r.data.token);
  const token = r.data.token;
  r = await call('POST', '/auth/login', { phone: testPhone, code: codeRow.code });
  check('验证码一次性（再次登录被拒 400）', r.status === 400);
  testDb.close();

  r = await call('GET', '/me/state');
  check('未带 token 访问 /me/state 被拒(401)', r.status === 401);
  r = await call('GET', '/me/state', undefined, token);
  check('GET /me/state 返回个人数据', r.status === 200 && Array.isArray(r.data.favorites));

  console.log('== 收藏 / 清单 ==');
  r = await call('POST', '/favorites/sesame', undefined, token);
  check('收藏 sesame', r.status === 200 && r.data.favorites.includes('sesame'));
  r = await call('POST', '/favorites/sesame', undefined, token);
  check('取消收藏 sesame', r.status === 200 && !r.data.favorites.includes('sesame'));
  r = await call('POST', '/guide/window', undefined, token);
  check('勾选清单 window', r.status === 200 && r.data.guide.includes('window'));

  console.log('== 领养申请 / 留言 ==');
  r = await call('POST', '/applications', { item: 'nori', name: '测试用户', contact: '示例', city: '上海', household: '已经知情', plan: '准备安静房间' }, token);
  check('提交领养申请', r.status === 200 && r.data.cat === '海苔');
  r = await call('POST', '/applications', { item: 'nori', name: 'x', contact: 'y', plan: 'z' }, token);
  check('重复申请被拒(409)', r.status === 409);
  r = await call('POST', '/messages', { item: 'nori', body: '你好，想了解照护情况' }, token);
  check('给送养人留言', r.status === 200);
  r = await call('POST', '/messages', { item: 'platform', name: '小禾', contact: '示例', body: '想咨询开放日' }, token);
  check('给志愿者留言', r.status === 200);

  console.log('== 云养资助 / 活动预约 ==');
  r = await call('POST', '/supports', { item: 'chestnut', purpose: '猫粮', amount: 50 }, token);
  check('生成模拟资助凭证', r.status === 200 && r.data.amount === 50 && !!r.data.id);
  r = await call('POST', '/bookings', { item: 'open', name: '测试', age: '28', contact: '示例', slot: '14:00 场', note: '' }, token);
  check('预约活动', r.status === 200 && r.data.title === '庄园开放日');
  const bookingId = r.data.id;
  r = await call('DELETE', '/bookings/' + bookingId, undefined, token);
  check('取消预约', r.status === 200);

  console.log('== 发布送养 / 社区帖子 ==');
  r = await call('POST', '/cats', { name: '小白', age: '约 1 岁', sex: '母', area: '城东', traits: '亲人', health: '待确认', story: '乖巧', needs: '封窗' }, token);
  check('发布送养猫', r.status === 200 && r.data.owned === true);
  const newCatId = r.data.id;
  r = await call('POST', '/posts', { topic: '照护心得', title: '测试帖', body: '这是测试内容' }, token);
  check('发布帖子', r.status === 200 && r.data.owned === true && r.data.author);
  const postId = r.data.id;
  r = await call('POST', '/posts/' + postId + '/comments', { body: '写得好' }, token);
  check('发表评论', r.status === 200 && r.data.author);
  r = await call('POST', '/posts/' + postId + '/like', undefined, token);
  check('点赞', r.status === 200 && r.data.liked === true && r.data.likes === 1);
  r = await call('POST', '/posts/' + postId + '/like', undefined, token);
  check('取消点赞', r.status === 200 && r.data.liked === false && r.data.likes === 0);

  console.log('== 手账 / 待办 / 流浪猫 ==');
  r = await call('POST', '/pets', { name: '橘橘', birthday: '2026-01-01', note: '爱吃' }, token);
  check('建立手账', r.status === 200 && !!r.data.id);
  const petId = r.data.id;
  r = await call('POST', '/pets/' + petId + '/logs', { kind: '体重', when: '2026-12-01', weight: '4.2', note: '' }, token);
  check('记录体重', r.status === 200 && r.data.weight === '4.2');
  r = await call('POST', '/pets/' + petId + '/reminders', { title: '复诊', when: '2026-12-10' }, token);
  check('添加待办', r.status === 200 && r.data.done === false);
  const reminderId = r.data.id;
  r = await call('PATCH', '/reminders/' + reminderId, { done: true }, token);
  check('待办标记完成', r.status === 200 && r.data.done === true);
  r = await call('POST', '/reports', { when: '2026-12-02', area: '公园东门', status: '日常观察', body: '一只橘猫' }, token);
  check('记录流浪猫线索', r.status === 200 && !!r.data.id);

  console.log('== 个人中心汇总 ==');
  r = await call('GET', '/me/state', undefined, token);
  check('state 汇总正确', r.status === 200 && r.data.applications.length === 1 && r.data.supports.length === 1 && r.data.pets.length === 1 && r.data.reports.length === 1 && r.data.messages.platform.length === 1);

  r = await call('PATCH', '/me/profile', { name: '新昵称' }, token);
  check('更新昵称', r.status === 200 && r.data.profile === '新昵称');

  r = await call('POST', '/auth/logout', undefined, token);
  check('登出', r.status === 200);
  r = await call('GET', '/me/state', undefined, token);
  check('登出后 token 失效(401)', r.status === 401);

  console.log(process.exitCode ? '\n存在失败项' : '\n全部通过');
})();
