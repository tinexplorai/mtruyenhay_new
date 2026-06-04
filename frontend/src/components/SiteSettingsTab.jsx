import { useState, useEffect, useRef } from 'react';
import { useTheme } from '../context/ThemeContext';
import { siteSettingsAPI } from '../services/api';
import { showToast } from '../components/Toast';
import { FiUpload, FiSave, FiTrash2, FiImage, FiGlobe, FiMail, FiRefreshCw } from 'react-icons/fi';

export default function SiteSettingsTab() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const cardBg = isDark ? 'bg-[#2a2d3a]' : 'bg-white shadow';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';
  const border = isDark ? 'border-gray-700' : 'border-gray-200';
  const inputBg = isDark ? 'bg-[#1e2130] border-gray-600 text-white' : 'bg-white border-gray-300 text-gray-900';

  const [settings, setSettings] = useState({ siteName: 'mtruyenhay', logoUrl: '', faviconUrl: '/favicon.svg', contactEmail: 'contact@mtruyenhay.com' });
  const [siteName, setSiteName] = useState('mtruyenhay');
  const [contactEmail, setContactEmail] = useState('contact@mtruyenhay.com');
  const [saving, setSaving] = useState(null); // 'siteName' | 'email' | null
  const [logoPreview, setLogoPreview] = useState(null);
  const [faviconPreview, setFaviconPreview] = useState(null);
  const logoRef = useRef();
  const faviconRef = useRef();

  useEffect(() => { loadSettings(); }, []);

  const loadSettings = async () => {
    try {
      const res = await siteSettingsAPI.get();
      const data = res.data.data;
      setSettings(data);
      setSiteName(data.siteName || 'mtruyenhay');
      setContactEmail(data.contactEmail || 'contact@mtruyenhay.com');
    } catch (e) {
      console.error('Failed to load settings:', e);
    }
  };

  const handleSaveSiteName = async () => {
    if (!siteName.trim()) {
      showToast('Tên website không được để trống', 'error');
      return;
    }
    setSaving('siteName');
    try {
      await siteSettingsAPI.updateSiteName(siteName.trim());
      showToast('Đã lưu tên website! Các trang điều khoản sẽ cập nhật theo.', 'success');
      await loadSettings();
    } catch (e) {
      showToast('Lỗi khi lưu tên website', 'error');
    } finally {
      setSaving(null);
    }
  };

  const handleSaveContactEmail = async () => {
    if (!contactEmail.trim()) {
      showToast('Email liên hệ không được để trống', 'error');
      return;
    }
    setSaving('email');
    try {
      await siteSettingsAPI.updateContactEmail(contactEmail.trim());
      showToast('Đã lưu email liên hệ! Các trang sẽ cập nhật theo.', 'success');
      await loadSettings();
    } catch (e) {
      showToast(e.response?.data?.message || 'Lỗi khi lưu email', 'error');
    } finally {
      setSaving(null);
    }
  };

  const handleUploadLogo = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => setLogoPreview(ev.target.result);
    reader.readAsDataURL(file);
    try {
      await siteSettingsAPI.uploadLogo(file);
      showToast('Đã upload logo thành công!', 'success');
      await loadSettings();
      setLogoPreview(null);
    } catch (e) {
      showToast('Lỗi khi upload logo', 'error');
    }
    e.target.value = '';
  };

  const handleUploadFavicon = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => setFaviconPreview(ev.target.result);
    reader.readAsDataURL(file);
    try {
      await siteSettingsAPI.uploadFavicon(file);
      showToast('Đã upload favicon thành công!', 'success');
      await loadSettings();
      setFaviconPreview(null);
    } catch (e) {
      showToast('Lỗi khi upload favicon', 'error');
    }
    e.target.value = '';
  };

  const handleDeleteLogo = async () => {
    try {
      await siteSettingsAPI.deleteLogo();
      showToast('Đã xóa logo', 'success');
      await loadSettings();
      setLogoPreview(null);
    } catch (e) {
      showToast('Lỗi khi xóa logo', 'error');
    }
  };

  const handleDeleteFavicon = async () => {
    try {
      await siteSettingsAPI.deleteFavicon();
      showToast('Đã reset favicon về mặc định', 'success');
      await loadSettings();
      setFaviconPreview(null);
    } catch (e) {
      showToast('Lỗi khi reset favicon', 'error');
    }
  };

  const currentLogo = logoPreview || settings.logoUrl || null;
  const currentFavicon = faviconPreview || settings.faviconUrl || '/favicon.svg';

  return (
    <div className="space-y-6">
      <h1 className={`text-2xl font-bold ${textMain}`}>⚙️ Cài đặt website</h1>

      {/* Site Name */}
      <div className={`${cardBg} rounded-xl border ${border} p-6`}>
        <div className="flex items-center gap-3 mb-4">
          <FiGlobe size={20} className="text-primary-500" />
          <h2 className={`text-lg font-semibold ${textMain}`}>Tên website</h2>
        </div>
        <p className={`text-sm ${textMuted} mb-4`}>
          Tên website hiển thị trên header, tiêu đề trang (title), SEO, và các trang Điều khoản / Chính sách / Báo cáo bản quyền. Thay đổi sẽ đồng bộ toàn bộ website.
        </p>
        <div className="flex gap-3">
          <input
            type="text"
            value={siteName}
            onChange={e => setSiteName(e.target.value)}
            className={`flex-1 px-4 py-2.5 rounded-lg text-sm border ${inputBg} focus:border-primary-500 focus:outline-none`}
            placeholder="Tên website..."
          />
          <button
            onClick={handleSaveSiteName}
            disabled={saving === 'siteName'}
            className="flex items-center gap-2 px-4 py-2.5 bg-primary-500 text-white font-medium rounded-lg hover:bg-primary-600 disabled:opacity-50 transition-colors"
          >
            {saving === 'siteName' ? <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Đang lưu...</> : <><FiSave size={16} /> Lưu</>}
          </button>
        </div>
        <p className={`text-xs mt-2 ${textMuted}`}>
          Hiện tại: <strong>{settings.siteName || 'mtruyenhay'}</strong>
        </p>
      </div>

      {/* Contact Email */}
      <div className={`${cardBg} rounded-xl border ${border} p-6`}>
        <div className="flex items-center gap-3 mb-4">
          <FiMail size={20} className="text-primary-500" />
          <h2 className={`text-lg font-semibold ${textMain}`}>Email liên hệ</h2>
        </div>
        <p className={`text-sm ${textMuted} mb-4`}>
          Email hiển thị trên trang Chính sách bảo mật và Báo cáo bản quyền (DMCA). Thay đổi sẽ cập nhật cả 2 trang.
        </p>
        <div className="flex gap-3">
          <input
            type="email"
            value={contactEmail}
            onChange={e => setContactEmail(e.target.value)}
            className={`flex-1 px-4 py-2.5 rounded-lg text-sm border ${inputBg} focus:border-primary-500 focus:outline-none`}
            placeholder="contact@example.com"
          />
          <button
            onClick={handleSaveContactEmail}
            disabled={saving === 'email'}
            className="flex items-center gap-2 px-4 py-2.5 bg-primary-500 text-white font-medium rounded-lg hover:bg-primary-600 disabled:opacity-50 transition-colors"
          >
            {saving === 'email' ? <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Đang lưu...</> : <><FiSave size={16} /> Lưu</>}
          </button>
        </div>
        <p className={`text-xs mt-2 ${textMuted}`}>
          Hiện tại: <strong>{settings.contactEmail || 'contact@mtruyenhay.com'}</strong>
        </p>
        <div className={`mt-3 p-3 rounded-lg text-xs ${isDark ? 'bg-[#1e2130] text-gray-400' : 'bg-gray-50 text-gray-500'}`}>
          <p className={`font-medium ${isDark ? 'text-gray-300' : 'text-gray-700'} mb-1`}>📎 Trang sẽ cập nhật:</p>
          <ul className="space-y-0.5 ml-3">
            <li>• <strong>Chính sách bảo mật</strong> — mục "Liên hệ"</li>
            <li>• <strong>Báo cáo bản quyền</strong> — email DMCA</li>
            <li>• <strong>Điều khoản sử dụng</strong> — mục "Liên hệ"</li>
          </ul>
        </div>
      </div>

      {/* Logo */}
      <div className={`${cardBg} rounded-xl border ${border} p-6`}>
        <div className="flex items-center gap-3 mb-4">
          <FiImage size={20} className="text-primary-500" />
          <h2 className={`text-lg font-semibold ${textMain}`}>Logo</h2>
        </div>
        <p className={`text-sm ${textMuted} mb-4`}>
          Logo hiển thị trên header. Khuyến nghị: ảnh vuông hoặc ngang, định dạng PNG/SVG/WebP.
        </p>
        <div className={`flex items-center gap-6 mb-4`}>
          <div className={`w-24 h-24 rounded-xl ${isDark ? 'bg-[#1e2130]' : 'bg-gray-100'} border-2 ${border} flex items-center justify-center overflow-hidden`}>
            {currentLogo ? (
              <img src={currentLogo} alt="Logo" className="w-full h-full object-contain p-2" onError={e => e.target.style.display = 'none'} />
            ) : (
              <span className={`text-2xl font-bold text-primary-500`}>{(settings.siteName || 'm').charAt(0).toUpperCase()}</span>
            )}
          </div>
          <div className="flex-1">
            <p className={`text-sm font-medium ${textMain} mb-1`}>Logo hiện tại</p>
            <p className={`text-xs ${textMuted}`}>
              {settings.logoUrl ? settings.logoUrl : 'Sử dụng chữ mặc định'}
            </p>
          </div>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => logoRef.current?.click()}
            className="flex items-center gap-2 px-4 py-2.5 bg-primary-500/20 text-primary-400 rounded-lg hover:bg-primary-500/30 transition-colors"
          >
            <FiUpload size={16} /> Upload logo mới
          </button>
          {settings.logoUrl && (
            <button
              onClick={handleDeleteLogo}
              className="flex items-center gap-2 px-4 py-2.5 bg-red-500/20 text-red-400 rounded-lg hover:bg-red-500/30 transition-colors"
            >
              <FiTrash2 size={16} /> Xóa logo
            </button>
          )}
          <input ref={logoRef} type="file" accept="image/*" onChange={handleUploadLogo} className="hidden" />
        </div>
      </div>

      {/* Favicon */}
      <div className={`${cardBg} rounded-xl border ${border} p-6`}>
        <div className="flex items-center gap-3 mb-4">
          <FiGlobe size={20} className="text-primary-500" />
          <h2 className={`text-lg font-semibold ${textMain}`}>Favicon</h2>
        </div>
        <p className={`text-sm ${textMuted} mb-4`}>
          Icon hiển thị trên tab trình duyệt. Khuyến nghị: ảnh vuông 32x32 hoặc 64x64, định dạng ICO/SVG/PNG.
        </p>
        <div className={`flex items-center gap-6 mb-4`}>
          <div className={`w-16 h-16 rounded-lg ${isDark ? 'bg-[#1e2130]' : 'bg-gray-100'} border-2 ${border} flex items-center justify-center overflow-hidden`}>
            <img src={currentFavicon} alt="Favicon" className="w-10 h-10 object-contain" onError={e => { e.target.onerror = null; e.target.src = '/favicon.svg'; }} />
          </div>
          <div className="flex-1">
            <p className={`text-sm font-medium ${textMain} mb-1`}>Favicon hiện tại</p>
            <p className={`text-xs ${textMuted}`}>
              {settings.faviconUrl || '/favicon.svg'}
            </p>
          </div>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => faviconRef.current?.click()}
            className="flex items-center gap-2 px-4 py-2.5 bg-primary-500/20 text-primary-400 rounded-lg hover:bg-primary-500/30 transition-colors"
          >
            <FiUpload size={16} /> Upload favicon mới
          </button>
          {settings.faviconUrl && settings.faviconUrl !== '/favicon.svg' && (
            <button
              onClick={handleDeleteFavicon}
              className="flex items-center gap-2 px-4 py-2.5 bg-red-500/20 text-red-400 rounded-lg hover:bg-red-500/30 transition-colors"
            >
              <FiTrash2 size={16} /> Reset mặc định
            </button>
          )}
          <input ref={faviconRef} type="file" accept="image/*,.ico" onChange={handleUploadFavicon} className="hidden" />
        </div>
      </div>
    </div>
  );
}