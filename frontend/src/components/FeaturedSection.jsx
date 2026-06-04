import { Link } from 'react-router-dom';
import { FiBookOpen, FiClock, FiStar } from 'react-icons/fi';

function timeAgo(dateString) {
  const now = new Date();
  const date = new Date(dateString);
  const diffMs = now - date;
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return 'vừa xong';
  if (diffMins < 60) return `${diffMins} phút trước`;
  if (diffHours < 24) return `${diffHours} giờ trước`;
  if (diffDays < 7) return `${diffDays} ngày trước`;
  return date.toLocaleDateString('vi-VN');
}

/**
 * RecentlyUpdatedList - Full-width recently updated stories list
 * Used on homepage inside the two-column grid (right side)
 */
export default function RecentlyUpdatedList({ stories = [], isDark }) {
  if (!stories || stories.length === 0) return null;

  const bgCard = isDark ? 'bg-[#1a1d2e]' : 'bg-white';
  const border = isDark ? 'border-gray-800' : 'border-gray-100';
  const textMuted = isDark ? 'text-gray-500' : 'text-gray-400';
  const hoverBg = isDark ? 'hover:bg-[#2a2d3a]' : 'hover:bg-gray-50';

  return (
    <div className={`${bgCard} rounded-xl shadow-sm h-full`}>
      <div className={`divide-y ${border}`}>
        {stories.map((story) => {
          const lc = story.latestChapter;
          // Deduplicate categories
          const seenCats = new Set();
          const catNames = (story.categories || []).filter(c => {
            const name = c.name || c;
            if (seenCats.has(name)) return false;
            seenCats.add(name);
            return true;
          }).slice(0, 2).map(c => c.name || c).join(' · ');
          const isFull = story.status === 'completed';

          return (
            <div key={story._id} className={`flex items-center gap-3 sm:gap-4 py-3 px-3 sm:px-4 ${hoverBg} transition-colors first:rounded-t-xl last:rounded-b-xl`}>
              <Link to={`/truyen/${story.slug}`} className="shrink-0">
                <div className={`w-11 h-14 sm:w-12 sm:h-16 rounded overflow-hidden ${isDark ? 'bg-[#2a2d3a]' : 'bg-gray-200'} relative`}>
                  {story.coverImage ? (
                    <img src={story.coverImage} alt={story.title} className="w-full h-full object-cover" loading="lazy" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <FiBookOpen size={14} className={textMuted} />
                    </div>
                  )}
                  {isFull && (
                    <span className="absolute top-0 left-0 px-1 py-0.5 bg-green-500 text-white text-[7px] font-bold">FULL</span>
                  )}
                </div>
              </Link>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <Link to={`/truyen/${story.slug}`} className={`font-medium text-sm sm:text-[15px] truncate ${isDark ? 'text-white hover:text-primary-400' : 'text-gray-900 hover:text-primary-500'} transition-colors`}>
                    {story.title}
                  </Link>
                </div>
                <div className={`flex items-center gap-2 mt-0.5 text-xs ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                  {catNames && <span>{catNames}</span>}
                  {catNames && <span className={textMuted}>·</span>}
                  <span>{story.chapterCount} chương</span>
                </div>
                {lc && (
                  <Link
                    to={`/truyen/${story.slug}/${lc.slug}`}
                    className={`text-xs mt-0.5 block truncate ${isDark ? 'text-primary-400 hover:text-primary-300' : 'text-primary-500 hover:text-primary-600'} transition-colors`}
                  >
                    ↳ {lc.title}
                  </Link>
                )}
              </div>

              <div className={`shrink-0 text-[11px] ${textMuted} hidden sm:block whitespace-nowrap`}>
                <div className="flex items-center gap-1">
                  <FiClock size={11} />
                  <span>{timeAgo(story.updatedAt)}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}