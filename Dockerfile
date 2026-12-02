# 猫良 —— 前端 + Express/SQLite 后端
# 基础镜像：Node 24 LTS（node:sqlite 自 22.13 起无需 --experimental-sqlite，
# 24.15+ 起不再打印实验警告，且为内置模块，无需任何原生编译依赖）
FROM node:24-alpine

WORKDIR /app

# 1) 先复制依赖清单并安装，利用 Docker 层缓存
COPY server/package.json server/package-lock.json ./server/
RUN cd server && npm ci --omit=dev

# 2) 复制其余代码（前端在仓库根目录，后端在 server/；
#    server/index.js 用 express.static(__dirname/..) 一并托管根目录前端）
COPY . .

ENV NODE_ENV=production
# 本地 docker run 默认监听 3000；Render 运行时注入 PORT=10000 会覆盖此值，
# index.js 的 app.listen(process.env.PORT || 3000) 会自动适配。
ENV PORT=3000

EXPOSE 3000

WORKDIR /app/server
CMD ["node", "index.js"]
