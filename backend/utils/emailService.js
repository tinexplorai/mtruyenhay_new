const nodemailer = require('nodemailer');

// Email transporter config
let transporter = null;

function initEmailService() {
  const smtpHost = process.env.SMTP_HOST;
  const smtpPort = process.env.SMTP_PORT;
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;

  if (!smtpHost || !smtpUser || !smtpPass) {
    console.log('[Email] SMTP not configured. Email notifications disabled.');
    return false;
  }

  transporter = nodemailer.createTransport({
    host: smtpHost,
    port: parseInt(smtpPort) || 587,
    secure: parseInt(smtpPort) === 465,
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
  });

  console.log('[Email] SMTP configured:', smtpHost);
  return true;
}

async function sendEmail({ to, subject, html, text }) {
  if (!transporter) {
    console.log('[Email] Skip sending (not configured):', to, subject);
    return { success: false, reason: 'SMTP not configured' };
  }

  try {
    const info = await transporter.sendMail({
      from: process.env.SMTP_FROM || `"mtruyenhay" <${smtpUser}>`,
      to,
      subject,
      html,
      text: text || html.replace(/<[^>]*>/g, ''),
    });

    console.log('[Email] Sent:', to, '| Message ID:', info.messageId);
    return { success: true, messageId: info.messageId };
  } catch (err) {
    console.error('[Email] Failed:', to, '|', err.message);
    return { success: false, error: err.message };
  }
}

