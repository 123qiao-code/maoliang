// 验证码发送抽象层。
// 当前为「开发模式」：把验证码打印到服务端控制台，方便本地联调（不会真实发送短信）。
// 接入真实短信服务商时，只需替换 sendVerificationCode 的实现，例如：
//   - 阿里云: https://help.aliyun.com/zh/sms/developer-reference/api-send-sms
//   - 腾讯云: https://cloud.tencent.com/document/product/382/55981
//   - Twilio: 用 twilio SDK 的 client.messages.create(...)
async function sendVerificationCode(phone, code) {
  console.log('');
  console.log('┌─────────────────────────────────────────────┐');
  console.log(`│  [短信·开发模式]  验证码发送到 ${phone}  │`);
  console.log(`│  验证码：${code}（5 分钟内有效）          │`);
  console.log('└─────────────────────────────────────────────┘');
  console.log('');
}

module.exports = { sendVerificationCode };
