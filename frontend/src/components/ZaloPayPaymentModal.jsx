import { useState } from 'react';
import { useTheme } from '../context/ThemeContext';
import { purchasesAPI } from '../services/api';
import { showToast } from './Toast';
import { FiX, FiCheck } from 'react-icons/fi';

export default function ZaloPayPaymentModal({ story, amount, onClose, onSuccess }) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const modalBg = isDark ? 'bg-[#1a1d29]' : 'bg-white';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';
  
  const [loading, setLoading] = useState(false);
  const [paymentData, setPaymentData] = useState(null);

  const handleCreatePayment = async () => {
    setLoading(true);
    try {
      const res = await purchasesAPI.createZaloPayPayment({
        storyId: story._id,
        amount,
      });
      
      setPaymentData(res.data.data);
      showToast('Đã tạo thanh toán ZaloPay', 'success');
      
      // Auto redirect to ZaloPay
      if (res.data.data.orderUrl) {
        setTimeout(() => {
          window.location.href = res.data.data.orderUrl;
        }, 1500);
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Không thể tạo thanh toán', 'error');
    } finally {
      setLoading(false);
    }
  };

  const formatVND = (amt) => new Intl.NumberFormat('vi-VN').format(amt) + 'đ';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div className={`w-full max-w-md rounded-2xl shadow-2xl ${modalBg}`} onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-400 to-cyan-400 p-4 flex items-center justify-between rounded-t-2xl">
          <div className="flex items-center gap-3">
            <span className="text-2xl">💙</span>
            <h2 className="text-lg font-bold text-white">Thanh toán ZaloPay</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-full bg-white/20 hover:bg-white/30 text-white">
            <FiX size={18} />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Story info */}
          <div className={`flex items-center gap-3 p-3 ${isDark ? 'bg-white/5' : 'bg-blue-50'} rounded-xl border ${isDark ? 'border-white/10' : 'border-blue-100'}`}>
            {story.coverImage && (
              <img src={story.coverImage} alt={story.title} className="w-12 h-16 object-cover rounded-lg" />
            )}
            <div className="flex-1 min-w-0">
              <p className={`font-semibold truncate ${textMain}`}>{story.title}</p>
              <p className={`text-sm ${textMuted}`}>{story.chapterCount} chương</p>
            </div>
            <div className="text-right">
              <p className="font-bold text-blue-500">{formatVND(amount)}</p>
            </div>
          </div>

          {/* Payment methods */}
          <div>
            <p className={`text-sm font-medium ${textMain} mb-2`}>Phương thức thanh toán:</p>
            <div className="space-y-2">
              <div className={`flex items-center gap-3 p-3 rounded-xl border-2 border-blue-400 ${isDark ? 'bg-blue-500/10' : 'bg-blue-50'}`}>
                <span className="text-2xl">💙</span>
                <div className="flex-1">
                  <p className={`font-medium ${textMain}`}>Ví ZaloPay</p>
                  <p className={`text-xs ${textMuted}`}>Thanh toán nhanh qua app ZaloPay</p>
                </div>
                <FiCheck className="text-blue-500" size={20} />
              </div>
            </div>
          </div>

          {/* Benefits */}
          <div className="space-y-2">
            {[
              'Thanh toán an toàn qua ZaloPay',
              'Xác nhận tự động trong 1-2 phút',
              'Đọc truyện ngay sau khi thanh toán',
              'Liên kết với Zalo tiện lợi',
            ].map((text, i) => (
              <div key={i} className={`flex items-start gap-2 text-sm ${textMuted}`}>
                <FiCheck className="text-blue-500 shrink-0 mt-0.5" size={14} />
                <span>{text}</span>
              </div>
            ))}
          </div>

          {/* Action buttons */}
          {!paymentData ? (
            <button
              onClick={handleCreatePayment}
              disabled={loading}
              className="w-full py-3.5 rounded-xl font-bold text-lg bg-gradient-to-r from-blue-400 to-cyan-400 text-white hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              {loading ? '⏳ Đang tạo thanh toán...' : '💙 Thanh toán ngay'}
            </button>
          ) : (
            <div className="space-y-3">
              <div className={`p-4 rounded-xl ${isDark ? 'bg-blue-500/10 border-blue-500/30' : 'bg-blue-50 border-blue-200'} border text-center`}>
                <p className={`font-semibold mb-2 ${textMain}`}>✅ Đã tạo thanh toán!</p>
                <p className={`text-sm ${textMuted}`}>Đang chuyển hướng đến ZaloPay...</p>
              </div>
              
              {paymentData.deeplink && (
                <a
                  href={paymentData.deeplink}
                  className="block w-full py-3 text-center rounded-xl bg-blue-500 text-white font-semibold hover:bg-blue-600"
                >
                  📱 Mở app ZaloPay
                </a>
              )}
              
              <a
                href={paymentData.orderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="block w-full py-3 text-center rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700"
              >
                🔗 Mở link thanh toán
              </a>
              
              <button
                onClick={onClose}
                className={`w-full py-3 rounded-xl border font-medium ${isDark ? 'border-gray-600 text-gray-300 hover:bg-white/5' : 'border-gray-300 text-gray-700 hover:bg-gray-50'}`}
              >
                Đóng
              </button>
            </div>
          )}

          {/* Test mode notice */}
          <div className={`p-3 rounded-lg ${isDark ? 'bg-yellow-500/10 border-yellow-500/30' : 'bg-yellow-50 border-yellow-200'} border`}>
            <p className={`text-xs ${isDark ? 'text-yellow-300' : 'text-yellow-700'}`}>
              ⚠️ Đang ở chế độ test (sandbox). Sử dụng app ZaloPay Test.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
