# 猫良 · 给小猫安个家 — 前端代码包

猫咪领养与照护社区网站的完整前端代码（线上运行版本）。

- **线上地址**：https://maoliang.surge.sh
- **技术栈**：前端原生 HTML + CSS + JavaScript（无框架、无构建）；后端 Node.js + Express + SQLite（内置 `node:sqlite`，仅 `express` 一个依赖）
- **打包日期**：2026-12-02

![桌面端首页](preview/desktop-home.jpg)

---

## 一、快速开始

**方式 1：前后端一起跑（推荐）**

```bash
cd server
npm install   # 仅首次
npm start     # 或 node index.js
# 浏览器打开 http://localhost:3000 （前端由后端一并托管）
```

后端首次启动会自动建库 `server/maoliang.db` 并写入演示数据。

**方式 2：仅前端（离线演示）**

双击 `index.html` 即可（file:// 协议下也能运行）。此时会尝试连接 `http://127.0.0.1:3000` 的后端：

- 后端在线 → 数据来自后端（跨设备持久化）；
- 后端不在线 → 自动回退到 `localStorage` + 内置种子数据，功能照常可用。

**方式 3：纯静态服务**

```bash
cd maoliang-frontend
python -m http.server 8080
# 浏览器打开 http://127.0.0.1:8080 （会跨源访问 3000 端口的后端）
```

> 前端零构建，改完刷新即可；后端依赖仅 `express` 一个纯 JS 包。

---

## 二、目录结构

```
maoliang-frontend/
├── index.html            页面骨架、SVG 图标库、首页静态结构
├── styles.css            基础重置 + 通用组件（按钮、表单、卡片、网格）
├── journal.css           版式与业务组件（横幅、面板、列表、时间线、动效样式）
├── garden.css            「庄园」主题皮肤：设计变量、首页布局、装饰元素、移动端微调
├── adoption-book.css     领养图册（翻页画册）组件样式
├── content.js            演示数据（离线种子）：猫咪档案、活动、故事、资金公示
├── api.js                后端接入层：REST 客户端 + token 管理 + 离线降级
├── tools.js              养猫工具页的清单内容与交互
├── account.js            账号（登录/登出，走后端接口）
├── main.js               hash 路由 + 全部页面模板渲染 + 数据同步
├── motion.js             交互动效（悬停弹跳、点击反馈、减少动效适配）
├── adoption-book.js      领养图册的翻页逻辑
├── assets/               图片、字体子集、庄园装饰（45 个文件）
├── preview/              截图
└── server/               后端（Express + SQLite）
    ├── index.js          路由 + 认证 + 静态托管（约 365 行）
    ├── db.js             建库建表 + 种子写入
    ├── seed-data.js      演示种子数据（与 content.js 同步）
    ├── smoke-test.js     后端接口冒烟测试
    ├── client-test.js    前端 api.js 客户端沙箱测试
    └── make-og-image.js  生成分享图 og-image.jpg（需 sharp）
```

| 文件 | 行数 | 职责 |
|---|---:|---|
| `index.html` | 80 | 结构骨架；`#home-page` 为首页静态内容，`#route-page` 由 JS 填充子页 |
| `styles.css` | 196 | CSS 重置、排版基础、按钮/表单/卡片等原子组件 |
| `journal.css` | 807 | 最大的一块：栅格、横幅、面板、列表、多个主题变量块 |
| `garden.css` | 422 | 主题 token、首页专属布局、盆栽插画定位、两段移动端补丁 |
| `adoption-book.css` | 179 | 画册：纸张、胶带、翻页、书脊 |
| `main.js` | 590 | 路由分发 + 模板渲染 + 数据同步（乐观更新/离线降级） |
| `content.js` | 40 | 演示种子数据（离线回退用） |
| `api.js` | 81 | 后端 REST 客户端、token 管理、公开内容缓存 |
| `tools.js` | 138 | 养猫检查清单、手账工具 |
| `motion.js` | 79 | 弹簧动效，尊重 `prefers-reduced-motion` |
| `account.js` | 91 | 登录/登出（走后端接口） |
| `adoption-book.js` | 97 | 图册翻页、键盘/手势 |
| `server/index.js` | 365 | Express 路由 + 认证 + 静态托管 |

