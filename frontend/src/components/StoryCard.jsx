import { Link } from 'react-router-dom';
import { FiBookOpen, FiEye } from 'react-icons/fi';
import { useTheme } from '../context/ThemeContext';

export default function StoryCard({ story, size = 'normal' }) {
  if (!story) return null;

  const isSmall = size === 'small';
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const hasRealRating = story.rating && story.rating > 0;
  const displayRating = hasRealRating ? story.rating : null;
  const isFull = story.status === 'completed';
  const fullStars = displayRating ? Math.floor(displayRating) : 0;
  const hasHalf = displayRating ? (displayRating - fullStars >= 0.3) : false;

  const formatViews = (num) => {
    if (!num && num !== 0) return '0';
    if (num >= 1000000) return (num / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
    if (num >= 1000) return (num / 1000).toFixed(1).replace(/\.0$/, '') + 'K';
    return num.toString();
  };

  const titleClass = isDark ? 'text-white group-hover:text-primary-400' : 'text-gray-900 group-hover:text-primary-500';
  const coverBg = isDark ? 'bg-[#2a2d3a]' : 'bg-gray-200';
  const iconClass = isDark ? 'text-gray-600' : 'text-gray-400';
  const genreClass = isDark ? 'text-gray-500' : 'text-gray-400';
  const ratingMuted = isDark ? 'text-gray-400' : 'text-gray-500';
  const starEmpty = isDark ? 'text-gray-600' : 'text-gray-300';

  return (
    <Link
      to={`/truyen/${story.slug}`}
      className={`group block ${isSmall ? 'flex gap-3' : ''}`}
    >
      {/* Cover image */}
      <div className={`${isSmall ? 'w-16 shrink-0' : 'aspect-[3/4]'} overflow-hidden ${coverBg} rounded relative`}>
        {story.coverImage ? (
          <img
            src={story.coverImage}
            alt={story.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
            onError={(e) => { e.target.onerror = null; e.target.src = ''; e.target.style.display = 'none'; const fallback = e.target.parentElement.querySelector('.cover-fallback'); if (fallback) fallback.style.display = 'flex'; }}
          />
        ) : null}
        {(!story.coverImage) && (
          <div className={`w-full h-full flex items-center justify-center ${isSmall ? 'p-2' : 'p-4'}`}>
            <FiBookOpen size={isSmall ? 20 : 32} className={iconClass} />
          </div>
        )}
        {story.coverImage && (
          <div className={`cover-fallback w-full h-full items-center justify-center ${isSmall ? 'p-2' : 'p-4'}`} style={{ display: 'none' }}>
            <FiBookOpen size={isSmall ? 20 : 32} className={iconClass} />
          </div>
        )}
        {isFull && (
          <span className="absolute top-0 left-0 px-2 py-0.5 bg-green-500 text-white text-[10px] font-bold tracking-wide">
            FULL
          </span>
        )}
      </div>

      {/* Info */}
      {!isSmall && (
        <div className="pt-2.5">
          <h3 className={`font-medium ${titleClass} transition-colors line-clamp-2 text-sm leading-snug`}>
            {story.title}
          </h3>
          {story.categories && story.categories.length > 0 && (
            <p className={`text-[12px] mt-1 ${genreClass}`}>
              {story.categories.slice(0, 2).map((cat) => cat.name || cat).join(' · ')}
            </p>
          )}
          {/* Chapter count & views */}
          <div className={`flex items-center gap-2 mt-1 text-[11px] ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
            <span className="flex items-center gap-0.5"><FiBookOpen size={9} /> {story.chapterCount || 0} chương</span>
            <span className="flex items-center gap-0.5"><FiEye size={9} /> {formatViews(story.views || story.totalViews || 0)}</span>
          </div>
          {displayRating ? (
            <div className="flex items-center gap-1 mt-1.5">
              <div className="flex">
                {[1, 2, 3, 4, 5].map((star) => (
                  <span
                    key={star}
                    className={`text-xs ${
                      star <= fullStars
                        ? 'text-yellow-400'
                        : star === fullStars + 1 && hasHalf
                        ? 'text-yellow-400'
                        : starEmpty
                    }`}
                  >
                    ★
                  </span>
                ))}
              </div>
              <span className={`text-[12px] ${ratingMuted}`}>{displayRating.toFixed(1)}</span>
            </div>
          ) : null}
        </div>
      )}

      {isSmall && (
        <div className="flex-1 py-1 pr-2">
          <h3 className={`font-medium ${titleClass} transition-colors line-clamp-2 text-sm`}>
            {story.title}
          </h3>
          <p className={`text-xs mt-1 ${genreClass}`}>{story.author}</p>
          <div className={`flex items-center gap-2 mt-0.5 text-[11px] ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
            <span className="flex items-center gap-0.5"><FiBookOpen size={9} /> {story.chapterCount || 0}</span>
            <span className="flex items-center gap-0.5"><FiEye size={9} /> {formatViews(story.views || story.totalViews || 0)}</span>
          </div>
        </div>
      )}
    </Link>
  );
}