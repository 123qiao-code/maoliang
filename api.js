// api.js —— 后端接入层。
// 职责：
//   1. 封装对后端 REST 接口的请求（token 自动附带、错误统一抛出）。
//   2. 在内存中缓存公开内容（cats/careCats/events/posts），优先来自后端，
//      离线时回退到 content.js 里的种子数据。
//   3. 登录态由 token 驱动；未登录或后端不可用时，用户数据仍落在 localStorage（离线缓存）。
//
// 约定：页面由后端「同源」托管时用相对路径 /api（本地 3000、Render 线上都如此）；
// 仅在 file:// 直接打开时回退到本地后端地址。若前后端分域部署，把这里改为后端域名即可，例如：
//   const API_BASE = 'https://api.example.com/api';
const API_BASE = location.protocol === 'file:' ? 'http://127.0.0.1:3000/api' : '/api';
const TOKEN_KEY = 'maoliang-token';

const api = {
  token: localStorage.getItem(TOKEN_KEY) || '',
  online: false,

  // 公开内容缓存，初始用 content.js 的种子数据兜底
  cats: initialCats.slice(),
  careCats: careCats.slice(),
  events: events.slice(),
  posts: initialPosts.slice(),

  async request(method, path, body, { auth = false } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (this.token) headers.Authorization = 'Bearer ' + this.token;
    let res;
    try {
      res = await fetch(API_BASE + path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      const error = new Error('无法连接服务器');
      error.offline = true;
      throw error;
    }
    let data = null;
    try { data = await res.json(); } catch {}
    if (!res.ok) {
      const error = new Error(data?.error || ('请求失败（' + res.status + '）'));
      error.status = res.status;
      throw error;
    }
    return data;
  },

  // 登录：手机号 + 验证码（验证码由 /auth/send-code 发出）；可选地保存昵称与「保持登录」
  async login(phone, code, name, remember = true) {
    const { token, profile } = await this.request('POST', '/auth/login', { phone, code, remember });
    this.token = token;
    localStorage.setItem(TOKEN_KEY, token);
    if (name && name !== profile) {
      const updated = await this.request('PATCH', '/me/profile', { name }, { auth: true });
      return updated.profile;
    }
    return profile;
  },

  async logout() {
    if (!this.token) return;
    try { await this.request('POST', '/auth/logout', undefined, { auth: true }); } catch {}
    this.token = '';
    localStorage.removeItem(TOKEN_KEY);
  },

  // 初始化：拉取公开内容；若已登录则拉取个人数据。
  // 返回个人数据对象（未登录 / 后端不可用返回 null）。
  async init() {
    try {
      const [cats, careCats, events, posts] = await Promise.all([
        this.request('GET', '/cats'),
        this.request('GET', '/care-cats'),
        this.request('GET', '/events'),
        this.request('GET', '/posts'),
      ]);
      this.cats = cats;
      this.careCats = careCats;
      this.events = events;
      this.posts = posts;
      this.online = true;
    } catch {
      this.online = false;
      return null;
    }
    if (!this.token) return null;
    try {
      return await this.request('GET', '/me/state', undefined, { auth: true });
    } catch (error) {
      if (error.status === 401) {
        this.token = '';
        localStorage.removeItem(TOKEN_KEY);
      }
      return null;
    }
  },
};