// Email templates
function renderPurchaseCreatedEmail(user, purchase, story) {
  const formatVND = (amount) => new Intl.NumberFormat('vi-VN').format(amount) + 'đ';
  
  return {
    subject: `🛒 Đơn mua truyện "${story.title}" đã được tạo`,
    html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { background: linear-gradient(135deg, #06b6d4, #34d399); padding: 30px; text-align: center; border-radius: 12px 12px 0 0; }
    .header h1 { color: white; margin: 0; font-size: 24px; }
    .content { background: #f9fafb; padding: 30px; border-radius: 0 0 12px 12px; }
    .info-box { background: white; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #06b6d4; }
    .transfer-info { background: #f0f9ff; padding: 15px; border-radius: 8px; margin: 15px 0; }
    .transfer-row { display: flex; justify-content: space-between; margin: 8px 0; }
    .transfer-label { color: #6b7280; }
    .transfer-value { font-weight: bold; color: #1f2937; }
    .transfer-content { font-family: monospace; background: white; padding: 10px; border-radius: 4px; text-align: center; font-size: 14px; color: #06b6d4; }
    .btn { display: inline-block; padding: 12px 30px; background: linear-gradient(135deg, #06b6d4, #34d399); color: white; text-decoration: none; border-radius: 8px; font-weight: bold; margin: 20px 0; }
    .footer { text-align: center; color: #9ca3af; font-size: 12px; margin-top: 30px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>🎉 Đơn mua truyện đã được tạo!</h1>
    </div>
    <div class="content">
      <p>Chào <strong>${user.username || user.email}</strong>,</p>
      <p>Cảm ơn bạn đã mua truyện trên <strong>mtruyenhay</strong>. Đơn hàng của bạn đã được tạo thành công!</p>
      
      <div class="info-box">
        <p><strong>📚 Truyện:</strong> ${story.title}</p>
        <p><strong>📄 Số chương:</strong> ${purchase.chapterCount} chương</p>
        <p><strong>💰 Giá:</strong> ${formatVND(purchase.price)}</p>
        <p><strong>⏱️ Thời hạn:</strong> 365 ngày</p>
      </div>

      <h3>💳 Thông tin thanh toán:</h3>
      <div class="transfer-info">
        <div class="transfer-row">
          <span class="transfer-label">Ngân hàng:</span>
          <span class="transfer-value">${purchase.transferInfo?.bankName || 'Vietcombank'}</span>
        </div>
        <div class="transfer-row">
          <span class="transfer-label">Số tài khoản:</span>
          <span class="transfer-value">${purchase.transferInfo?.accountNumber}</span>
        </div>
        <div class="transfer-row">
          <span class="transfer-label">Chủ tài khoản:</span>
          <span class="transfer-value">${purchase.transferInfo?.accountName}</span>
        </div>
        <div class="transfer-row">
          <span class="transfer-label">Số tiền:</span>
          <span class="transfer-value" style="color: #06b6d4; font-size: 18px;">${formatVND(purchase.price)}</span>
        </div>
        <div style="margin-top: 15px;">
          <span class="transfer-label">Nội dung chuyển khoản:</span>
          <div class="transfer-content">${purchase.transferInfo?.transferContent}</div>
        </div>
      </div>

      <p><strong>⚠️ Lưu ý quan trọng:</strong></p>
      <ul>
        <li>Chuyển khoản <strong>đúng số tiền</strong> hiển thị ở trên</li>
        <li>Ghi <strong>đúng nội dung</strong> để hệ thống tự động xác nhận</li>
        <li>Admin sẽ duyệt đơn trong vòng <strong>24 giờ</strong> làm việc</li>
        <li>Sau khi xác nhận, bạn sẽ nhận được email thông báo và có thể đọc ngay</li>
      </ul>

      <div style="text-align: center;">
        <a href="https://mtruyenhay.com/truyen/${story.slug}" class="btn">📖 Xem truyện</a>
      </div>

      <p>Cần hỗ trợ? Reply email này hoặc liên hệ: <strong>support@mtruyenhay.com</strong></p>

      <div class="footer">
        <p>© 2026 mtruyenhay. All rights reserved.</p>
      </div>
    </div>
  </div>
</body>
</html>
    `,
  };
}

function renderPurchaseConfirmedEmail(user, purchase, story) {
  const formatVND = (amount) => new Intl.NumberFormat('vi-VN').format(amount) + 'đ';
  
  return {
    subject: `✅ Truyện "${story.title}" đã được mở khóa!`,
    html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { background: linear-gradient(135deg, #10b981, #34d399); padding: 30px; text-align: center; border-radius: 12px 12px 0 0; }
    .header h1 { color: white; margin: 0; font-size: 24px; }
    .content { background: #f9fafb; padding: 30px; border-radius: 0 0 12px 12px; }
    .info-box { background: white; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #10b981; }
    .btn { display: inline-block; padding: 12px 30px; background: linear-gradient(135deg, #10b981, #34d399); color: white; text-decoration: none; border-radius: 8px; font-weight: bold; margin: 20px 0; }
    .footer { text-align: center; color: #9ca3af; font-size: 12px; margin-top: 30px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>✅ Truyện đã được mở khóa!</h1>
    </div>
    <div class="content">
      <p>Chào <strong>${user.username || user.email}</strong>,</p>
      <p>🎉 Thanh toán của bạn đã được xác nhận thành công!</p>
      
      <div class="info-box">
        <p><strong>📚 Truyện:</strong> ${story.title}</p>
        <p><strong>💰 Đã thanh toán:</strong> ${formatVND(purchase.price)}</p>
        <p><strong>⏱️ Truy cập đến:</strong> ${new Date(purchase.expiresAt).toLocaleDateString('vi-VN')}</p>
      </div>

      <p>Bạn có thể đọc toàn bộ chương của truyện ngay bây giờ. Chúc bạn đọc truyện vui vẻ!</p>

      <div style="text-align: center;">
        <a href="https://mtruyenhay.com/truyen/${story.slug}" class="btn">📖 Đọc ngay</a>
      </div>

      <p><strong>Lưu ý:</strong> Quyền truy cập có hiệu lực trong 365 ngày kể từ ngày xác nhận.</p>

      <div class="footer">
        <p>© 2026 mtruyenhay. All rights reserved.</p>
      </div>
    </div>
  </div>
</body>
</html>
    `,
  };
}

function renderPurchaseRejectedEmail(user, purchase, story, reason) {
  const formatVND = (amount) => new Intl.NumberFormat('vi-VN').format(amount) + 'đ';
  
  return {
    subject: `❌ Đơn mua truyện "${story.title}" đã bị hủy`,
    html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { background: linear-gradient(135deg, #ef4444, #f87171); padding: 30px; text-align: center; border-radius: 12px 12px 0 0; }
    .header h1 { color: white; margin: 0; font-size: 24px; }
    .content { background: #f9fafb; padding: 30px; border-radius: 0 0 12px 12px; }
    .info-box { background: white; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #ef4444; }
    .footer { text-align: center; color: #9ca3af; font-size: 12px; margin-top: 30px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>❌ Đơn hàng đã bị hủy</h1>
    </div>
    <div class="content">
      <p>Chào <strong>${user.username || user.email}</strong>,</p>
      <p>Đơn mua truyện của bạn đã bị hủy.</p>
      
      <div class="info-box">
        <p><strong>📚 Truyện:</strong> ${story.title}</p>
        <p><strong>💰 Số tiền:</strong> ${formatVND(purchase.price)}</p>
        <p><strong>❌ Lý do:</strong> ${reason || 'Không xác định'}</p>
      </div>

      <p>Nếu bạn cho rằng đây là nhầm lẫn, vui lòng liên hệ support để được hỗ trợ.</p>

      <div class="footer">
        <p>© 2026 mtruyenhay. All rights reserved.</p>
        <p>Email: support@mtruyenhay.com</p>
      </div>
    </div>
  </div>
</body>
</html>
    `,
  };
}

module.exports = {
  initEmailService,
  sendEmail,
  renderPurchaseCreatedEmail,
  renderPurchaseConfirmedEmail,
  renderPurchaseRejectedEmail,
};