---

## 三、路由表

单页应用，全部通过 `location.hash` 切换（`main.js` 第 275 行开始）：

| 路由 | 页面 |
|---|---|
| `#home` | 首页 |
| `#adopt` | 猫咪领养列表（筛选 + 图册） |
| `#adopt/<id>` | 单只猫档案 |
| `#adopt/<id>/apply` | 领养申请表单 |
| `#adopt/<id>/message` | 与送养人沟通（演示） |
| `#publish-cat` | 发布送养 |
| `#care` · `#care/<id>` | 庄园云养 |
| `#events` · `#events/<id>` | 公益活动 / 报名 |
| `#funds` | 资金公示 |
| `#stories` · `#stories/<id>` · `#write` | 猫咪社区 / 故事 |
| `#guide` · `#tracker` · `#report` · `#ask` | 养猫工具、照护手账、发现流浪猫、问猫良 |
| `#login` · `#me` · `#inbox` · `#receipt` | 演示账号相关 |
| `#search` · `#contact` · `#about` · `#privacy` | 搜索、联系、关于、隐私说明 |

---

## 四、设计规范

### 1. 色板（`garden.css` 顶部的 `:root`）

| 变量 | 值 | 用途 |
|---|---|---|
| `--garden-sky` | `#e8e9f4` | 首页天空（浅紫） |
| `--garden-grass` | `#e2e9db` | 草地（浅绿） |
| `--garden-lilac` | `#e8dff0` | 卡片 / 横幅淡紫 |
| `--garden-apricot` | `#f5e4d3` | 卡片淡杏 |
| `--garden-blue` | `#dfe7f1` | 卡片淡蓝 |
| `--garden-butter` | `#f3ecd4` | 卡片奶油黄 |
| `--paper` | `#f9f7ed` | 页面底色（米白） |
| `--ink` | `#303954` | 主文字（深蓝墨） |
| `--accent` | `#374668` | 强调色（按钮深蓝） |
| `--line` | `#c8cbd9` | 分隔线 |

> `journal.css` 里还留有 3 组历史主题变量块（`#fff9f2` 暖橙、`#fffaf0` 米黄、`#f9f7ed` 冷白），后者覆盖前者，最终生效的是冷白那组。整理时没有删，方便你回看设计迭代。

### 2. 字体

```css
--serif: "Noto Sans SC", "Maoliang Headings", "PingFang SC", "Microsoft YaHei", sans-serif;
--sans:  "YouYuan", "Maoliang Rounded", "PingFang SC", "Microsoft YaHei", sans-serif;
```

- Windows 上优先用系统自带的**幼圆（YouYuan）**；iOS/Android 没有幼圆，会落到自托管的 `assets/fonts/*.woff2` 子集。
- 两个 woff2 是**按当前站点用字裁剪的子集**（每份约 110–140 KB，全量中文字体要 3–8 MB）。

⚠️ **新增文案时注意**：如果出现子集里没有的汉字，那个字会回退成系统字体（同一个句子里字体不一致）。届时要重新生成字体子集，或者把 `--sans/--serif` 直接换成系统字体栈。

### 3. 形状与纹理

- 圆角是不规则的「贴纸边」：`--sticker-edge: 23px 32px 26px 27px / 24px 26px 30px 25px`
- 纸纹：`assets/paper-grain-alpha.webp` —— 白色/黑色颗粒的**带 alpha 通道**纹理，靠正常叠加产生纸张质感。
- ⚠️ **不要改回 `background-blend-mode`**，原因见下一节。

### 4. 断点

| 断点 | 说明 |
|---|---|
| `≤360px` | 超小屏微调 |
| `≤460–510px` | 单列化、卡片 2 列 |
| `≤580–650px` | 手机导航、横幅压缩、筛选单行 |
| `≤740–760px` | 平板竖屏 |
| `≤850–950px` | 平板横向 |
| `>940px` | 桌面三栏 |

内容宽度：`min(1120px, calc(100% - 88px))`，手机端 `calc(100% - 40px)`。

---

## 五、三个关键修复（改动记录）

