import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { FiBookmark, FiClock, FiTrash2, FiUser } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { userAPI } from '../services/api';
import StoryCard from '../components/StoryCard';
import { LoadingSpinner } from '../components/Loading';

export default function Dashboard() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [activeTab, setActiveTab] = useState('follows');
  const [follows, setFollows] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  const cardBg = isDark ? 'bg-[#2a2d3a]' : 'bg-white shadow';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';
  const hoverBg = isDark ? 'hover:bg-[#1a1d29]' : 'hover:bg-gray-50';
  const tabInactive = isDark ? 'bg-[#3a3d4a] text-gray-300' : 'bg-gray-200 text-gray-600';
  const border = isDark ? 'border-gray-100' : 'border-gray-200';

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/dang-nhap');
      return;
    }
    if (user) {
      loadData();
    }
  }, [user, authLoading]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [followsRes, historyRes] = await Promise.all([
        userAPI.getFollows(),
        userAPI.getHistory(),
      ]);
      setFollows(followsRes.data.data || []);
      setHistory(historyRes.data.data || []);
    } catch (err) {} finally {
      setLoading(false);
    }
  };

  const handleUnfollow = async (storyId) => {
    try {
      await userAPI.unfollow(storyId);
      setFollows((prev) => prev.filter((s) => s._id !== storyId));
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

  return (
    <div className="page-container">
      <Helmet>
        <title>Quản lý - mtruyenhay</title>
      </Helmet>

      {/* User info card */}
      <div className={`${cardBg} rounded-lg p-6 mb-6`}>
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 bg-primary-500/20 rounded-full flex items-center justify-center">
            <FiUser size={32} className="text-primary-500" />
          </div>
          <div>
            <h1 className={`text-xl font-bold ${textMain}`}>{user.username}</h1>
            <p className={`${textMuted} text-sm`}>{user.email}</p>
            <p className={`text-xs ${textMuted} mt-1`}>Thành viên từ {new Date(user.createdAt).toLocaleDateString('vi-VN')}</p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-6">
        <button onClick={() => setActiveTab('follows')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors ${
            activeTab === 'follows' ? 'bg-primary-500 text-white' : tabInactive
          }`}>
          <FiBookmark size={16} /> Theo dõi ({follows.length})
        </button>
        <button onClick={() => setActiveTab('history')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors ${
            activeTab === 'history' ? 'bg-primary-500 text-white' : tabInactive
          }`}>
          <FiClock size={16} /> Lịch sử ({history.length})
        </button>
      </div>

      {activeTab === 'follows' && (
        <div>
          {follows.length === 0 ? (
            <div className={`text-center py-12 ${textMuted}`}>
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
                    className="absolute top-2 right-2 p-1.5 rounded-full bg-red-500/80 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                    title="Bỏ theo dõi">
                    <FiTrash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'history' && (
        <div>
          {history.length > 0 && (
            <div className="flex justify-end mb-4">
              <button onClick={handleClearHistory} className="text-sm text-red-500 hover:text-red-400 flex items-center gap-1">
                <FiTrash2 size={14} /> Xóa lịch sử
              </button>
            </div>
          )}
          {history.length === 0 ? (
            <div className={`text-center py-12 ${textMuted}`}>
              <FiClock size={48} className="mx-auto mb-4 opacity-50" />
              <p className="text-lg mb-2">Chưa có lịch sử đọc</p>
              <Link to="/danh-sach" className="text-primary-500 hover:text-primary-400">Bắt đầu đọc ngay →</Link>
            </div>
          ) : (
            <div className={`${cardBg} rounded-lg overflow-hidden`}>
              {history.map((item) => (
                <Link key={item._id}
                  to={item.storyId && item.chapterId ? `/truyen/${item.storyId.slug}/${item.chapterId.slug}` : '#'}
                  className={`flex items-center gap-4 px-4 py-3 ${hoverBg} border-b ${border} last:border-0`}>
                  <div className={`w-12 h-16 shrink-0 rounded overflow-hidden ${isDark ? 'bg-[#3a3d4a]' : 'bg-gray-200'}`}>
                    {item.storyId?.coverImage ? (
                      <img src={item.storyId.coverImage} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs text-gray-400">📖</div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm font-medium truncate ${textMain}`}>{item.storyId?.title || 'Truyện không tồn tại'}</p>
                    <p className={`text-xs ${textMuted}`}>{item.chapterId?.title || `Chương ${item.chapterNumber}`}</p>
                  </div>
                  <span className={`text-xs ${textMuted} shrink-0`}>{new Date(item.updatedAt).toLocaleDateString('vi-VN')}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}