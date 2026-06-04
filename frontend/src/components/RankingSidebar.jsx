import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { FiEye, FiBookOpen, FiStar, FiTrendingUp, FiBarChart2, FiClock, FiCheckCircle } from 'react-icons/fi';
import { storiesAPI } from '../services/api';
import { useTheme } from '../context/ThemeContext';

const TABS = [
  { key: 'week', label: 'Tuần', icon: <FiClock size={12} /> },
  { key: 'month', label: 'Tháng', icon: <FiTrendingUp size={12} /> },
  { key: 'all', label: 'Tất cả', icon: <FiEye size={12} /> },
];

function RankItem({ story, rank, isDark }) {
  const rankColors = {
    0: 'bg-amber-500 text-white',
    1: 'bg-gray-400 text-white',
    2: 'bg-amber-700 text-white',
  };
  const rankClass = rankColors[rank] || (isDark ? 'bg-gray-700 text-gray-400' : 'bg-gray-200 text-gray-500');
  const textMain = isDark ? 'text-gray-200' : 'text-gray-800';
  const textSub = isDark ? 'text-gray-500' : 'text-gray-400';

  return (
    <Link
      to={`/truyen/${story.slug}`}
      className={`flex items-center gap-2.5 py-2 px-2 rounded-lg transition-colors ${isDark ? 'hover:bg-[#2a2d3a]' : 'hover:bg-gray-50'}`}
    >
      <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${rankClass}`}>
        {rank + 1}
      </span>
      <div className="min-w-0 flex-1">
        <p className={`text-sm font-medium truncate ${textMain}`}>{story.title}</p>
        <div className={`flex items-center gap-2 text-xs ${textSub}`}>
          {story.views !== undefined && (
            <span className="flex items-center gap-0.5"><FiEye size={10} />{story.views >= 1000 ? (story.views / 1000).toFixed(1) + 'K' : story.views}</span>
          )}
          {story.chapterCount !== undefined && (
            <span className="flex items-center gap-0.5"><FiBookOpen size={10} />{story.chapterCount} chương</span>
          )}
          {story.rating > 0 && (
            <span className="flex items-center gap-0.5"><FiStar size={10} className="text-amber-400" />{story.rating.toFixed(1)}</span>
          )}
        </div>
      </div>
    </Link>
  );
}

export default function RankingSidebar() {
  const [data, setData] = useState(null);
  const [activeTab, setActiveTab] = useState('week');
  const [activeSection, setActiveSection] = useState('views');
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  useEffect(() => {
    storiesAPI.getTop()
      .then((res) => setData(res.data.data))
      .catch(() => {});
  }, []);

  if (!data) return null;

  const { topWeek, topMonth, topAll, topChapters, topRated, stats } = data;
  const viewsMap = { week: topWeek, month: topMonth, all: topAll };
  const currentList = activeSection === 'views'
    ? (viewsMap[activeTab] || [])
    : activeSection === 'chapters'
    ? topChapters
    : topRated;

  const cardBg = isDark ? 'bg-[#1e2130]' : 'bg-white';
  const cardBorder = isDark ? 'border-gray-800' : 'border-gray-200';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';
  const activeTabBg = isDark ? 'bg-primary-500/20 text-primary-400' : 'bg-primary-50 text-primary-600';
  const inactiveTabBg = isDark ? 'text-gray-400 hover:text-gray-200' : 'text-gray-500 hover:text-gray-700';
  const sectionActiveBg = isDark ? 'bg-primary-500/20 text-primary-400 border-primary-500/30' : 'bg-primary-50 text-primary-600 border-primary-200';
  const sectionInactiveBg = isDark ? 'border-gray-700 text-gray-400' : 'border-gray-200 text-gray-500';

  return (
    <aside className="w-full space-y-4">
      {/* ─── Stats Overview ─────────────── */}
      <div className={`${cardBg} ${isDark ? '' : 'shadow-sm'} rounded-xl p-4 border ${cardBorder}`}>
        <h3 className={`text-sm font-bold uppercase tracking-wider mb-3 flex items-center gap-2 ${textMain}`}>
          <FiBarChart2 size={14} className="text-primary-500" />
          Thống kê
        </h3>
        <div className="grid grid-cols-2 gap-3">
          <div className={`text-center p-2.5 rounded-lg ${isDark ? 'bg-[#2a2d3a]' : 'bg-gray-50'}`}>
            <p className={`text-lg font-bold ${isDark ? 'text-primary-400' : 'text-primary-600'}`}>{stats.totalStories.toLocaleString()}</p>
            <p className={`text-xs ${textMuted}`}>Truyện</p>
          </div>
          <div className={`text-center p-2.5 rounded-lg ${isDark ? 'bg-[#2a2d3a]' : 'bg-gray-50'}`}>
            <p className={`text-lg font-bold ${isDark ? 'text-primary-400' : 'text-primary-600'}`}>{stats.totalChapters.toLocaleString()}</p>
            <p className={`text-xs ${textMuted}`}>Chương</p>
          </div>
          <div className={`text-center p-2.5 rounded-lg ${isDark ? 'bg-[#2a2d3a]' : 'bg-gray-50'}`}>
            <p className={`text-lg font-bold ${isDark ? 'text-amber-400' : 'text-amber-600'}`}>{stats.ongoingStories.toLocaleString()}</p>
            <p className={`text-xs ${textMuted}`}>Đang ra</p>
          </div>
          <div className={`text-center p-2.5 rounded-lg ${isDark ? 'bg-[#2a2d3a]' : 'bg-gray-50'}`}>
            <p className={`text-lg font-bold ${isDark ? 'text-green-400' : 'text-green-600'}`}>{stats.completedStories.toLocaleString()}</p>
            <p className={`text-xs ${textMuted}`}>Hoàn thành</p>
          </div>
        </div>
      </div>

      {/* ─── Rankings ─────────────── */}
      <div className={`${cardBg} ${isDark ? '' : 'shadow-sm'} rounded-xl p-4 border ${cardBorder}`}>
        <h3 className={`text-sm font-bold uppercase tracking-wider mb-3 flex items-center gap-2 ${textMain}`}>
          🏆 Bảng xếp hạng
        </h3>

        {/* Section tabs: Views / Chapters / Rating */}
        <div className="flex gap-2 mb-3">
          <button
            onClick={() => setActiveSection('views')}
            className={`text-xs px-3 py-1.5 rounded-full border font-medium transition-colors ${activeSection === 'views' ? sectionActiveBg : sectionInactiveBg}`}
          >
            <FiEye size={11} className="inline mr-1" />Xem nhiều
          </button>
          <button
            onClick={() => setActiveSection('chapters')}
            className={`text-xs px-3 py-1.5 rounded-full border font-medium transition-colors ${activeSection === 'chapters' ? sectionActiveBg : sectionInactiveBg}`}
          >
            <FiBookOpen size={11} className="inline mr-1" />Nhiều chương
          </button>
          <button
            onClick={() => setActiveSection('rating')}
            className={`text-xs px-3 py-1.5 rounded-full border font-medium transition-colors ${activeSection === 'rating' ? sectionActiveBg : sectionInactiveBg}`}
          >
            <FiStar size={11} className="inline mr-1" />Đánh giá
          </button>
        </div>

        {/* Time tabs (only for views) */}
        {activeSection === 'views' && (
          <div className="flex gap-1 mb-3">
            {TABS.map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-1 text-xs px-3 py-1.5 rounded-full transition-colors ${activeTab === tab.key ? activeTabBg + ' font-semibold' : inactiveTabBg}`}
              >
                {tab.icon} {tab.label}
              </button>
            ))}
          </div>
        )}

        {/* Ranking list */}
        <div className="divide-y divide-gray-100 dark:divide-gray-800">
          {currentList && currentList.length > 0 ? (
            currentList.map((story, i) => (
              <RankItem key={story._id} story={story} rank={i} isDark={isDark} />
            ))
          ) : (
            <p className={`text-sm text-center py-6 ${textMuted}`}>
              {activeSection === 'rating' ? 'Chưa có đánh giá nào' : 'Không có dữ liệu'}
            </p>
          )}
        </div>
      </div>
    </aside>
  );
}