import { useState, useEffect } from 'react';
import { useTheme } from '../context/ThemeContext';
import { siteSettingsAPI, purchasesAPI } from '../services/api';
import { showToast } from '../components/Toast';
import { LoadingSpinner } from '../components/Loading';
import { FiSave, FiPlus, FiTrash2, FiInfo } from 'react-icons/fi';

const DEFAULT_TIERS = [
  { tier: 'short', maxChapters: 499, price: 100000, label: '≤ 499 chương' },
  { tier: 'medium', maxChapters: 1500, price: 200000, label: '500 – 1500 chương' },
  { tier: 'long', maxChapters: 999999, price: 300000, label: '> 1500 chương' },
];

const TIER_NAMES = {
  short: 'Ngắn',
  medium: 'Trung bình',
  long: 'Dài',
};

// Toggle switch component
function Toggle({ checked, onChange, label, description, isDark }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex-1">
        <p className={`font-medium ${isDark ? 'text-white' : 'text-gray-900'}`}>{label}</p>
        {description && <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>{description}</p>}
      </div>
      <button
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 ${checked ? 'bg-primary-500' : isDark ? 'bg-gray-600' : 'bg-gray-300'}`}
      >
        <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-6' : 'translate-x-1'}`} />
      </button>
    </div>
  );
}