### 1. iPhone 上整页背景变灰（重要）

**现象**：手机上所有浅色背景变成灰噪点，电脑正常。

**原因**：原来纸纹用一张 **256×256 的不透明灰噪点图** + `background-blend-mode: soft-light` 与底色混合。iOS Safari 有个 WebKit 老 bug（[#259081](https://bugs.webkit.org/show_bug.cgi?id=259081)）：平铺贴图小于 256px 时**直接忽略混合模式**，于是灰噪点原样铺满全屏。

**修复**：
- 用算法从原图反推出 alpha 值，重新生成 `paper-grain-alpha.webp`（白/黑颗粒 + 3%–18% 透明度）；
- 删掉全部 `background-blend-mode`，改为普通的 alpha 叠加 —— 所有浏览器同一条渲染路径。

### 2. 移动端排版微调（`garden.css` 末尾第 1 个 `@media (max-width:640px)`）

- 左右留白 14px → 20px
- 标题层级：桌面 `clamp(1.6rem, 3.6vw, 2.35rem)` 在手机上被压到 1.6rem，与 16px 正文几乎同大 → 提到 1.7–2.05rem
- 服务卡片：插图 83×58 → 64×45，标题加大、说明缩小
- 「常用工具」4 个按钮 3+1 → 2×2 网格
- 首屏纵向留白收紧

### 3. 领养页压缩（`garden.css` 末尾第 2 个 `@media (max-width:640px)` + `main.js` 的 `renderAdopt`）

- 「它们正在等家」标题 29.6px → 24px
- 删除标语「领养代替购买，温柔奔赴每一份毛茸茸的期待。」（`main.js` 的 `sectionSlogans.adopt` 已移除）
- 横幅最小高度 145px → 104px
- 筛选区压成一行：`[搜索框] [性别] [筛选]`，高度从 ~150px 降到 59px

效果：页面总高 1795px → 1575px，第一张猫照从 646px 提到约 490px，**手机首屏即可看到照片**。

![手机端领养页](preview/mobile-adopt.jpg)

---

## 六、注意事项

1. **后端可选**。启动 `server/` 后，登录、申请、留言、手账等改由 SQLite 持久化（换设备互通）；不启动后端则自动回退到 `localStorage` 本机缓存。登录为「手机号 + 验证码」，开发模式下验证码打印在后端控制台。
2. **演示数据**在 `content.js`，改猫咪/活动/故事内容通常只动这里。
3. **图片**：`assets/demo-cats/` 是猫照，`assets/garden/` 是盆栽/蝴蝶等装饰，其余 `cutout-*.webp` 是各栏目插画。
4. **部署**：站点托管在 surge.sh，发布命令
   ```bash
   surge ./ maoliang.surge.sh
   ```
   首次使用需 `surge login`。发布产物里会多出 `CNAME` 和 `.surge/` 两个文件（部署元数据，本包未包含，不影响运行）。
5. 页面里「演示」「示例」字样的文案是有意保留的，说明这是演示站。

---

## 七、版权说明

- 代码与文案：本项目自有。
- 字体：woff2 为站点用字子集，来源字体请确认授权（幼圆 / Noto Sans SC）。
- 猫照：`assets/demo-cats/` 为演示图片，正式上线前建议替换为自有版权素材。

---

## 八、后端服务（Node + Express + SQLite）

前端默认仍是纯静态、可离线运行；`server/` 目录提供可选后端，接上后数据跨设备持久化。

### 启动

```bash
cd server
npm install   # 仅首次
npm start     # 或 node index.js，默认 3000 端口
```

首次启动自动建库 `server/maoliang.db` 并写入种子数据（与 `content.js` 一致）。前端由后端一并托管，浏览器打开 `http://localhost:3000` 即可。

### 认证

- `POST /api/auth/send-code`（`{phone}`）：校验手机号，生成 6 位验证码（默认 5 分钟有效、60 秒重发限制、最多校验 5 次），开发模式下打印到后端控制台；另有每 IP 每小时发码上限（默认 10 次）。
- `POST /api/auth/login`（`{phone, code, remember}`）：校验验证码（一次性使用），按手机号 find-or-create 用户，签发 token。`remember` 为真 → 会话 30 天，否则 7 天；过期后需重新登录。
- 其余写接口需 `Authorization: Bearer <token>`；过期会话自动失效，并在服务启动时清理。
- 前端把 token 存在 `localStorage`（`maoliang-token`），登录/登出走接口。
- `GET /api/health`：健康检查。

### 数据与表

| 类别 | 表 |
|---|---|
| 账号 | `users`、`sessions`、`verification_codes` |
| 公开内容 | `cats`、`care_cats`、`events`、`posts`、`comments`、`likes` |
| 用户私有 | `favorites`、`applications`、`messages`、`bookings`、`supports`、`guide`、`pets`、`pet_logs`、`reminders`、`reports` |

公开内容（猫咪/活动/帖子）与评论、点赞是全局共享的；申请、预约、资助、手账等按用户隔离。

### 接口一览

```
公开：  GET /api/cats · /care-cats · /events · /posts
认证：  POST /api/auth/send-code · /auth/login · /auth/logout   GET /api/health
个人：  GET /api/me/state   PATCH /api/me/profile
收藏/清单： POST /api/favorites/:catId（切换）  POST /api/guide/:key（切换）
领养：  POST /api/applications · /cats · /messages
云养：  POST /api/supports
活动：  POST /api/bookings   DELETE /api/bookings/:id
社区：  POST /api/posts · /posts/:id/comments · /posts/:id/like（切换）
手账：  POST /api/pets · /pets/:id/logs · /pets/:id/reminders   PATCH /api/reminders/:id
流浪猫： POST /api/reports
```

### 环境变量（均可选）

| 变量 | 默认 | 说明 |
|---|---|---|
| `PORT` | `3000` | 服务端口 |
| `CODE_TTL_MS` | `300000` | 验证码有效期（毫秒） |
| `RESEND_MS` | `60000` | 同号码重发间隔（毫秒） |
| `MAX_ATTEMPTS` | `5` | 验证码最多校验次数 |
| `SESSION_TTL_MS` | `604800000` | 普通登录会话时长（默认 7 天） |
| `REMEMBER_TTL_MS` | `2592000000` | 「保持登录」会话时长（默认 30 天） |
| `SEND_CODE_IP_LIMIT` | `10` | 每 IP 每小时发码上限 |

### 前端接入方式（`api.js`）

1. 启动时先以 `content.js` 种子 + `localStorage` 缓存渲染，再异步 `api.init()` 拉取后端公开内容与个人数据，成功后覆盖本地。
2. 写操作统一「本地乐观更新 + 后端同步」：已登录且后端在线时走接口并采用服务端记录（含服务端生成的 id/date）；后端不可达时退化为本地记录；业务校验失败则提示。
3. 登录后调用 `syncAccount()` 重新拉取带 token 的数据，刷新 `owned`/`liked` 标记与个人收藏等。

### 行为变化（相对纯前端版）

- 接上后端后，申请、预约、资助、手账、留言等**换设备互通**；评论、点赞对所有登录用户可见。
- 登录依赖后端：后端未启动时点击登录会提示「无法连接服务器」。
- 离线状态下产生的本地记录不会自动回传后端（演示简化处理）。

### 测试

```bash
cd server
node index.js          # 终端 A
node smoke-test.js     # 终端 B：跑通登录 + 全部实体增删改
node client-test.js    # 终端 B：沙箱验证前端 api.js 客户端
```

---

## 九、SEO 与分享

`index.html` 的 `<head>` 已配置 Open Graph 与 Twitter Card，用于微信 / Facebook / Twitter 等平台分享时的卡片展示：

- `og:title` / `og:description` / `og:image` / `og:url`：分享标题、摘要、配图、链接。
- `twitter:card`：`summary_large_image`（大图卡片）。
- 分享图 `assets/og-image.jpg`（1200×630 JPG），由首页 hero 图 `assets/window-cats.webp` 生成。

⚠️ `og:url`、`og:image`、`canonical` 用的是线上域名 `https://maoliang.surge.sh`。换域名部署时，需同步更新 `index.html` 里的这几处绝对地址（以及本文件顶部的线上地址）。
