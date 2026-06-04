import { Link } from 'react-router-dom';
import { FiBookOpen, FiEye } from 'react-icons/fi';
import { useTheme } from '../context/ThemeContext';

function formatViews(num) {
  if (!num && num !== 0) return '0';
  if (num >= 1000000) return (num / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
  if (num >= 1000) return (num / 1000).toFixed(1).replace(/\.0$/, '') + 'K';
  return num.toString();
}

/** Horizontal card: thumbnail left + info right (matches reference design) */
function StoryRowCard({ story, isDark }) {
  if (!story) return null;

  const isFull = story.status === 'completed';
  const catNames = (story.categories || []).slice(0, 2).map(c => c.name || c).join(', ');
  const hasRating = story.rating && story.rating > 0;
  const fullStars = hasRating ? Math.floor(story.rating) : 0;
  const hasHalf = hasRating ? (story.rating - fullStars >= 0.3) : false;
  const starEmpty = isDark ? 'text-gray-600' : 'text-gray-300';

  const cardBg = isDark ? 'bg-[#1e2235] hover:bg-[#252a40]' : 'bg-white hover:bg-gray-50';
  const titleClass = isDark ? 'text-white' : 'text-gray-900';
  const textSub = isDark ? 'text-gray-400' : 'text-gray-500';
  const textMuted = isDark ? 'text-gray-500' : 'text-gray-400';
  const coverBg = isDark ? 'bg-[#2a2d3a]' : 'bg-gray-200';
  const iconClass = isDark ? 'text-gray-500' : 'text-gray-400';

  return (
    <Link to={`/truyen/${story.slug}`} className={`group flex gap-3 p-3 rounded-lg transition-colors ${cardBg}`}>
      {/* Thumbnail */}
      <div className={`w-[90px] h-[120px] shrink-0 rounded-md overflow-hidden ${coverBg} relative`}>
        {story.coverImage ? (
          <img
            src={story.coverImage}
            alt={story.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
            onError={(e) => { e.target.onerror = null; e.target.style.display = 'none'; const fb = e.target.parentElement.querySelector('.cover-fallback'); if (fb) fb.style.display = 'flex'; }}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <FiBookOpen size={24} className={iconClass} />
          </div>
        )}
        {story.coverImage && (
          <div className="cover-fallback w-full h-full items-center justify-center" style={{ display: 'none' }}>
            <FiBookOpen size={24} className={iconClass} />
          </div>
        )}
        {isFull && (
          <span className="absolute top-1 left-1 px-1.5 py-0.5 bg-amber-500 text-white text-[9px] font-bold rounded">Full</span>
        )}
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
        <div>
          {/* Title — single line, truncate */}
          <h4 className={`font-bold text-sm leading-snug truncate ${titleClass}`}>
            {story.title}
          </h4>

          {/* Rating */}
          <div className="flex items-center gap-1 mt-1">
            <span className={`text-xs font-medium ${hasRating ? 'text-yellow-500' : textMuted}`}>
              {hasRating ? story.rating.toFixed(1) : '0.0'}
            </span>
            <div className="flex">
              {[1, 2, 3, 4, 5].map((star) => (
                <span
                  key={star}
                  className={`text-xs ${
                    star <= fullStars ? 'text-yellow-400' :
                    star === fullStars + 1 && hasHalf ? 'text-yellow-400' :
                    starEmpty
                  }`}
                >★</span>
              ))}
            </div>
          </div>

          {/* Views */}
          <div className={`flex items-center gap-1 mt-1 text-xs ${textSub}`}>
            <FiEye size={11} className="shrink-0" />
            <span>Lượt đọc: {formatViews(story.views || story.totalViews || 0)}</span>
          </div>

          {/* Categories */}
          {catNames && (
            <div className={`flex items-center gap-1 mt-1 text-xs ${textMuted}`}>
              <FiBookOpen size={10} className="shrink-0" />
              <span className="truncate">{catNames}</span>
            </div>
          )}
        </div>

        {/* Bottom: Full badge + Chapter button */}
        <div className="flex items-center gap-2 mt-1.5">
          {isFull && (
            <span className="px-2 py-0.5 bg-amber-500 text-white text-[10px] font-bold rounded">Full</span>
          )}
          <span className="px-2 py-0.5 bg-emerald-600 text-white text-[10px] font-medium rounded hover:bg-emerald-500 transition-colors">
            Chương {story.chapterCount || 0}
          </span>
        </div>
      </div>
    </Link>
  );
}

/** Featured large card on the left side */
function FeaturedCard({ story, isDark }) {
  if (!story) return null;

  const isFull = story.status === 'completed';
  const catNames = (story.categories || []).slice(0, 3).map(c => c.name || c).join(', ');
  const hasRating = story.rating && story.rating > 0;
  const fullStars = hasRating ? Math.floor(story.rating) : 0;
  const hasHalf = hasRating ? (story.rating - fullStars >= 0.3) : false;

  return (
    <Link to={`/truyen/${story.slug}`} className="group block relative h-full rounded-xl overflow-hidden">
      {/* Cover as background */}
      <div className="absolute inset-0">
        {story.coverImage ? (
          <img
            src={story.coverImage}
            alt={story.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            loading="lazy"
            onError={(e) => { e.target.onerror = null; e.target.style.display = 'none'; }}
          />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/50 to-black/10" />
      </div>

      {isFull && (
        <span className="absolute top-3 left-3 z-10 px-2 py-0.5 bg-amber-500 text-white text-[10px] font-bold rounded">Full</span>
      )}

      <div className="absolute inset-0 flex flex-col justify-end p-4 z-10">
        <h3 className="text-white font-bold text-base sm:text-lg leading-snug line-clamp-2 mb-1.5 drop-shadow-lg">
          {story.title}
        </h3>

        {/* Rating */}
        <div className="flex items-center gap-1 mb-1">
          <span className={`text-xs font-medium ${hasRating ? 'text-yellow-500' : 'text-gray-400'}`}>
            {hasRating ? story.rating.toFixed(1) : '0.0'}
          </span>
          {[1, 2, 3, 4, 5].map((star) => (
            <span
              key={star}
              className={`text-sm ${
                star <= fullStars ? 'text-yellow-400' :
                star === fullStars + 1 && hasHalf ? 'text-yellow-400' :
                'text-gray-500'
              }`}
            >★</span>
          ))}
        </div>

        {/* Views */}
        <div className="flex items-center gap-1.5 text-gray-300 text-xs mb-1">
          <FiEye size={11} />
          <span>Lượt đọc: {formatViews(story.views || story.totalViews || 0)}</span>
        </div>

        {/* Categories */}
        {catNames && (
          <div className="flex items-center gap-1.5 text-gray-400 text-xs mb-1.5">
            <FiBookOpen size={10} />
            <span className="line-clamp-1">{catNames}</span>
          </div>
        )}

        {/* Chapter button */}
        <span className="inline-block self-start px-2.5 py-1 bg-emerald-600 text-white text-[11px] font-medium rounded hover:bg-emerald-500 transition-colors">
          Chương {story.chapterCount || 0}
        </span>
      </div>
    </Link>
  );
}

/**
 * ThinhHanhSection — Thịnh hành layout (reference design)
 * Left: 1 large featured card | Right: 2 rows × 3 horizontal cards
 */
export default function ThinhHanhSection({ stories = [], isDark }) {
  if (!stories || stories.length === 0) return null;

  const featured = stories[0];
  const gridStories = stories.slice(1);

  // 2 rows × 3 cards
  const row1 = gridStories.slice(0, 3);
  const row2 = gridStories.slice(3, 6);

  const sectionBg = isDark ? 'bg-[#1a1d2e]' : 'bg-white';
  const borderColor = isDark ? 'border-gray-800' : 'border-gray-100';

  return (
    <section className={`${sectionBg} rounded-xl shadow-sm overflow-hidden`}>
      {/* Section header */}
      <div className={`flex items-center justify-between px-5 py-3.5 border-b ${borderColor}`}>
        <h2 className={`text-lg sm:text-xl font-bold flex items-center gap-2 ${isDark ? 'text-white' : 'text-gray-900'}`}>
          ★ TRUYỆN NỔI BẬT
        </h2>
        <Link
          to="/danh-sach?sort=views"
          className={`text-sm font-medium ${isDark ? 'text-primary-400 hover:text-primary-300' : 'text-primary-500 hover:text-primary-600'} transition-colors`}
        >
          Xem tất cả →
        </Link>
      </div>

      {/* Body: Featured left + 2 rows × 3 horizontal cards right */}
      <div className="p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row gap-4">
          {/* Left: Featured card */}
          <div className="w-full lg:w-[220px] xl:w-[240px] shrink-0">
            <div className="h-[320px] sm:h-[340px] lg:h-full lg:min-h-[340px]">
              <FeaturedCard story={featured} isDark={isDark} />
            </div>
          </div>

          {/* Right: 2 rows × 3 horizontal cards */}
          <div className="flex-1 min-w-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
              {row1.map((story) => (
                <StoryRowCard key={story._id} story={story} isDark={isDark} />
              ))}
            </div>

            {row2.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2 mt-2">
                {row2.map((story) => (
                  <StoryRowCard key={story._id} story={story} isDark={isDark} />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}