export default function PurchaseConfigTab() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const cardBg = isDark ? 'bg-[#2a2d3a]' : 'bg-white shadow';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';
  const textSub = isDark ? 'text-gray-200' : 'text-gray-700';
  const border = isDark ? 'border-gray-700' : 'border-gray-200';
  const inputBg = isDark ? 'bg-[#1e2130] border-gray-600 text-white' : 'bg-white border-gray-300 text-gray-900';

  const [tiers, setTiers] = useState([]);
  const [freeChapterLimit, setFreeChapterLimit] = useState(100);
  const [durationDays, setDurationDays] = useState(365);
  const [enablePurchases, setEnablePurchases] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => { loadConfig(); }, []);

  const loadConfig = async () => {
    try {
      const configRes = await siteSettingsAPI.getPurchaseConfig();
      const data = configRes.data.data;
      setTiers(data.tiers || DEFAULT_TIERS);
      setFreeChapterLimit(data.freeChapterLimit ?? 100);
      setDurationDays(data.durationDays ?? 365);
    } catch (err) {
      console.error('Failed to load purchase config:', err);
      setTiers(DEFAULT_TIERS);
    }
    try {
      const settingsRes = await purchasesAPI.adminGetSettings();
      setEnablePurchases(settingsRes.data.data.enablePurchases !== false);
    } catch (err) {
      console.error('Failed to load purchase settings:', err);
      // Default to true if settings can't be loaded
    }
    setLoading(false);
  };

  const formatVND = (amount) => new Intl.NumberFormat('vi-VN').format(amount) + 'đ';

  const updateTier = (index, field, value) => {
    setTiers(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: (field === 'tier' || field === 'label') ? value : Number(value) };
      // Auto-generate label
      if (field === 'maxChapters' || field === 'price') {
        const t = updated[index];
        if (index === 0) {
          t.label = `≤ ${t.maxChapters} chương`;
        } else if (index === updated.length - 1 && t.maxChapters >= 999999) {
          t.label = `> ${updated[index - 1].maxChapters} chương`;
        } else {
          t.label = `${updated[index - 1]?.maxChapters + 1 ?? 0} – ${t.maxChapters} chương`;
        }
      }
      return updated;
    });
  };

  const addTier = () => {
    const lastTier = tiers[tiers.length - 1];
    const newMax = lastTier ? lastTier.maxChapters + 500 : 499;
    setTiers(prev => [...prev, {
      tier: `custom_${Date.now()}`,
      maxChapters: newMax,
      price: lastTier ? lastTier.price + 100000 : 100000,
      label: `${(lastTier?.maxChapters ?? 0) + 1} – ${newMax} chương`,
    }]);
  };

  const removeTier = (index) => {
    if (tiers.length <= 1) {
      showToast('Phải có ít nhất 1 bậc giá', 'error');
      return;
    }
    setTiers(prev => prev.filter((_, i) => i !== index));
  };

  // Toggle enablePurchases — save immediately to DB
  const handleToggleEnablePurchases = async (value) => {
    setEnablePurchases(value);
    try {
      await purchasesAPI.adminUpdateSettings({ enablePurchases: value });
      showToast(value ? '✅ Đã bật tính năng mua truyện' : '⛔ Đã tắt tính năng mua truyện');
    } catch (err) {
      // Revert on error
      setEnablePurchases(!value);
      showToast(err.response?.data?.message || 'Lỗi lưu thay đổi', 'error');
    }
  };

  const handleSave = async () => {
    // Validate
    for (let i = 0; i < tiers.length; i++) {
      if (!tiers[i].tier || tiers[i].maxChapters < 0 || tiers[i].price < 0) {
        showToast(`Bậc giá ${i + 1} không hợp lệ`, 'error');
        return;
      }
    }
    if (freeChapterLimit < 0) {
      showToast('Số chương miễn phí phải ≥ 0', 'error');
      return;
    }
    if (durationDays < 1) {
      showToast('Thời hạn phải ≥ 1 ngày', 'error');
      return;
    }

    setSaving(true);
    try {
      await siteSettingsAPI.updatePurchaseConfig({
        tiers,
        freeChapterLimit,
        durationDays,
      });
      showToast('Đã lưu cấu hình mua truyện!');
    } catch (err) {
      showToast(err.response?.data?.message || 'Lỗi lưu cấu hình', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="text-center py-8"><LoadingSpinner /></div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className={`text-xl font-bold ${textMain}`}>💰 Cấu hình mua truyện</h2>
        <button onClick={handleSave} disabled={saving}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-cyan-500 to-emerald-400 text-gray-900 font-semibold hover:opacity-90 transition-opacity disabled:opacity-50">
          <FiSave size={16} /> {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
        </button>
      </div>

      {/* Enable/Disable Purchases */}
      <div className={`${cardBg} rounded-lg p-5 border ${border}`}>
        <Toggle
          checked={enablePurchases}
          onChange={handleToggleEnablePurchases}
          label="Bật tính năng mua truyện"
          description={enablePurchases ? 'Người dùng có thể mua truyện VIP để đọc toàn bộ chương.' : 'Tính năng mua truyện đang tắt — người dùng sẽ thấy thông báo tạm ngưng.'}
          isDark={isDark}
        />
        {!enablePurchases && (
          <div className={`mt-3 p-3 rounded-lg ${isDark ? 'bg-red-500/10 border border-red-500/30' : 'bg-red-50 border border-red-200'}`}>
            <p className={`text-sm font-medium ${isDark ? 'text-red-400' : 'text-red-600'}`}>⚠️ Tính năng mua truyện đang TẮT</p>
            <p className={`text-xs mt-1 ${isDark ? 'text-red-300' : 'text-red-500'}`}>Nút mua truyện sẽ bị ẩn và không thể tạo đơn hàng mới cho đến khi bật lại.</p>
          </div>
        )}
      </div>

      {/* Free chapter limit */}
      <div className={`${cardBg} rounded-lg p-5 border ${border}`}>
        <h3 className={`font-semibold ${textMain} mb-2`}>📖 Số chương miễn phí</h3>
        <p className={`text-sm ${textMuted} mb-4`}>
          Truyện có ≤ số chương này sẽ miễn phí hoàn toàn. Truyện dài hơn sẽ cho đọc miễn phí số chương này, phần còn lại cần mua.
        </p>
        <div className="flex items-center gap-4">
          <div className="w-40">
            <label className={`block text-sm font-medium ${textMuted} mb-1`}>Số chương miễn phí</label>
            <input
              type="number"
              min="0"
              value={freeChapterLimit}
              onChange={e => setFreeChapterLimit(Number(e.target.value))}
              className={`w-full px-3 py-2 rounded-lg border ${inputBg} focus:ring-2 focus:ring-primary-500 focus:border-primary-500`}
            />
          </div>
          <div className={`mt-5 text-sm ${textSub}`}>
            <span className="text-emerald-400 font-medium">{freeChapterLimit} chương đầu</span> miễn phí
          </div>
        </div>
      </div>

      {/* Purchase duration */}
      <div className={`${cardBg} rounded-lg p-5 border ${border}`}>
        <h3 className={`font-semibold ${textMain} mb-2`}>⏱️ Thời hạn mua</h3>
        <p className={`text-sm ${textMuted} mb-4`}>
          Sau khi mua, user được đọc truyện trong bao nhiêu ngày.
        </p>
        <div className="flex items-center gap-4">
          <div className="w-40">
            <label className={`block text-sm font-medium ${textMuted} mb-1`}>Số ngày</label>
            <input
              type="number"
              min="1"
              value={durationDays}
              onChange={e => setDurationDays(Number(e.target.value))}
              className={`w-full px-3 py-2 rounded-lg border ${inputBg} focus:ring-2 focus:ring-primary-500 focus:border-primary-500`}
            />
          </div>
          <div className={`mt-5 text-sm ${textSub}`}>
            <span className="text-cyan-400 font-medium">{durationDays} ngày</span> truy cập
          </div>
        </div>
      </div>

      {/* Pricing tiers */}
      <div className={`${cardBg} rounded-lg p-5 border ${border}`}>
        <div className="flex items-center justify-between mb-2">
          <h3 className={`font-semibold ${textMain}`}>🏷️ Bậc giá theo độ dài truyện</h3>
          <button onClick={addTier}
            className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium ${isDark ? 'bg-white/10 hover:bg-white/20 text-white' : 'bg-gray-100 hover:bg-gray-200 text-gray-700'} transition-colors`}>
            <FiPlus size={14} /> Thêm bậc
          </button>
        </div>
        <p className={`text-sm ${textMuted} mb-4`}>
          Giá mua truyện được tính theo số chương. Truyện ngắn hơn giá rẻ hơn, truyện dài giá cao hơn.
        </p>

        {/* Tier list */}
        <div className="space-y-3">
          {tiers.map((tier, index) => (
            <div key={index} className={`p-4 rounded-xl border ${isDark ? 'border-white/10 bg-white/5' : 'border-gray-200 bg-gray-50'}`}>
              <div className="flex items-center gap-3 mb-3">
                <span className={`px-2 py-0.5 rounded text-xs font-bold ${isDark ? 'bg-pink-500/20 text-pink-400' : 'bg-pink-100 text-pink-700'}`}>
                  Bậc {index + 1}
                </span>
                <span className={`text-sm ${textMuted}`}>
                  {TIER_NAMES[tier.tier] || tier.tier}
                </span>
                {tiers.length > 1 && (
                  <button onClick={() => removeTier(index)}
                    className="ml-auto p-1 rounded hover:bg-red-500/20 text-red-400 hover:text-red-300 transition-colors">
                    <FiTrash2 size={16} />
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className={`block text-xs font-medium ${textMuted} mb-1`}>Số chương tối đa</label>
                  <input
                    type="number"
                    min="0"
                    value={tier.maxChapters}
                    onChange={e => updateTier(index, 'maxChapters', e.target.value)}
                    className={`w-full px-3 py-2 rounded-lg border ${inputBg} focus:ring-2 focus:ring-primary-500 focus:border-primary-500`}
                  />
                  <p className={`text-xs mt-1 ${textMuted}`}>
                    Truyện ≤ {tier.maxChapters >= 999999 ? '∞' : tier.maxChapters.toLocaleString()} chương
                  </p>
                </div>
                <div>
                  <label className={`block text-xs font-medium ${textMuted} mb-1`}>Giá (VNĐ)</label>
                  <input
                    type="number"
                    min="0"
                    step="10000"
                    value={tier.price}
                    onChange={e => updateTier(index, 'price', e.target.value)}
                    className={`w-full px-3 py-2 rounded-lg border ${inputBg} focus:ring-2 focus:ring-primary-500 focus:border-primary-500`}
                  />
                  <p className={`text-xs mt-1 font-medium ${isDark ? 'text-pink-400' : 'text-pink-600'}`}>
                    = {formatVND(tier.price)}
                  </p>
                </div>
                <div>
                  <label className={`block text-xs font-medium ${textMuted} mb-1`}>Nhãn hiển thị</label>
                  <input
                    type="text"
                    value={tier.label}
                    onChange={e => updateTier(index, 'label', e.target.value)}
                    className={`w-full px-3 py-2 rounded-lg border ${inputBg} focus:ring-2 focus:ring-primary-500 focus:border-primary-500`}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Preview */}
      <div className={`${cardBg} rounded-lg p-5 border ${border}`}>
        <h3 className={`font-semibold ${textMain} mb-3`}>👁️ Xem trước bảng giá</h3>
        <p className={`text-sm ${textMuted} mb-4`}>Cách user sẽ thấy bảng giá khi mua truyện:</p>
        <div className="grid grid-cols-3 gap-3 mb-4">
          {tiers.map((t, i) => (
            <div key={i} className={`p-3 rounded-xl text-center border-2 ${i === 1 ? (isDark ? 'border-pink-400 bg-pink-500/15' : 'border-pink-400 bg-pink-50') : (isDark ? 'border-white/10 bg-white/5 opacity-60' : 'border-gray-200 bg-gray-50 opacity-60')}`}>
              <p className={`text-lg font-bold ${textMain}`}>{formatVND(t.price)}</p>
              <p className={`text-xs mt-0.5 ${textMuted}`}>{t.label}</p>
            </div>
          ))}
        </div>
        <div className={`p-3 rounded-xl ${isDark ? 'bg-emerald-500/10 border border-emerald-500/30' : 'bg-emerald-50 border border-emerald-200'} text-center`}>
          <p className={`font-semibold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
            ✅ {freeChapterLimit} chương đầu miễn phí
          </p>
          <p className={`text-sm ${isDark ? 'text-emerald-300' : 'text-emerald-600'}`}>
            Thời hạn: <strong>{durationDays} ngày</strong> sau khi mua
          </p>
        </div>
      </div>

      {/* Info */}
      <div className={`${cardBg} rounded-lg p-4 border ${isDark ? 'border-blue-500/30 bg-blue-500/5' : 'border-blue-200 bg-blue-50'}`}>
        <div className="flex gap-2">
          <FiInfo className="text-blue-400 shrink-0 mt-0.5" size={16} />
          <div className={`text-sm ${isDark ? 'text-blue-200' : 'text-blue-700'}`}>
            <p className="font-medium mb-1">Lưu ý:</p>
            <ul className="list-disc list-inside space-y-0.5">
              <li>Thay đổi giá chỉ ảnh hưởng đến đơn hàng <strong>mới</strong>, đơn đã tạo vẫn giữ giá cũ</li>
              <li>Truyện ≤ {freeChapterLimit} chương sẽ tự động miễn phí (không cần mua)</li>
              <li>Bậc giá được tính theo số chương: truyện rơi vào bậc đầu tiên mà số chương ≤ maxChapters</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}