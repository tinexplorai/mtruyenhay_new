import { useState, useEffect } from 'react';
import { useTheme } from '../context/ThemeContext';
import { purchasesAPI } from '../services/api';
import { showToast } from './Toast';
import { FiSave, FiSmartphone, FiSettings, FiCheck } from 'react-icons/fi';

export default function MoMoSettingsTab() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const cardBg = isDark ? 'bg-[#2a2d3a]' : 'bg-white shadow';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';
  const inputBg = isDark ? 'bg-[#1e2130] border-gray-600 text-white' : 'bg-white border-gray-300 text-gray-900';

  const [config, setConfig] = useState({
    partnerCode: '',
    accessKey: '',
    secretKey: '',
    environment: 'sandbox',
    redirectUrl: '',
    ipnUrl: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadConfig();
  }, []);

  const loadConfig = async () => {
    try {
      const res = await purchasesAPI.getMoMoConfig();
      if (res.data.data.enabled) {
        // Load full config from backend (admin only)
        setConfig(prev => ({
          ...prev,
          environment: res.data.data.environment,
        }));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!config.partnerCode || !config.accessKey || !config.secretKey) {
      showToast('Vui lòng điền đầy đủ Partner Code, Access Key và Secret Key', 'error');
      return;
    }

    setSaving(true);
    try {
      await purchasesAPI.adminUpdateMoMoSettings(config);
      showToast('Đã lưu cấu hình MoMo!');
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
        <h2 className={`text-xl font-bold ${textMain}`}>💜 Cấu hình MoMo Gateway</h2>
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-purple-500 to-pink-500 text-white font-semibold hover:opacity-90 disabled:opacity-50"
        >
          <FiSave size={16} /> {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
        </button>
      </div>

      {/* Environment */}
      <div className={`${cardBg} rounded-lg p-5 border ${isDark ? 'border-gray-700' : 'border-gray-200'}`}>
        <h3 className={`font-semibold ${textMain} mb-3 flex items-center gap-2`}>
          <FiSettings size={18} /> Môi trường
        </h3>
        <div className="flex gap-4">
          <label className={`flex items-center gap-2 cursor-pointer`}>
            <input
              type="radio"
              name="environment"
              checked={config.environment === 'sandbox'}
              onChange={() => setConfig({ ...config, environment: 'sandbox' })}
              className="w-4 h-4 text-purple-500"
            />
            <span className={`text-sm ${textMain}`}>🧪 Sandbox (Test)</span>
          </label>
          <label className={`flex items-center gap-2 cursor-pointer`}>
            <input
              type="radio"
              name="environment"
              checked={config.environment === 'production'}
              onChange={() => setConfig({ ...config, environment: 'production' })}
              className="w-4 h-4 text-purple-500"
            />
            <span className={`text-sm ${textMain}`}>🚀 Production (Thật)</span>
          </label>
        </div>
        <p className={`text-xs ${textMuted} mt-2`}>
          ⚠️ Dùng Sandbox để test trước khi chuyển sang Production
        </p>
      </div>

      {/* Credentials */}
      <div className={`${cardBg} rounded-lg p-5 border ${isDark ? 'border-gray-700' : 'border-gray-200'}`}>
        <h3 className={`font-semibold ${textMain} mb-3 flex items-center gap-2`}>
          <FiSmartphone size={18} /> Thông tin Merchant
        </h3>
        <div className="space-y-4">
          <div>
            <label className={`block text-sm font-medium ${textMuted} mb-1`}>Partner Code</label>
            <input
              type="text"
              value={config.partnerCode}
              onChange={e => setConfig({ ...config, partnerCode: e.target.value })}
              placeholder="MOMO_PARTNER_CODE"
              className={`w-full px-3 py-2 rounded-lg border ${inputBg} font-mono`}
            />
            <p className={`text-xs ${textMuted} mt-1`}>Lấy từ MoMo Developer Portal</p>
          </div>

          <div>
            <label className={`block text-sm font-medium ${textMuted} mb-1`}>Access Key</label>
            <input
              type="text"
              value={config.accessKey}
              onChange={e => setConfig({ ...config, accessKey: e.target.value })}
              placeholder="MOMO_ACCESS_KEY"
              className={`w-full px-3 py-2 rounded-lg border ${inputBg} font-mono`}
            />
          </div>

          <div>
            <label className={`block text-sm font-medium ${textMuted} mb-1`}>Secret Key</label>
            <input
              type="password"
              value={config.secretKey}
              onChange={e => setConfig({ ...config, secretKey: e.target.value })}
              placeholder="MOMO_SECRET_KEY"
              className={`w-full px-3 py-2 rounded-lg border ${inputBg} font-mono`}
            />
            <p className={`text-xs ${textMuted} mt-1`}>⚠️ Không chia sẻ Secret Key!</p>
          </div>
        </div>
      </div>

      {/* URLs */}
      <div className={`${cardBg} rounded-lg p-5 border ${isDark ? 'border-gray-700' : 'border-gray-200'}`}>
        <h3 className={`font-semibold ${textMain} mb-3`}>🔗 URLs</h3>
        <div className="space-y-4">
          <div>
            <label className={`block text-sm font-medium ${textMuted} mb-1`}>Redirect URL</label>
            <input
              type="url"
              value={config.redirectUrl}
              onChange={e => setConfig({ ...config, redirectUrl: e.target.value })}
              placeholder="https://your-domain.com/payment/callback"
              className={`w-full px-3 py-2 rounded-lg border ${inputBg} font-mono text-sm`}
            />
            <p className={`text-xs ${textMuted} mt-1`}>User được redirect đến đây sau khi thanh toán</p>
          </div>

          <div>
            <label className={`block text-sm font-medium ${textMuted} mb-1`}>IPN URL</label>
            <input
              type="url"
              value={config.ipnUrl}
              onChange={e => setConfig({ ...config, ipnUrl: e.target.value })}
              placeholder="https://your-domain.com/api/purchases/momo/ipn"
              className={`w-full px-3 py-2 rounded-lg border ${inputBg} font-mono text-sm`}
            />
            <p className={`text-xs ${textMuted} mt-1`}>MoMo gọi webhook đến đây để thông báo kết quả</p>
          </div>
        </div>
      </div>

      {/* Test Instructions */}
      <div className={`${cardBg} rounded-lg p-5 border ${isDark ? 'border-purple-500/30 bg-purple-500/10' : 'border-purple-200 bg-purple-50'}`}>
        <h3 className={`font-semibold ${textMain} mb-2`}>🧪 Hướng dẫn test</h3>
        <ol className={`list-decimal list-inside space-y-1 text-sm ${textMuted}`}>
          <li>Tải app <strong>MoMo Test</strong> từ MoMo Developer Portal</li>
          <li>Đăng ký ví test với số điện thoại bất kỳ (10 số)</li>
          <li>Mật khẩu: <code className="bg-white/20 px-1 rounded">000000</code></li>
          <li>OTP: <code className="bg-white/20 px-1 rounded">000000</code></li>
          <li>Liên kết thẻ test: <code className="bg-white/20 px-1 rounded">9704 0000 0000 0018</code></li>
          <li>Test thanh toán với truyện bất kỳ</li>
        </ol>
        <a
          href="https://developers.momo.vn/v3/vi/docs/payment/onboarding/test-instructions"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block mt-3 text-xs text-purple-400 hover:text-purple-300 underline"
        >
          📖 Xem hướng dẫn chi tiết
        </a>
      </div>
    </div>
  );
}
