import { useState, useEffect } from 'react';
import { useTheme } from '../context/ThemeContext';
import { siteSettingsAPI } from '../services/api';
import { showToast } from '../components/Toast';
import { LoadingSpinner } from '../components/Loading';
import { FiSave, FiCreditCard, FiSmartphone, FiDollarSign, FiCheck, FiLink, FiShield } from 'react-icons/fi';

const PAYMENT_METHODS = [
  { key: 'bank_transfer', label: '🏦 Chuyển khoản ngân hàng', desc: 'Hiển thị thông tin STK cho user chuyển khoản' },
  { key: 'qr_code', label: '📱 Quét mã QR', desc: 'Tạo mã QR VietQR tự động với số tiền + nội dung' },
  { key: 'momo', label: '💜 MoMo Gateway', desc: 'Tích hợp cổng thanh toán MoMo (tự động)' },
  { key: 'vnpay', label: '🏦 VNPay Gateway', desc: 'Tích hợp cổng thanh toán VNPay (tự động)' },
  { key: 'zalopay', label: '💙 ZaloPay Gateway', desc: 'Tích hợp cổng thanh toán ZaloPay (tự động)' },
];

export default function PaymentSettingsTab() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const cardBg = isDark ? 'bg-[#2a2d3a]' : 'bg-white shadow';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';
  const border = isDark ? 'border-gray-700' : 'border-gray-200';
  const inputBg = isDark ? 'bg-[#1e2130] border-gray-600 text-white' : 'bg-white border-gray-300 text-gray-900';

  const [config, setConfig] = useState({
    bankName: 'Vietcombank',
    bankBin: '970436',
    accountNumber: '',
    accountName: '',
    methods: ['bank_transfer', 'qr_code'],
    momoPhone: '',
    momoName: '',
    zaloPayPhone: '',
    zaloPayName: '',
    sepayApiKey: '',
    sepayConfigured: false,
    sepayWebhookUrl: '',
  });
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => { loadConfig(); }, []);

  const loadConfig = async () => {
    try {
      const res = await siteSettingsAPI.getPaymentAdmin();
      setConfig(res.data.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const toggleMethod = (key) => {
    setConfig(prev => {
      const methods = prev.methods.includes(key)
        ? prev.methods.filter(m => m !== key)
        : [...prev.methods, key];
      return { ...prev, methods };
    });
  };

  const handleSave = async () => {
    if (config.methods.length === 0) {
      showToast('Phải chọn ít nhất 1 phương thức thanh toán', 'error');
      return;
    }
    setSaving(true);
    try {
      await siteSettingsAPI.updatePayment(config);
      if (config.sepayApiKey) {
        setConfig(prev => ({ ...prev, sepayApiKey: '', sepayConfigured: true }));
      }
      showToast('Đã lưu cấu hình thanh toán!');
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
        <h2 className={`text-xl font-bold ${textMain}`}>💳 Cấu hình thanh toán</h2>
        <button onClick={handleSave} disabled={saving}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-cyan-500 to-emerald-400 text-gray-900 font-semibold hover:opacity-90 transition-opacity disabled:opacity-50">
          <FiSave size={16} /> {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
        </button>
      </div>

      {/* Payment methods selection */}
      <div className={`${cardBg} rounded-lg p-5 border ${border}`}>
        <h3 className={`font-semibold ${textMain} mb-3`}>Phương thức thanh toán</h3>
        <p className={`text-sm ${textMuted} mb-4`}>Chọn các phương thức thanh toán hiển thị cho user khi mua truyện.</p>
        <div className="space-y-2">
          {PAYMENT_METHODS.map(method => (
            <button
              key={method.key}
              onClick={() => toggleMethod(method.key)}
              className={`w-full flex items-center gap-3 p-3 rounded-lg border transition-all text-left ${
                config.methods.includes(method.key)
                  ? 'border-cyan-400 bg-cyan-400/10'
                  : `${border} ${isDark ? 'bg-[#1e2130] hover:bg-[#252840]' : 'bg-gray-50 hover:bg-gray-100'}`
              }`}
            >
              <div className={`w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 ${
                config.methods.includes(method.key) ? 'border-cyan-400 bg-cyan-400' : 'border-gray-600'
              }`}>
                {config.methods.includes(method.key) && <FiCheck className="text-gray-900" size={12} />}
              </div>
              <div className="flex-1">
                <p className={`font-medium ${textMain}`}>{method.label}</p>
                <p className={`text-xs ${textMuted}`}>{method.desc}</p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Bank account info */}
      {(config.methods.includes('bank_transfer') || config.methods.includes('qr_code')) && (
        <div className={`${cardBg} rounded-lg p-5 border ${border}`}>
          <h3 className={`font-semibold ${textMain} mb-3`}>🏦 Thông tin tài khoản ngân hàng</h3>
          <p className={`text-sm ${textMuted} mb-4`}>Hiển thị cho user khi chọn chuyển khoản hoặc quét QR.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className={`block text-sm font-medium ${textMuted} mb-1`}>Ngân hàng</label>
              <input
                type="text"
                value={config.bankName}
                onChange={e => setConfig(prev => ({ ...prev, bankName: e.target.value }))}
                placeholder="VD: Vietcombank"
                className={`w-full px-3 py-2 rounded-lg border ${inputBg} focus:ring-2 focus:ring-primary-500 focus:border-primary-500`}
              />
            </div>
            <div>
              <label className={`block text-sm font-medium ${textMuted} mb-1`}>BIN ngân hàng</label>
              <input
                type="text"
                value={config.bankBin}
                onChange={e => setConfig(prev => ({ ...prev, bankBin: e.target.value.replace(/\D/g, '') }))}
                placeholder="VD: 970436"
                className={`w-full px-3 py-2 rounded-lg border ${inputBg} focus:ring-2 focus:ring-primary-500 focus:border-primary-500 font-mono`}
              />
              <p className={`text-xs ${textMuted} mt-1`}>Mã BIN/NAPAS dùng để tạo VietQR</p>
            </div>
            <div>
              <label className={`block text-sm font-medium ${textMuted} mb-1`}>Số tài khoản</label>
              <input
                type="text"
                value={config.accountNumber}
                onChange={e => setConfig(prev => ({ ...prev, accountNumber: e.target.value }))}
                placeholder="VD: 0711001708239"
                className={`w-full px-3 py-2 rounded-lg border ${inputBg} focus:ring-2 focus:ring-primary-500 focus:border-primary-500 font-mono`}
              />
            </div>
            <div>
              <label className={`block text-sm font-medium ${textMuted} mb-1`}>Tên chủ tài khoản</label>
              <input
                type="text"
                value={config.accountName}
                onChange={e => setConfig(prev => ({ ...prev, accountName: e.target.value }))}
                placeholder="VD: NGUYEN VAN A"
                className={`w-full px-3 py-2 rounded-lg border ${inputBg} focus:ring-2 focus:ring-primary-500 focus:border-primary-500`}
              />
            </div>
          </div>
        </div>
      )}

      {/* MoMo info */}
      {config.methods.includes('momo') && (
        <div className={`${cardBg} rounded-lg p-5 border ${border}`}>
          <h3 className={`font-semibold ${textMain} mb-3`}>💜 Thông tin MoMo</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={`block text-sm font-medium ${textMuted} mb-1`}>Số điện thoại MoMo</label>
              <input
                type="text"
                value={config.momoPhone}
                onChange={e => setConfig(prev => ({ ...prev, momoPhone: e.target.value }))}
                placeholder="VD: 0901234567"
                className={`w-full px-3 py-2 rounded-lg border ${inputBg} focus:ring-2 focus:ring-primary-500 focus:border-primary-500 font-mono`}
              />
            </div>
            <div>
              <label className={`block text-sm font-medium ${textMuted} mb-1`}>Tên người nhận MoMo</label>
              <input
                type="text"
                value={config.momoName}
                onChange={e => setConfig(prev => ({ ...prev, momoName: e.target.value }))}
                placeholder="VD: NGUYEN VAN A"
                className={`w-full px-3 py-2 rounded-lg border ${inputBg} focus:ring-2 focus:ring-primary-500 focus:border-primary-500`}
              />
            </div>
          </div>
        </div>
      )}

      {/* ZaloPay info */}
      {config.methods.includes('zalopay') && (
        <div className={`${cardBg} rounded-lg p-5 border ${border}`}>
          <h3 className={`font-semibold ${textMain} mb-3`}>💙 Thông tin ZaloPay</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={`block text-sm font-medium ${textMuted} mb-1`}>Số điện thoại ZaloPay</label>
              <input
                type="text"
                value={config.zaloPayPhone}
                onChange={e => setConfig(prev => ({ ...prev, zaloPayPhone: e.target.value }))}
                placeholder="VD: 0901234567"
                className={`w-full px-3 py-2 rounded-lg border ${inputBg} focus:ring-2 focus:ring-primary-500 focus:border-primary-500 font-mono`}
              />
            </div>
            <div>
              <label className={`block text-sm font-medium ${textMuted} mb-1`}>Tên người nhận ZaloPay</label>
              <input
                type="text"
                value={config.zaloPayName}
                onChange={e => setConfig(prev => ({ ...prev, zaloPayName: e.target.value }))}
                placeholder="VD: NGUYEN VAN A"
                className={`w-full px-3 py-2 rounded-lg border ${inputBg} focus:ring-2 focus:ring-primary-500 focus:border-primary-500`}
              />
            </div>
          </div>
        </div>
      )}

      {/* SePay Integration */}
      {(config.methods.includes('bank_transfer') || config.methods.includes('qr_code')) && (
        <div className={`${cardBg} rounded-lg p-5 border ${border}`}>
          <div className="flex items-center gap-2 mb-3">
            <FiLink className="text-emerald-400" size={20} />
            <h3 className={`font-semibold ${textMain}`}>🔗 Tích hợp SePay (Tự động xác nhận)</h3>
          </div>
          <p className={`text-sm ${textMuted} mb-4`}>
            SePay tự động phát hiện chuyển khoản vào tài khoản ngân hàng & xác nhận đơn hàng ngay lập tức — user không cần đợi admin duyệt.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
            <div>
              <label className={`block text-sm font-medium ${textMuted} mb-1`}>
                <span className="flex items-center gap-1"><FiShield size={14} /> SePay API Key</span>
              </label>
              <input
                type="password"
                value={config.sepayApiKey}
                onChange={e => setConfig(prev => ({ ...prev, sepayApiKey: e.target.value }))}
                placeholder={config.sepayConfigured ? 'Đã cấu hình - nhập để thay đổi' : 'API key từ my.sepay.vn'}
                className={`w-full px-3 py-2 rounded-lg border ${inputBg} focus:ring-2 focus:ring-primary-500 focus:border-primary-500 font-mono`}
              />
              <p className={`text-xs ${config.sepayConfigured ? 'text-emerald-500' : textMuted} mt-1`}>
                {config.sepayConfigured ? 'API Key đã được lưu. Hệ thống không hiển thị lại khóa.' : 'Lấy tại my.sepay.vn → Cài đặt → API Webhook'}
              </p>
            </div>
            <div>
              <label className={`block text-sm font-medium ${textMuted} mb-1`}>Webhook URL</label>
              <input
                type="text"
                value={config.sepayWebhookUrl || `${window.location.origin}/api/purchases/webhook/sepay`}
                onChange={e => setConfig(prev => ({ ...prev, sepayWebhookUrl: e.target.value }))}
                onFocus={e => e.target.select()}
                className={`w-full px-3 py-2 rounded-lg border ${inputBg} font-mono text-sm`}
              />
              <p className={`text-xs ${textMuted} mt-1`}>Localhost cần thay bằng URL HTTPS của ngrok</p>
            </div>
          </div>
          <div className={`p-3 rounded-lg border ${isDark ? 'bg-emerald-900/20 border-emerald-800/50' : 'bg-emerald-50 border-emerald-200'}`}>
            <p className={`text-sm ${isDark ? 'text-emerald-300' : 'text-emerald-700'} font-medium mb-1`}>📌 Hướng dẫn cấu hình SePay:</p>
            <ol className={`text-xs ${isDark ? 'text-emerald-400' : 'text-emerald-600'} list-decimal list-inside space-y-1`}>
              <li>Đăng ký tài khoản tại <a href="https://my.sepay.vn/register" target="_blank" rel="noopener" className="underline">my.sepay.vn</a></li>
              <li>Liên kết tài khoản ngân hàng (Vietcombank, BIDV, Techcombank...)</li>
              <li>Vào Cài đặt → Webhook → Thêm webhook mới</li>
              <li>Dán Webhook URL ở trên vào ô URL, chọn "Khi nhận tiền"</li>
              <li>Copy API Key và dán vào ô SePay API Key bên trên</li>
              <li>Lưu — xong! Chuyển khoản test sẽ tự động xác nhận đơn hàng</li>
            </ol>
          </div>
        </div>
      )}

      {/* Preview */}
      <div className={`${cardBg} rounded-lg p-5 border ${border}`}>
        <h3 className={`font-semibold ${textMain} mb-3`}>👁️ Xem trước thanh toán</h3>
        <p className={`text-sm ${textMuted} mb-3`}>Cách user sẽ thấy thông tin thanh toán:</p>
        <div className="space-y-2 text-sm">
          {config.methods.includes('bank_transfer') && (
            <div className="p-3 bg-white/5 rounded-lg">
              <p className="text-cyan-400 font-medium">🏦 Chuyển khoản ngân hàng</p>
              <p className={textMuted}>Ngân hàng: <span className={textMain}>{config.bankName || '—'}</span></p>
              <p className={textMuted}>STK: <span className={`font-mono ${textMain}`}>{config.accountNumber || '—'}</span></p>
              <p className={textMuted}>Chủ TK: <span className={textMain}>{config.accountName || '—'}</span></p>
            </div>
          )}
          {config.methods.includes('qr_code') && (
            <div className="p-3 bg-white/5 rounded-lg">
              <p className="text-cyan-400 font-medium">📱 Quét mã QR</p>
              <p className={textMuted}>Mã QR VietQR tự động sinh với số tiền + nội dung CK</p>
            </div>
          )}
          {config.methods.includes('momo') && (
            <div className="p-3 bg-white/5 rounded-lg">
              <p className="text-purple-400 font-medium">💜 MoMo</p>
              <p className={textMuted}>SĐT: <span className={`font-mono ${textMain}`}>{config.momoPhone || '—'}</span> — {config.momoName || '—'}</p>
            </div>
          )}
          {config.methods.includes('zalopay') && (
            <div className="p-3 bg-white/5 rounded-lg">
              <p className="text-blue-400 font-medium">💙 ZaloPay</p>
              <p className={textMuted}>SĐT: <span className={`font-mono ${textMain}`}>{config.zaloPayPhone || '—'}</span> — {config.zaloPayName || '—'}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
