# 💳 Purchase Feature Documentation

## 📋 Overview

Chức năng mua truyện VIP với 3 pricing tiers, 4 payment methods, email notifications, và auto-confirm webhook.

---

## 🏷️ Pricing Tiers

| Tier | Chapter Count | Price | Label |
|------|---------------|-------|-------|
| Short | ≤ 499 | 100.000đ | ≤ 499 chương |
| Medium | 500 – 1500 | 200.000đ | 500 – 1500 chương |
| Long | > 1500 | 300.000đ | > 1500 chương |

**Thời hạn truy cập:** 365 ngày kể từ ngày xác nhận.

---

## 💳 Payment Methods

| Method | Key | Description |
|--------|-----|-------------|
| 🏦 Bank Transfer | `bank_transfer` | Hiển thị thông tin STK để user chuyển khoản |
| 📱 QR Code | `qr_code` | Tạo mã QR VietQR tự động |
| 💜 MoMo | `momo` | Hiển thị số điện thoại MoMo |
| 💙 ZaloPay | `zalopay` | Hiển thị số điện thoại ZaloPay |

---

## 🔧 Setup Payment Config

### Option 1: Via Admin Panel (Recommended)
1. Đăng nhập admin account
2. Vào **Admin Dashboard** → Tab **💳 Cấu hình thanh toán**
3. Điền thông tin thật:
   - Ngân hàng, STK, tên chủ tài khoản
   - MoMo phone & name
   - ZaloPay phone & name
4. Click **Lưu thay đổi**

### Option 2: Via Script
```bash
cd backend
# Edit setup-payment-config.js với thông tin thật
node setup-payment-config.js
```

---

## 📧 Email Notifications

### Setup SMTP
Thêm vào `.env`:
```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
SMTP_FROM="mtruyenhay" <your-email@gmail.com>
```

**Với Gmail:** Dùng App Password (không phải password thường):
1. Bật 2FA trên Google Account
2. Vào https://myaccount.google.com/apppasswords
3. Tạo app password cho "Mail"
4. Copy vào `SMTP_PASS`

### Email Templates
3 loại email tự động gửi:
1. **Purchase Created** — Khi user tạo đơn hàng
2. **Purchase Confirmed** — Khi admin confirm (hoặc auto-confirm)
3. **Purchase Rejected** — Khi admin hủy đơn

---

## 🤖 Auto-Confirm Webhook

### Bank Webhook Endpoint
```
POST /api/purchases/webhook/bank
Content-Type: application/json

{
  "accountNumber": "0711001708239",
  "amount": 300000,
  "transferContent": "MUAROI than-dao-dan-ton-1 840a61",
  "transactionId": "VCB20260528001",
  "transactionTime": "2026-05-28T15:30:00Z"
}
```

### Response
```json
{
  "success": true,
  "message": "Purchase auto-confirmed",
  "purchaseId": "6a17fdea176ccb84d12c2d28"
}
```

### Integration với Bank API
**Vietcombank Digipay API** (example):
- Đăng ký webhook URL với bank
- Bank sẽ gọi webhook khi nhận được chuyển khoản
- Hệ thống tự động confirm purchase + gửi email

**MoMo/ZaloPay:**
- Tương tự, dùng webhook URL từ payment gateway
- Verify signature để đảm bảo security

---

## 🧪 Testing

### Test Purchase Flow
```bash
cd backend
node test-purchase-flow.js
```

Output mong đợi:
```
✅ Payment config loaded
✅ Purchase order created
✅ Admin confirm simulated
✅ Access check working
```

### Manual Test Checklist

#### User Flow:
- [ ] Đăng nhập → vào trang truyện
- [ ] Thấy nút "🔓 Mua riêng truyện"
- [ ] Click → modal hiện ra
- [ ] Chọn payment method → xác nhận
- [ ] Thấy thông tin chuyển khoản
- [ ] Sau khi admin confirm → đọc được full chapter

#### Admin Flow:
- [ ] Vào Admin → tab "Đơn mua"
- [ ] Thấy đơn pending với transfer content
- [ ] Click "✅ Duyệt" → đơn confirmed
- [ ] User nhận được email thông báo

---

## 📊 Database Schema

### Purchase Model
```js
{
  user: ObjectId,              // Reference to User
  story: ObjectId,             // Reference to Story
  price: Number,               // Price in VND
  chapterCount: Number,        // Story chapter count
  tier: String,                // 'short' | 'medium' | 'long'
  paymentMethod: String,       // 'bank_transfer' | 'qr_code' | 'momo' | 'zalopay'
  paymentStatus: String,       // 'pending' | 'confirmed' | 'expired' | 'refunded'
  transferInfo: {
    bankName: String,
    accountNumber: String,
    accountName: String,
    transferContent: String,   // e.g. "MUAROI story-slug userId"
    amount: Number,
    transactionId: String,     // Auto-confirm only
    transactionTime: Date,     // Auto-confirm only
  },
  paymentNote: String,
  confirmedAt: Date,
  confirmedBy: String,         // 'auto' | 'admin' | 'system'
  expiresAt: Date,             // Access expiry (365 days)
  createdAt: Date,
  updatedAt: Date,
}
```

### Indexes
```js
purchaseSchema.index({ user: 1, story: 1, paymentStatus: 1 });
purchaseSchema.index({ paymentStatus: 1, createdAt: -1 });
```

---

## 🔐 Security Notes

### Webhook Security
- **IP Whitelist:** Chỉ accept từ bank's webhook IPs
- **Signature Verification:** Verify HMAC signature từ bank
- **Idempotency:** Check `transactionId` để tránh double-confirm

### Purchase Validation
- Check user already purchased before creating new order
- Validate payment method against config
- Sanitize transfer content (prevent injection)

---

## 🚨 Common Issues

### 1. User không thấy nút "Mua riêng"
- Check: User đã đăng nhập chưa?
- Check: User đã mua truyện này chưa? (`hasPurchased` state)

### 2. Email không gửi được
- Check: SMTP config trong `.env`
- Check: Console log `[Email]` messages
- Check: Gmail App Password (không dùng password thường)

### 3. Auto-confirm không hoạt động
- Check: Webhook endpoint accessible từ internet?
- Check: `PAYMENT_ACCOUNT_NUMBER` env var
- Check: Transfer content format matches `MUAROI ...`

### 4. Payment config không lưu
- Check: Admin permissions
- Check: SiteSetting model exists
- Check: DB connection

---

## 📈 Future Enhancements

- [ ] **Renewal flow** — User gia hạn sau 365 ngày
- [ ] **Bundle purchases** — Mua nhiều truyện giảm giá
- [ ] **Refund flow** — Admin hoàn tiền với lý do
- [ ] **Purchase analytics** — Dashboard thống kê doanh thu
- [ ] **Multi-currency** — Support USD, EUR...
- [ ] **Crypto payments** — Bitcoin, ETH via Coinbase Commerce
- [ ] **Subscription model** — Monthly VIP membership

---

## 📞 Support

Cần hỗ trợ? Contact:
- Email: support@mtruyenhay.com
- GitHub: [Issues](https://github.com/your-repo/mtruyenhay/issues)

---

**Version:** 1.0.0  
**Last Updated:** 2026-05-28
