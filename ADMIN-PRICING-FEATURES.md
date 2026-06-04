# 💰 Admin Pricing & Unlock Features

## 🎯 Tính năng mới

### 1. **Custom Pricing** — Admin set giá riêng cho từng truyện
### 2. **Free Chapter Limit** — Admin set từ chương mấy bắt đầu VIP (mặc định 100)
### 3. **Manual Unlock** — Admin mở khóa truyện bất kỳ cho user bất kỳ

---

## 📊 Database Schema Updates

### Story Model — Thêm fields:
```js
{
  customPrice: Number | null,        // null = dùng default tier pricing
  freeChapterLimit: Number | null,   // null = dùng global setting (100)
}
```

### PurchaseUnlock Model — Mới:
```js
{
  user: ObjectId,
  story: ObjectId,
  unlockType: 'free' | 'paid' | 'compensation' | 'vip',
  price: Number,                     // 0 cho free unlocks
  unlockedBy: ObjectId (admin),
  note: String,
  permanent: Boolean (default: true),
  expiresAt: Date | null,
}
```

---

## 🔌 API Endpoints

### Admin: Manual Unlock
```http
POST /api/purchases/admin/unlock
Content-Type: application/json
Authorization: Bearer <admin-token>

{
  "userId": "xxx",
  "storyId": "yyy",
  "unlockType": "free",
  "price": 0,
  "note": "Bồi thường sự cố",
  "permanent": true
}
```

### Admin: List Unlocks
```http
GET /api/purchases/admin/unlocks?page=1&limit=20
```

### Admin: Remove Unlock
```http
DELETE /api/purchases/admin/unlock/:id
```

### Admin: Set Custom Pricing
```http
POST /api/purchases/admin/custom-price
{
  "storyId": "xxx",
  "customPrice": 150000,      // null để reset về default
  "freeChapterLimit": 50      // null để reset về global default
}
```

### Admin: Get Settings
```http
GET /api/purchases/admin/settings
```

### Admin: Update Settings
```http
PUT /api/purchases/admin/settings
{
  "defaultFreeChapterLimit": 100,
  "enablePurchases": true
}
```

---

## 🎨 Frontend Components

### 1. AdminUnlocksTab.jsx
- Search user & story
- Unlock form với các options:
  - Loại unlock (free/paid/compensation/vip)
  - Giá tiền (nếu paid)
  - Vĩnh viễn hoặc có thời hạn
  - Ghi chú
- Table danh sách unlocks
- Xóa unlock

### 2. Story Pricing (tích hợp vào Admin Story Form)
- Input: Custom Price (null = default)
- Input: Free Chapter Limit (null = global default)
- Show calculated price preview

---

## 🔍 Logic Updates

### Chapter Access Control
```js
// Check access
hasPurchased = Purchase.hasActivePurchase(userId, storyId)
hasManualUnlock = PurchaseUnlock.hasActiveUnlock(userId, storyId)
hasAccess = hasPurchased || hasManualUnlock

// Get free chapter limit
freeChapterLimit = story.freeChapterLimit || globalSetting || 100

// Determine if chapter is free
isStoryShort = story.chapterCount <= freeChapterLimit
isFreeChapter = isStoryShort || chapter.chapterNumber <= freeChapterLimit

// Truncate if no access AND not free
if (!hasAccess && !isStoryShort && !isFreeChapter) {
  content = truncate(content, 30%) + VIP_PROMPT
}
```

---

## 🧪 Test Cases

### Custom Pricing
```
1. Admin set custom price 150k cho truyện 500 chương (default 200k)
2. User thấy giá 150k thay vì 200k
3. Reset customPrice → giá về 200k
```

### Free Chapter Limit
```
1. Admin set freeChapterLimit = 50 cho truyện 200 chương
2. User đọc chapters 1-50: FREE
3. User đọc chapters 51+: VIP preview
4. Reset freeChapterLimit → về global default (100)
```

### Manual Unlock
```
1. Admin mở khóa truyện A cho user X (free)
2. User X đọc full truyện A
3. Admin xóa unlock
4. User X lại thấy VIP preview
```

### Permanent vs Temporary
```
1. Admin mở khóa 30 ngày cho user Y
2. Sau 30 ngày, unlock hết hạn
3. User Y lại thấy VIP preview
```

---

## 📁 Files Modified/Created

### Backend:
- ✅ `models/Story.js` — Thêm customPrice, freeChapterLimit
- ✅ `models/PurchaseUnlock.js` — NEW
- ✅ `routes/purchases.js` — Thêm admin endpoints
- ✅ `routes/chapters.js` — Check unlocks & custom limits
- ✅ `routes/stories.js` — Trả về pricing info
- ✅ `utils/emailService.js` — (optional: email khi unlock)

### Frontend:
- ✅ `components/AdminUnlocksTab.jsx` — NEW
- ✅ `services/api.js` — Thêm API methods
- ⏳ `pages/AdminPage.jsx` — Thêm tab Unlocks & Pricing (cần integrate)

---

## 🚀 Usage Examples

### Admin Dashboard → Manual Unlock
1. Vào Admin → Tab "Mở khóa thủ công"
2. Search user → Chọn user
3. Search truyện → Chọn truyện
4. Chọn loại unlock (Free/Paid/Compensation/VIP)
5. Điền ghi chú → Click "Mở khóa"

### Admin Dashboard → Custom Pricing
1. Vào Admin → Quản lý truyện → Edit truyện
2. Scroll xuống "Pricing Settings"
3. Nhập custom price (hoặc để trống = default)
4. Nhập free chapter limit (hoặc để trống = 100)
5. Lưu

---

## 💡 Best Practices

### Manual Unlock
- ✅ Dùng cho: Bồi thường sự cố, VIP users, khuyến mãi
- ⚠️ Ghi chú rõ lý do
- ⚠️ Permanent chỉ khi thực sự cần

### Custom Pricing
- ✅ Dùng cho: Truyện đặc biệt, khuyến mãi theo truyện
- ⚠️ Price > 0
- ⚠️ Test trên staging trước

### Free Chapter Limit
- ✅ Dùng cho: Truyện dài tăng doanh thu, truyện ngắn free marketing
- ⚠️ Giới hạn hợp lý (20-200)
- ⚠️ Cân nhắc UX user

---

## 🎉 Benefits

| Feature | Benefit |
|---------|---------|
| Custom Pricing | Linh hoạt giá theo từng truyện |
| Free Chapter Limit | Tối ưu conversion rate |
| Manual Unlock | CS tốt hơn, bồi thường nhanh |
| Permanent/Temporary | Linh hoạt thời gian truy cập |

---

**Version:** 1.0.0  
**Date:** 2026-05-28  
**Status:** ✅ Ready to test
