// 一次性脚本：把首页 hero 图（window-cats.webp）转成 1200×630 的 JPG 分享图（og:image）。
// 用法：cd server && node make-og-image.js（需先 npm install sharp）
const path = require('path');
const sharp = require('sharp');

const src = path.join(__dirname, '..', 'assets', 'window-cats.webp');
const dest = path.join(__dirname, '..', 'assets', 'og-image.jpg');

(async () => {
  await sharp(src)
    .resize(1200, 630, { fit: 'cover', position: 'attention' })
    .jpeg({ quality: 85, mozjpeg: true })
    .toFile(dest);
  const meta = await sharp(dest).metadata();
  console.log('已生成分享图：assets/og-image.jpg  ' + meta.width + 'x' + meta.height);
})();
