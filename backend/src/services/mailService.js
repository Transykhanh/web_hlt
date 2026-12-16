const nodemailer = require('nodemailer');

function createMailTransporter() {
  const host = process.env.MAILTRAP_HOST || process.env.SMTP_HOST;
  const port = Number(process.env.MAILTRAP_PORT || process.env.SMTP_PORT || 587);
  const user = process.env.MAILTRAP_USER || process.env.SMTP_USER;
  const pass = process.env.MAILTRAP_PASS || process.env.SMTP_PASS;

  if (!host || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('SMTP host/port is not configured.');
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    ...(user && pass ? { auth: { user, pass } } : {}),
  });
}

async function sendPasswordResetOtp(to, otp) {
  const fromAddress = process.env.MAIL_FROM || process.env.SMTP_USER || process.env.MAILTRAP_USER;
  if (!fromAddress) throw new Error('MAIL_FROM or SMTP_USER is not configured.');
  const from = fromAddress.includes('<') ? fromAddress : `"CodeLearn" <${fromAddress}>`;
  const transporter = createMailTransporter();
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;color:#26364b">
      <h2 style="color:#1d3557">Mã xác nhận đặt lại mật khẩu</h2>
      <p>Xin chào,</p>
      <p>Bạn đã yêu cầu đặt lại mật khẩu cho tài khoản CodeLearn.</p>
      <p>Mã OTP của bạn là:</p>
      <div style="font-size:32px;font-weight:bold;letter-spacing:8px;color:#e76f51;text-align:center;padding:16px;background:#f6f7f9;border-radius:8px;margin:16px 0">${otp}</div>
      <p>Mã có hiệu lực trong 10 phút. Không chia sẻ mã này với bất kỳ ai.</p>
      <p>Nếu bạn không yêu cầu, hãy bỏ qua email này.</p>
    </div>
  `;

  await transporter.sendMail({
    from,
    to,
    subject: 'Mã OTP đặt lại mật khẩu — CodeLearn',
    text: `Mã đặt lại mật khẩu CodeLearn của bạn là ${otp}. Mã có hiệu lực trong 10 phút.`,
    html,
  });
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

async function sendPaymentReceipt(order, user, payment) {
  if (!order || !user?.email) throw new Error('Receipt order or recipient is missing.');

  const fromAddress = process.env.MAIL_FROM || process.env.SMTP_USER || process.env.MAILTRAP_USER;
  if (!fromAddress) throw new Error('MAIL_FROM or SMTP_USER is not configured.');
  const from = fromAddress.includes('<') ? fromAddress : `"CodeLearn" <${fromAddress}>`;
  const money = new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(order.amount || 0);
  const paidDate = new Date(order.paidAt || payment?.paidAt || Date.now()).toLocaleString('vi-VN', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  });
  const details = [
    ['Mã đơn hàng', order.orderCode],
    ['Khóa học', order.courseId?.title || '—'],
    ['Học viên', user.fullName || user.email],
    ['Ngày thanh toán', paidDate],
    ['Phương thức', order.paymentMethod || payment?.method || 'Stripe'],
    ['Mã giao dịch', payment?.transactionCode || '—'],
  ];
  const rows = details.map(([label, value]) => `<tr>
    <td style="padding:9px 0;color:#627086">${escapeHtml(label)}</td>
    <td style="padding:9px 0;text-align:right;font-weight:600">${escapeHtml(value)}</td>
  </tr>`).join('');
  const html = `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#26364b">
    <div style="padding:24px;border-radius:12px 12px 0 0;background:#1d3557;color:#fff">
      <h1 style="margin:0;font-size:22px">Thanh toán thành công</h1>
      <p style="margin:8px 0 0">Cảm ơn bạn đã mua khóa học tại CodeLearn.</p>
    </div>
    <div style="padding:24px;border:1px solid #dde3eb;border-top:0;border-radius:0 0 12px 12px;background:#fff">
      <h2 style="margin:0 0 12px;font-size:16px">Hóa đơn thanh toán</h2>
      <table style="width:100%;border-collapse:collapse;font-size:14px">${rows}
        <tr><td style="padding:14px 0 0;border-top:1px solid #dde3eb">Tổng tiền</td>
        <td style="padding:14px 0 0;border-top:1px solid #dde3eb;text-align:right;color:#e76f51;font-size:18px;font-weight:700">${escapeHtml(money)}</td></tr>
      </table>
      <p style="margin:24px 0 0;color:#627086;font-size:13px">Bạn có thể bắt đầu học trong mục Khóa học của tôi.</p>
    </div>
  </div>`;
  const text = [
    'Thanh toán thành công - CodeLearn',
    ...details.map(([label, value]) => `${label}: ${value}`),
    `Tổng tiền: ${money}`,
  ].join('\n');

  const transporter = createMailTransporter();
  await transporter.sendMail({
    from,
    to: user.email,
    subject: `Hóa đơn ${order.orderCode} - CodeLearn`,
    text,
    html,
  });
}

module.exports = { sendPasswordResetOtp, sendPaymentReceipt };
