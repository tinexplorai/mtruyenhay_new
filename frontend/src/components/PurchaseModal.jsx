import { useState, useEffect, useCallback } from 'react';
import { FiX, FiCheck, FiCreditCard, FiClock, FiBookOpen } from 'react-icons/fi';
import { purchasesAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import MoMoPaymentModal from './MoMoPaymentModal';
import VNPayPaymentModal from './VNPayPaymentModal';
import ZaloPayPaymentModal from './ZaloPayPaymentModal';

const DEFAULT_TIERS = [
  { tier: 'short', maxChapters: 499, price: 100000, label: '≤ 499 chương', display: '100.000đ' },
  { tier: 'medium', maxChapters: 1500, price: 200000, label: '500 – 1500 chương', display: '200.000đ' },
  { tier: 'long', maxChapters: 999999, price: 300000, label: '> 1500 chương', display: '300.000đ' },
];
const DEFAULT_FREE_LIMIT = 100;
const DEFAULT_DURATION = 365;

const METHOD_LABELS = {
  bank_transfer: { icon: '🏦', label: 'Chuyển khoản ngân hàng', desc: 'Chuyển khoản theo thông tin bên dưới' },
  qr_code: { icon: '📱', label: 'Quét mã QR VietQR', desc: 'Quét QR để chuyển khoản nhanh (mọi ngân hàng)' },
  momo: { icon: '💜', label: 'MoMo', desc: 'Thanh toán tự động qua ví MoMo' },
  vnpay: { icon: '🏦', label: 'VNPay', desc: 'Cổng thanh toán 40+ ngân hàng' },
  zalopay: { icon: '💙', label: 'ZaloPay', desc: 'Thanh toán tự động qua ZaloPay' },
};

export default function PurchaseModal({ story, onClose }) {
  const { user } = useAuth();
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [purchase, setPurchase] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [selectedMethod, setSelectedMethod] = useState('bank_transfer');
  const [paymentConfig, setPaymentConfig] = useState(null);

  // Dynamic pricing config from API
  const [tiers, setTiers] = useState(DEFAULT_TIERS);
  const [freeChapterLimit, setFreeChapterLimit] = useState(DEFAULT_FREE_LIMIT);
  const [durationDays, setDurationDays] = useState(DEFAULT_DURATION);
  const [enablePurchases, setEnablePurchases] = useState(true);

  // Check if story is short (≤ freeChapterLimit = free)
  const isShortStory = story.chapterCount <= freeChapterLimit;
  const isPurchasesDisabled = !enablePurchases && !isShortStory;

  // Theme-aware classes
  const modalBg = isDark ? 'bg-[#1a1d29]' : 'bg-white';
  const headerFrom = isDark ? 'from-pink-500' : 'from-pink-500';
  const headerTo = isDark ? 'to-rose-400' : 'to-rose-400';
  const cardBg = isDark ? 'bg-white/5' : 'bg-pink-50';
  const cardBorder = isDark ? 'border-white/10' : 'border-pink-100';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textSub = isDark ? 'text-gray-200' : 'text-gray-700';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';
  const textDim = isDark ? 'text-gray-500' : 'text-gray-400';
  const accent = isDark ? 'text-pink-400' : 'text-pink-600';
  const accentBorder = isDark ? 'border-pink-400' : 'border-pink-300';
  const selectedTierBg = isDark ? 'bg-pink-500/15 border-pink-400' : 'bg-pink-50 border-pink-400';
  const unselectedTierBg = isDark ? 'bg-white/5 border-white/10 opacity-50' : 'bg-gray-50 border-gray-200 opacity-60';
  const btnPrimary = 'bg-gradient-to-r from-pink-500 to-rose-400 text-white hover:opacity-90';
  const inputBg = isDark ? 'bg-[#1a1d29] border-gray-600 text-white' : 'bg-white border-gray-300 text-gray-900';

  // Find tier for current story
  const tier = tiers.find(t => story.chapterCount <= t.maxChapters) || tiers[tiers.length - 1];

  useEffect(() => {
    purchasesAPI.getPricing().then(res => {
      const data = res.data.data;
      setPaymentConfig(data.paymentConfig);
      setEnablePurchases(data.enablePurchases !== false);
      if (data.tiers && data.tiers.length > 0) {
        setTiers(data.tiers.map(t => ({ ...t, display: new Intl.NumberFormat('vi-VN').format(t.price) + 'đ' })));
      }
      if (data.freeChapterLimit != null) setFreeChapterLimit(data.freeChapterLimit);
      if (data.duration != null) setDurationDays(data.duration);
      const methods = data.paymentConfig?.methods || ['bank_transfer'];
      if (!methods.includes(selectedMethod) && methods.length > 0) {
        setSelectedMethod(methods[0]);
      }
    }).catch(() => {});
  }, []);

  const handlePurchase = async () => {
    if (!user) return;

    // Handle gateway payment methods (redirect)
    if (selectedMethod === 'momo') {
      setShowMoMoModal(true);
      setShowConfirm(false);
      return;
    }
    if (selectedMethod === 'vnpay') {
      setShowVNPayModal(true);
      setShowConfirm(false);
      return;
    }
    if (selectedMethod === 'zalopay') {
      setShowZaloPayModal(true);
      setShowConfirm(false);
      return;
    }

    // Handle manual payment methods
    setLoading(true);
    setError(null);
    try {
      const res = await purchasesAPI.create({ storyId: story._id, paymentMethod: selectedMethod });
      setPurchase(res.data.data);
      setShowConfirm(false);

      // Start polling for auto-confirmation if SePay is active
      if (paymentConfig?.sepayEnabled) {
        // Polling handled by useEffect below
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Có lỗi xảy ra';
      if (err.response?.data?.data) {
        setPurchase(err.response.data.data);
        setShowConfirm(false);
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const formatVND = (amount) => new Intl.NumberFormat('vi-VN').format(amount) + 'đ';

  // Poll for purchase status (auto-confirm via SePay)
  useEffect(() => {
    if (!purchase || purchase.paymentStatus === 'confirmed' || !paymentConfig?.sepayEnabled) return;
    let attempts = 0;
    const maxAttempts = 60; // 5 min at 5s interval
    const pollInterval = setInterval(async () => {
      attempts++;
      if (attempts > maxAttempts) {
        clearInterval(pollInterval);
        return;
      }
      try {
        const res = await purchasesAPI.check(story._id);
        if (res.data?.data?.hasAccess) {
          clearInterval(pollInterval);
          setPurchase(prev => ({ ...prev, paymentStatus: 'confirmed' }));
        }
      } catch (err) {
        // Ignore polling errors
      }
    }, 5000);
    return () => clearInterval(pollInterval);
  }, [purchase, paymentConfig?.sepayEnabled, story._id]);

  const availableMethods = paymentConfig?.methods || ['bank_transfer'];

  const [showMoMoModal, setShowMoMoModal] = useState(false);
  const [showVNPayModal, setShowVNPayModal] = useState(false);
  const [showZaloPayModal, setShowZaloPayModal] = useState(false);

  const getVietQRUrl = () => {
    const transferInfo = purchase?.transferInfo;
    const bankId = transferInfo?.bankBin || paymentConfig?.bankBin;
    const accNo = transferInfo?.accountNumber || paymentConfig?.accountNumber;
    if (!bankId) return null;
    if (!accNo) return null;
    const amount = purchase?.price || tier?.price || 100000;
    const content = transferInfo?.transferContent || `MDT${story._id.slice(-10).toUpperCase()}`;
    const accountName = transferInfo?.accountName || paymentConfig?.accountName || '';
    return `https://img.vietqr.io/image/${bankId}-${accNo}-compact2.png?amount=${amount}&addInfo=${encodeURIComponent(content)}&accountName=${encodeURIComponent(accountName)}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div
        className={`w-full max-w-md max-h-[90vh] overflow-y-auto ${modalBg} rounded-2xl shadow-2xl`}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className={`bg-gradient-to-r ${headerFrom} ${headerTo} p-4 flex items-center justify-between`}>
          <div className="flex items-center gap-3">
            <span className="text-2xl">🎉</span>
            <h2 className="text-lg font-bold text-white">Mua riêng truyện</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-full bg-white/20 hover:bg-white/30 text-white transition-colors">
            <FiX size={18} />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Short story notice - free */}
          {isShortStory && (
            <div className={`p-4 rounded-xl border ${isDark ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-emerald-50 border-emerald-200'} text-center`}>
              <p className={`font-semibold mb-1 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>✅ Truyện này miễn phí!</p>
              <p className={`text-sm ${isDark ? 'text-emerald-300' : 'text-emerald-600'}`}>
                Truyện chỉ có <strong>{story.chapterCount} chương</strong> — dưới {freeChapterLimit} chương nên không cần mua.
              </p>
              <p className={`text-xs mt-2 ${textMuted}`}>Chúc bạn đọc truyện vui vẻ! 📖</p>
            </div>
          )}

          {/* Purchases disabled notice */}
          {isPurchasesDisabled && (
            <div className={`p-4 rounded-xl border ${isDark ? 'bg-amber-500/10 border-amber-500/30' : 'bg-amber-50 border-amber-200'} text-center`}>
              <p className={`font-semibold mb-1 ${isDark ? 'text-amber-400' : 'text-amber-700'}`}>⚠️ Tạm ngưng mua truyện</p>
              <p className={`text-sm ${isDark ? 'text-amber-300' : 'text-amber-600'}`}>
                Tính năng mua truyện hiện đang bảo trì. Vui lòng thử lại sau.
              </p>
            </div>
          )}

          {/* Story info - only show for long stories when purchases enabled */}
          {!isShortStory && !isPurchasesDisabled && (
            <>
              <div className={`flex items-center gap-3 p-3 ${cardBg} rounded-xl border ${cardBorder}`}>
                {story.coverImage && (
                  <img src={story.coverImage} alt={story.title} className="w-12 h-16 object-cover rounded-lg shadow" />
                )}
                <div className="flex-1 min-w-0">
                  <p className={`font-semibold truncate ${textMain}`}>{story.title}</p>
                  <p className={`text-sm ${textMuted}`}>{story.chapterCount} chương</p>
                </div>
                <div className="text-right shrink-0">
                  <p className={`font-bold ${accent}`}>{tier?.display}</p>
                  <p className={`text-xs ${textDim}`}>{durationDays} ngày</p>
                </div>
              </div>

              {/* Pricing - chỉ hiện gói giá phù hợp với truyện */}
              <div>
                <p className={`text-xs uppercase font-semibold mb-2 ${accent}`}>GIÁ MUA TRUYỆN</p>
                <div className={`p-3 rounded-xl border-2 ${selectedTierBg} text-center`}>
                  <p className={`text-xl font-bold ${textMain}`}>{tier?.display}</p>
                  <p className={`text-xs mt-1 ${textMuted}`}>{story.chapterCount} chương • {tier?.label}</p>
                </div>
              </div>

              {/* Benefits */}
              <div className="space-y-1.5">
                {[
                  'Đọc tất cả chương VIP, kể cả chương mới ra sau ngày mua',
                  `Thanh toán 1 lần, truy cập ${durationDays} ngày`,
                  `${freeChapterLimit} chương đầu tiên đọc miễn phí`,
                ].map((text, i) => (
                  <div key={i} className={`flex items-start gap-2 text-sm ${textSub}`}>
                    <FiCheck className="text-pink-500 shrink-0 mt-0.5" size={14} />
                    <span>{text}</span>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* Payment method selection (before purchase) - only for long stories when purchases enabled */}
          {!isShortStory && !isPurchasesDisabled && !purchase && (
            <div className="space-y-3">
              <p className={`text-sm font-medium ${textMain}`}>Chọn phương thức thanh toán:</p>
              <div className="space-y-2">
                {availableMethods.map(method => {
                  const info = METHOD_LABELS[method];
                  if (!info) return null;
                  return (
                    <button
                      key={method}
                      onClick={() => setSelectedMethod(method)}
                      className={`w-full flex items-center gap-3 p-3 rounded-xl border-2 transition-all text-left ${
                        selectedMethod === method
                          ? `${accentBorder} ${isDark ? 'bg-pink-500/10' : 'bg-pink-50'}`
                          : `${isDark ? 'border-white/10 bg-white/5 hover:border-white/20' : 'border-gray-200 bg-white hover:border-pink-200'}`
                      }`}
                    >
                      <span className="text-xl">{info.icon}</span>
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm font-medium ${textMain}`}>{info.label}</p>
                        <p className={`text-xs ${textMuted}`}>{info.desc}</p>
                      </div>
                      <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                        selectedMethod === method ? 'border-pink-500' : isDark ? 'border-gray-600' : 'border-gray-300'
                      }`}>
                        {selectedMethod === method && <div className="w-2 h-2 rounded-full bg-pink-500" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Error */}
          {error && (
            <div className={`p-3 rounded-xl text-sm ${isDark ? 'bg-red-500/10 border border-red-500/30 text-red-400' : 'bg-red-50 border border-red-200 text-red-600'}`}>
              {error}
            </div>
          )}

          {/* Purchase state: show payment instructions */}
          {purchase ? (
            purchase.paymentStatus === 'confirmed' ? (
              /* Confirmed state */
              <div className={`p-6 rounded-xl text-center ${isDark ? 'bg-emerald-500/10 border border-emerald-500/30' : 'bg-emerald-50 border border-emerald-200'}`}>
                <div className="text-5xl mb-3">🎉</div>
                <h3 className={`text-xl font-bold mb-2 ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>Thanh toán thành công!</h3>
                <p className={`text-sm ${isDark ? 'text-emerald-400' : 'text-emerald-600'} mb-4`}>
                  Truyện đã được mở khóa. Bạn có thể đọc tất cả các chương ngay bây giờ!
                </p>
                <button
                  onClick={() => window.location.reload()}
                  className={`px-6 py-2.5 rounded-xl font-semibold ${isDark ? 'bg-emerald-500 text-white hover:bg-emerald-400' : 'bg-emerald-600 text-white hover:bg-emerald-500'} transition-colors`}
                >
                  📖 Đọc ngay
                </button>
              </div>
            ) : (
            <div className="space-y-4">
              {/* Bank transfer */}
              {purchase.paymentMethod === 'bank_transfer' && (
                <div className={`p-4 rounded-xl border ${isDark ? 'bg-pink-500/10 border-pink-500/20' : 'bg-pink-50 border-pink-200'}`}>
                  <p className={`font-semibold mb-3 flex items-center gap-2 ${textMain}`}>
                    <FiCreditCard className="text-pink-500" /> Thông tin chuyển khoản
                  </p>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className={textMuted}>Ngân hàng:</span>
                      <span className={`font-medium ${textMain}`}>{purchase.transferInfo?.bankName || paymentConfig?.bankName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className={textMuted}>Số tài khoản:</span>
                      <span className={`font-medium font-mono ${textMain}`}>{purchase.transferInfo?.accountNumber || paymentConfig?.accountNumber}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className={textMuted}>Chủ tài khoản:</span>
                      <span className={`font-medium ${textMain}`}>{purchase.transferInfo?.accountName || paymentConfig?.accountName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className={textMuted}>Số tiền:</span>
                      <span className="font-bold text-lg text-pink-500">{formatVND(purchase.price)}</span>
                    </div>
                  </div>
                  <div className={`mt-3 p-3 rounded-lg ${isDark ? 'bg-black/30' : 'bg-white'}`}>
                    <p className={`text-xs mb-1 ${textMuted}`}>Nội dung chuyển khoản:</p>
                    <p className="font-mono text-sm font-bold text-pink-500 select-all">
                      {purchase.transferInfo?.transferContent}
                    </p>
                  </div>

                  {/* QR Code for bank transfer */}
                  {getVietQRUrl() && (
                    <div className="mt-4 pt-4 border-t border-pink-500/20 text-center">
                      <p className={`text-sm font-medium mb-2 ${textMain}`}>📱 Hoặc quét mã QR để chuyển nhanh</p>
                      <div className={`${isDark ? 'bg-white' : 'bg-white'} rounded-xl p-3 inline-block`}>
                        <img src={getVietQRUrl()} alt="VietQR Code" className="w-56 h-56" />
                      </div>
                      <p className={`text-xs mt-2 ${textMuted}`}>Mở app ngân hàng và quét mã QR</p>
                    </div>
                  )}
                </div>
              )}

              {/* QR Code */}
              {purchase.paymentMethod === 'qr_code' && (
                <div className={`p-4 rounded-xl border text-center ${isDark ? 'bg-pink-500/10 border-pink-500/20' : 'bg-pink-50 border-pink-200'}`}>
                  <p className={`font-semibold mb-3 ${textMain}`}>📱 Quét mã QR để chuyển khoản</p>
                  {getVietQRUrl() && (
                    <div className={`${isDark ? 'bg-white' : 'bg-white'} rounded-xl p-3 inline-block mb-3`}>
                      <img src={getVietQRUrl()} alt="QR Code" className="w-48 h-48" />
                    </div>
                  )}
                  <div className="space-y-1 text-sm">
                    <p><span className={textMuted}>Số tiền:</span> <span className="font-bold text-pink-500">{formatVND(purchase.price)}</span></p>
                    <p><span className={textMuted}>Nội dung:</span> <span className={`font-mono select-all ${textMain}`}>{purchase.transferInfo?.transferContent}</span></p>
                  </div>
                </div>
              )}

              {/* MoMo */}
              {purchase.paymentMethod === 'momo' && (
                <div className={`p-4 rounded-xl border text-center ${isDark ? 'bg-purple-500/10 border-purple-500/20' : 'bg-purple-50 border-purple-200'}`}>
                  <p className={`font-semibold mb-2 ${textMain}`}>💜 Chuyển tiền qua MoMo</p>
                  <p className="text-2xl font-bold text-purple-500 font-mono my-3">{paymentConfig?.momoPhone}</p>
                  <p className={textMuted}>Tên nhận: <span className={textMain}>{paymentConfig?.momoName}</span></p>
                  <p className={textMuted}>Số tiền: <span className="font-bold text-pink-500">{formatVND(purchase.price)}</span></p>
                  <div className={`mt-2 p-2 rounded-lg ${isDark ? 'bg-black/30' : 'bg-white'}`}>
                    <p className={`text-xs ${textMuted}`}>Nội dung:</p>
                    <p className="font-mono text-sm font-bold text-purple-500 select-all">{purchase.transferInfo?.transferContent}</p>
                  </div>
                </div>
              )}

              {/* ZaloPay */}
              {purchase.paymentMethod === 'zalopay' && (
                <div className={`p-4 rounded-xl border text-center ${isDark ? 'bg-blue-500/10 border-blue-500/20' : 'bg-blue-50 border-blue-200'}`}>
                  <p className={`font-semibold mb-2 ${textMain}`}>💙 Chuyển tiền qua ZaloPay</p>
                  <p className="text-2xl font-bold text-blue-500 font-mono my-3">{paymentConfig?.zaloPayPhone}</p>
                  <p className={textMuted}>Tên nhận: <span className={textMain}>{paymentConfig?.zaloPayName}</span></p>
                  <p className={textMuted}>Số tiền: <span className="font-bold text-pink-500">{formatVND(purchase.price)}</span></p>
                  <div className={`mt-2 p-2 rounded-lg ${isDark ? 'bg-black/30' : 'bg-white'}`}>
                    <p className={`text-xs ${textMuted}`}>Nội dung:</p>
                    <p className="font-mono text-sm font-bold text-blue-500 select-all">{purchase.transferInfo?.transferContent}</p>
                  </div>
                </div>
              )}

              {/* Waiting notice */}
              <div className={`flex items-center gap-2 p-3 rounded-xl ${paymentConfig?.sepayEnabled ? (isDark ? 'bg-emerald-500/10 border border-emerald-500/30' : 'bg-emerald-50 border border-emerald-200') : (isDark ? 'bg-yellow-500/10 border border-yellow-500/30' : 'bg-amber-50 border border-amber-200')}`}>
                {paymentConfig?.sepayEnabled ? (
                  <>
                    <FiCheck className="text-emerald-500 shrink-0" />
                    <p className={`text-sm ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>
                      Tự động xác nhận! Chuyển khoản đúng số tiền + nội dung → truyện mở khóa ngay lập tức.
                    </p>
                  </>
                ) : (
                  <>
                    <FiClock className="text-amber-500 shrink-0" />
                    <p className={`text-sm ${isDark ? 'text-yellow-300' : 'text-amber-700'}`}>
                      Đang chờ xác nhận. Sau khi thanh toán, admin sẽ mở khóa truyện cho bạn.
                    </p>
                  </>
                )}
              </div>
            </div>
            )
            ) : (
            <>
              {isShortStory ? (
                <button
                  disabled
                  className={`w-full py-3.5 rounded-xl font-bold text-lg opacity-50 cursor-not-allowed ${isDark ? 'bg-gray-700 text-gray-400' : 'bg-gray-300 text-gray-500'}`}
                >
                  <FiCheck className="inline mr-2 -mt-1" />
                  Truyện miễn phí — Không cần mua
                </button>
              ) : (
                <button
                  onClick={() => { if (!user) return; setShowConfirm(true); }}
                  disabled={loading}
                  className={`w-full py-3.5 rounded-xl font-bold text-lg transition-opacity ${btnPrimary} shadow-lg shadow-pink-500/20`}
                >
                  <FiBookOpen className="inline mr-2 -mt-1" />
                  Mua riêng — {tier?.display}
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* MoMo Payment Modal */}
      {showMoMoModal && (
        <MoMoPaymentModal
          story={story}
          amount={tier?.price}
          onClose={() => setShowMoMoModal(false)}
          onSuccess={() => {
            setShowMoMoModal(false);
            onClose();
          }}
        />
      )}

      {/* VNPay Payment Modal */}
      {showVNPayModal && (
        <VNPayPaymentModal
          story={story}
          amount={tier?.price}
          onClose={() => setShowVNPayModal(false)}
          onSuccess={() => {
            setShowVNPayModal(false);
            onClose();
          }}
        />
      )}

      {/* ZaloPay Payment Modal */}
      {showZaloPayModal && (
        <ZaloPayPaymentModal
          story={story}
          amount={tier?.price}
          onClose={() => setShowZaloPayModal(false)}
          onSuccess={() => {
            setShowZaloPayModal(false);
            onClose();
          }}
        />
      )}

      {/* Confirm dialog */}
      {showConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setShowConfirm(false)}>
          <div className={`w-full max-w-sm rounded-2xl p-6 border ${isDark ? 'bg-[#1e293b] border-white/10' : 'bg-white border-gray-200 shadow-xl'}`} onClick={e => e.stopPropagation()}>
            <h3 className={`font-bold text-lg mb-2 ${textMain}`}>Xác nhận mua truyện?</h3>
            <p className={`text-sm mb-1 ${textSub}`}>
              <span className="font-medium">{story.title}</span>
            </p>
            <p className={`text-sm mb-4 ${textMuted}`}>
              Thanh toán <span className="font-bold text-pink-500">{tier?.display}</span> qua <span className={textSub}>{METHOD_LABELS[selectedMethod]?.label}</span>
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowConfirm(false)}
                className={`flex-1 py-2.5 rounded-xl border font-medium transition-colors ${isDark ? 'border-gray-600 text-gray-300 hover:bg-white/5' : 'border-gray-300 text-gray-700 hover:bg-gray-50'}`}
              >
                Hủy
              </button>
              <button
                onClick={handlePurchase}
                disabled={loading}
                className={`flex-1 py-2.5 rounded-xl font-bold ${btnPrimary} disabled:opacity-50`}
              >
                {loading ? 'Đang xử lý...' : 'Xác nhận'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
