import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { FiBookmark, FiTrash2, FiUser, FiEdit3, FiCheck, FiX, FiBookOpen, FiChevronRight, FiCamera, FiImage } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { userAPI, purchasesAPI } from '../services/api';
import StoryCard from '../components/StoryCard';
import { LoadingSpinner } from '../components/Loading';

export default function Profile() {
  const { user, loading: authLoading, setUser } = useAuth();
  const navigate = useNavigate();
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const fileInputRef = useRef(null);

  const [activeTab, setActiveTab] = useState('follows');
  const [follows, setFollows] = useState([]);
  const [history, setHistory] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const cardBg = isDark ? 'bg-[#1e2130]' : 'bg-white';
  const cardBgInner = isDark ? 'bg-[#2a2d3a]' : 'bg-gray-50';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';
  const border = isDark ? 'border-gray-800' : 'border-gray-200';
  const hoverBg = isDark ? 'hover:bg-[#2a2d3a]' : 'hover:bg-gray-50';
  const tabActive = 'bg-primary-500 text-white';
  const tabInactive = isDark ? 'bg-[#2a2d3a] text-gray-300' : 'bg-gray-200 text-gray-600';

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/dang-nhap');
      return;
    }
    if (user) {
      setDisplayName(user.displayName || '');
      loadData();
    }
  }, [user, authLoading]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [followsRes, historyRes, purchasesRes] = await Promise.all([
        userAPI.getFollows(),
        userAPI.getHistory(),
        purchasesAPI.getMy().catch(() => ({ data: { data: [] } })),
      ]);
      setFollows(followsRes.data.data || []);
      setHistory(historyRes.data.data || []);
      setPurchases(purchasesRes.data.data || []);
    } catch (err) {
    } finally {
      setLoading(false);
    }
  };

  // ─── Avatar Upload ────────────────────────────────
  const handleAvatarClick = () => {
    fileInputRef.current?.click();
  };

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setSaveError('Ảnh quá lớn (tối đa 2MB)');
      return;
    }
    setUploadingAvatar(true);
    setSaveError('');
    try {
      const formData = new FormData();
      formData.append('avatar', file);
      const res = await userAPI.uploadAvatar(formData);
      if (res.data.success) {
        const updatedUser = res.data.data;
        setUser(updatedUser);
        localStorage.setItem('user', JSON.stringify(updatedUser));
      }
    } catch (err) {
      setSaveError(err.response?.data?.message || 'Lỗi khi tải ảnh lên');
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveAvatar = async () => {
    if (!confirm('Xóa ảnh đại diện?')) return;
    try {
      const res = await userAPI.removeAvatar();
      if (res.data.success) {
        const updatedUser = res.data.data;
        setUser(updatedUser);
        localStorage.setItem('user', JSON.stringify(updatedUser));
      }
    } catch (err) {
      setSaveError('Lỗi khi xóa ảnh');
    }
  };

  // ─── Display Name ────────────────────────────────
  const handleSaveProfile = async () => {
    if (saving) return;
    const name = displayName.trim();
    if (!name) {
      setSaveError('Tên hiển thị không được để trống');
      return;
    }
    setSaving(true);
    setSaveError('');
    try {
      const res = await userAPI.updateProfile({ displayName: name });
      if (res.data.success) {
        const updatedUser = res.data.data;
        setUser(updatedUser);
        localStorage.setItem('user', JSON.stringify(updatedUser));
        setEditing(false);
      }
    } catch (err) {
      setSaveError(err.response?.data?.message || 'Lỗi khi cập nhật');
    } finally {
      setSaving(false);
    }
  };

  // ─── Unfollow ────────────────────────────────
  const handleUnfollow = async (storyId) => {
    try {
      await userAPI.unfollow(storyId);
      setFollows((prev) => prev.filter((s) => s._id !== storyId));
    } catch (err) {}
  };

  // ─── Remove single history ────────────────────────────────
  const handleRemoveHistory = async (id) => {
    try {
      await userAPI.removeHistory(id);
      setHistory((prev) => prev.filter((h) => h._id !== id));
    } catch (err) {}
  };

  const handleClearHistory = async () => {
    if (!confirm('Bạn có chắc muốn xóa toàn bộ lịch sử đọc?')) return;
    try {
      await userAPI.clearHistory();
      setHistory([]);
    } catch (err) {}
  };

  if (authLoading || loading) return <LoadingSpinner />;
  if (!user) return null;

  const displayLabel = user.displayName || user.username;
  const memberSince = new Date(user.createdAt).toLocaleDateString('vi-VN', { year: 'numeric', month: 'long', day: 'numeric' });
  const avatarLetter = displayLabel.charAt(0).toUpperCase();

  return (
    <div className="page-container">
      <Helmet>
        <title>{displayLabel} - Hồ sơ - mtruyenhay</title>
        <meta name="description" content={`Hồ sơ người dùng ${displayLabel} trên mtruyenhay.`} />
      </Helmet>

      {/* Hidden file input */}
      <input type="file" ref={fileInputRef} onChange={handleAvatarChange} accept="image/jpeg,image/png,image/gif,image/webp" className="hidden" />

      {/* ─── Profile Card ──────────────────────────────── */}
      <div className={`${cardBg} rounded-2xl p-6 mb-6 border ${border}`}>
        <div className="flex items-start gap-5">
          {/* Avatar with upload */}
          <div className="relative group shrink-0">
            <div className="w-20 h-20 rounded-full bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center text-white text-2xl font-bold shadow-lg shadow-primary-500/20 overflow-hidden">
              {user.avatar ? (
                <img src={user.avatar} alt={displayLabel} className="w-full h-full object-cover" />
              ) : (
                avatarLetter
              )}
            </div>
            {/* Hover overlay for upload */}
            <button
              onClick={handleAvatarClick}
              disabled={uploadingAvatar}
              className="absolute inset-0 rounded-full bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-white"
              title="Đổi ảnh đại diện"
            >
              {uploadingAvatar ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <FiCamera size={20} />
              )}
            </button>
            {/* Remove avatar button */}
            {user.avatar && (
              <button
                onClick={handleRemoveAvatar}
                className="absolute -bottom-1 -right-1 p-1 rounded-full bg-red-500 text-white opacity-0 group-hover:opacity-100 transition-opacity shadow-md"
                title="Xóa ảnh đại diện"
              >
                <FiX size={12} />
              </button>
            )}
          </div>

          {/* Info */}
          <div className="flex-1 min-w-0">
            {editing ? (
              <div className="mb-2">
                <label className={`text-xs font-medium ${textMuted} mb-1 block`}>Tên hiển thị</label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleSaveProfile(); if (e.key === 'Escape') { setEditing(false); setDisplayName(user.displayName || ''); } }}
                    placeholder="Nhập tên hiển thị..."
                    maxLength={50}
                    className={`px-3 py-2 rounded-lg text-sm border ${isDark ? 'bg-[#2a2d3a] border-gray-600 text-white' : 'bg-white border-gray-300 text-gray-900'} focus:border-primary-500 focus:outline-none w-52`}
                    autoFocus
                  />
                  <button onClick={handleSaveProfile} disabled={saving}
                    className="p-2 rounded-lg bg-primary-500 text-white hover:bg-primary-600 disabled:opacity-50 transition-colors">
                    <FiCheck size={16} />
                  </button>
                  <button onClick={() => { setEditing(false); setDisplayName(user.displayName || ''); setSaveError(''); }}
                    className="p-2 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-500/10 transition-colors">
                    <FiX size={16} />
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 mb-1">
                <h1 className={`text-xl font-bold ${textMain}`}>{displayLabel}</h1>
                <button onClick={() => setEditing(true)}
                  className="p-1.5 rounded-lg text-gray-400 hover:text-primary-400 hover:bg-primary-500/10 transition-colors"
                  title="Đổi tên hiển thị">
                  <FiEdit3 size={14} />
                </button>
              </div>
            )}
            <p className={`text-sm ${textMuted}`}>@{user.username}</p>
            <p className={`text-xs ${textMuted} mt-1`}>Thành viên từ {memberSince}</p>

            {saveError && <p className="text-xs text-red-400 mt-1">{saveError}</p>}

            {/* Stats row */}
            <div className="flex gap-4 mt-3">
              <div className={`text-center px-3 py-1.5 rounded-lg ${cardBgInner}`}>
                <span className={`font-bold text-sm ${isDark ? 'text-primary-400' : 'text-primary-600'}`}>{follows.length}</span>
                <span className={`text-xs ml-1 ${textMuted}`}>Theo dõi</span>
              </div>
              <div className={`text-center px-3 py-1.5 rounded-lg ${cardBgInner}`}>
                <span className={`font-bold text-sm ${isDark ? 'text-amber-400' : 'text-amber-600'}`}>{history.length}</span>
                <span className={`text-xs ml-1 ${textMuted}`}>Đang đọc</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ─── Tabs ──────────────────────────────── */}
      <div className="flex gap-2 mb-6">
        <button onClick={() => setActiveTab('follows')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium transition-colors ${
            activeTab === 'follows' ? tabActive : tabInactive
          }`}>
          <FiBookmark size={16} /> Truyện theo dõi
          <span className={`text-xs px-1.5 py-0.5 rounded-full ${activeTab === 'follows' ? 'bg-white/20' : isDark ? 'bg-gray-700' : 'bg-gray-300'}`}>
            {follows.length}
          </span>
        </button>
        <button onClick={() => setActiveTab('history')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium transition-colors ${
            activeTab === 'history' ? tabActive : tabInactive
          }`}>
          <FiBookOpen size={16} /> Đang đọc dở
          <span className={`text-xs px-1.5 py-0.5 rounded-full ${activeTab === 'history' ? 'bg-white/20' : isDark ? 'bg-gray-700' : 'bg-gray-300'}`}>
            {history.length}
          </span>
        </button>
        <button onClick={() => setActiveTab('purchases')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium transition-colors ${
            activeTab === 'purchases' ? tabActive : tabInactive
          }`}>
          <FiCreditCard size={16} /> Truyện đã mua
          <span className={`text-xs px-1.5 py-0.5 rounded-full ${activeTab === 'purchases' ? 'bg-white/20' : isDark ? 'bg-gray-700' : 'bg-gray-300'}`}>
            {purchases.filter(p => p.paymentStatus === 'confirmed').length}
          </span>
        </button>
      </div>

      {/* ─── Follows Tab ──────────────────────────────── */}
      {activeTab === 'follows' && (
        <div>
          {follows.length === 0 ? (
            <div className={`text-center py-16 ${textMuted}`}>
              <FiBookmark size={48} className="mx-auto mb-4 opacity-50" />
              <p className="text-lg mb-2">Chưa theo dõi truyện nào</p>
              <Link to="/danh-sach" className="text-primary-500 hover:text-primary-400">Khám phá truyện ngay →</Link>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {follows.map((story) => (
                <div key={story._id} className="relative group">
                  <StoryCard story={story} />
                  <button onClick={() => handleUnfollow(story._id)}
                    className="absolute top-2 right-2 p-1.5 rounded-full bg-red-500/80 text-white opacity-0 group-hover:opacity-100 transition-opacity shadow-md"
                    title="Bỏ theo dõi">
                    <FiTrash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ─── History Tab (Đang đọc dở) ──────────────────── */}
      {activeTab === 'history' && (
        <div>
          {history.length > 0 && (
            <div className="flex justify-end mb-4">
              <button onClick={handleClearHistory} className="text-sm text-red-400 hover:text-red-300 flex items-center gap-1 transition-colors">
                <FiTrash2 size={14} /> Xóa tất cả
              </button>
            </div>
          )}
          {history.length === 0 ? (
            <div className={`text-center py-16 ${textMuted}`}>
              <FiBookOpen size={48} className="mx-auto mb-4 opacity-50" />
              <p className="text-lg mb-2">Chưa có lịch sử đọc</p>
              <Link to="/danh-sach" className="text-primary-500 hover:text-primary-400">Bắt đầu đọc ngay →</Link>
            </div>
          ) : (
            <div className={`${cardBg} rounded-2xl border ${border} overflow-hidden divide-y ${border}`}>
              {history.map((item) => {
                const storyUrl = item.storyId && item.chapterId
                  ? `/truyen/${item.storyId.slug}/${item.chapterId.slug}`
                  : item.storyId ? `/truyen/${item.storyId.slug}` : '#';
                const timeAgo = getTimeAgo(item.updatedAt);

                return (
                  <div key={item._id} className={`flex items-center gap-4 px-5 py-4 ${hoverBg} transition-colors group`}>
                    <Link to={storyUrl} className="flex items-center gap-4 flex-1 min-w-0">
                      {/* Cover */}
                      <div className={`w-12 h-16 shrink-0 rounded-lg overflow-hidden ${isDark ? 'bg-[#3a3d4a]' : 'bg-gray-200'}`}>
                        {item.storyId?.coverImage ? (
                          <img src={item.storyId.coverImage} alt={item.storyId.title} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-lg">📖</div>
                        )}
                      </div>
                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm font-medium truncate ${textMain} group-hover:text-primary-400 transition-colors`}>
                          {item.storyId?.title || 'Truyện không tồn tại'}
                        </p>
                        <p className={`text-xs mt-0.5 ${textMuted}`}>
                          <FiBookOpen size={10} className="inline mr-1" />
                          {item.chapterId?.title || `Chương ${item.chapterNumber}`}
                        </p>
                      </div>
                      {/* Time */}
                      <span className={`text-xs ${textMuted} shrink-0 hidden sm:inline`}>{timeAgo}</span>
                    </Link>
                    {/* Delete button */}
                    <button
                      onClick={() => handleRemoveHistory(item._id)}
                      className="p-1.5 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-500/10 transition-colors shrink-0 opacity-0 group-hover:opacity-100"
                      title="Xóa khỏi lịch sử"
                    >
                      <FiTrash2 size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ─── Purchases Tab ──────────────────────────────── */}
      {activeTab === 'purchases' && (
        <div>
          {purchases.length === 0 ? (
            <div className={`text-center py-16 ${textMuted}`}>
              <FiCreditCard size={48} className="mx-auto mb-4 opacity-50" />
              <p className="text-lg mb-2">Chưa mua truyện nào</p>
              <Link to="/danh-sach" className="text-primary-500 hover:text-primary-400">Khám phá truyện ngay →</Link>
            </div>
          ) : (
            <div className={`${cardBg} rounded-2xl border ${border} overflow-hidden divide-y ${border}`}>
              {purchases.map(p => (
                <div key={p._id} className={`flex items-center gap-4 px-5 py-4 ${hoverBg} transition-colors group`}>
                  <Link to={p.story ? `/truyen/${p.story.slug}` : '#'} className="flex items-center gap-4 flex-1 min-w-0">
                    <div className={`w-12 h-16 shrink-0 rounded-lg overflow-hidden ${isDark ? 'bg-[#3a3d4a]' : 'bg-gray-200'}`}>
                      {p.story?.coverImage ? (
                        <img src={p.story.coverImage} alt={p.story.title} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-lg">📖</div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-medium truncate ${textMain} group-hover:text-primary-400 transition-colors`}>
                        {p.story?.title || 'Truyện không tồn tại'}
                      </p>
                      <p className={`text-xs mt-0.5 ${textMuted}`}>
                        {p.chapterCount} chương · {p.tier === 'short' ? '≤ 499' : p.tier === 'medium' ? '500-1500' : '> 1500'}
                      </p>
                    </div>
                  </Link>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-medium text-cyan-400">
                      {new Intl.NumberFormat('vi-VN').format(p.price)}đ
                    </p>
                    <span className={`text-xs px-2 py-0.5 rounded font-medium ${
                      p.paymentStatus === 'confirmed' ? 'bg-green-500/20 text-green-400' :
                      p.paymentStatus === 'pending' ? 'bg-yellow-500/20 text-yellow-400' :
                      'bg-red-500/20 text-red-400'
                    }`}>
                      {p.paymentStatus === 'confirmed' ? '✅ Đã kích hoạt' : p.paymentStatus === 'pending' ? '⏳ Chờ xác nhận' : '❌ Đã hủy'}
                    </span>
                    {p.paymentStatus === 'confirmed' && (
                      <p className={`text-xs ${textMuted} mt-1`}>
                        Hết hạn: {new Date(p.expiresAt).toLocaleDateString('vi-VN')}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function getTimeAgo(date) {
  if (!date) return '';
  const now = Date.now();
  const diff = now - new Date(date).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'Vừa xong';
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} ngày trước`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} tháng trước`;
  return `${Math.floor(months / 12)} năm trước`;
}