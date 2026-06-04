import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiChevronLeft, FiChevronRight, FiPlay } from 'react-icons/fi';
import { useTheme } from '../context/ThemeContext';

export default function HeroBanner({ stories }) {
  const [current, setCurrent] = useState(0);
  const timerRef = useRef(null);
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const startTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setCurrent((prev) => (prev + 1) % stories.length);
    }, 6000);
  };

  useEffect(() => {
    if (stories.length > 1) startTimer();
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [stories.length]);

  if (!stories || stories.length === 0) return null;

  const story = stories[current];

  const goTo = (index) => {
    setCurrent(index);
    startTimer();
  };

  const prev = () => {
    setCurrent((c) => (c - 1 + stories.length) % stories.length);
    startTimer();
  };

  const next = () => {
    setCurrent((c) => (c + 1) % stories.length);
    startTimer();
  };

  return (
    <div className="relative overflow-hidden h-[320px] sm:h-[420px] md:h-[520px]">
      {/* Background image */}
      {story.coverImage ? (
        <img
          src={story.coverImage}
          alt={story.title}
          className="w-full h-full object-cover transition-opacity duration-700"
        />
      ) : (
        <div className={`w-full h-full ${isDark ? 'bg-gradient-to-br from-[#2a2d3a] via-primary-900/30 to-[#1a1d29]' : 'bg-gradient-to-br from-primary-100 via-primary-50 to-white'}`} />
      )}

      {/* Overlay gradients — different for light/dark */}
      {isDark ? (
        <>
          <div className="absolute inset-0 bg-gradient-to-t from-[#1a1d29] via-[#1a1d29]/60 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#1a1d29]/80 via-[#1a1d29]/30 to-transparent" />
        </>
      ) : (
        <>
          <div className="absolute inset-0 bg-gradient-to-t from-white via-white/60 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-r from-white/90 via-white/40 to-transparent" />
        </>
      )}

      {/* Content */}
      <div className="absolute inset-0 flex items-end pb-14 px-6 sm:px-12 lg:px-20">
        <div className="max-w-7xl mx-auto w-full">
          <div className="max-w-xl">
            <span className="inline-block px-3 py-1 bg-primary-500 text-white text-xs font-semibold rounded-full mb-3">
              🔥 Đề cử
            </span>
            <h2 className={`text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-bold mb-3 line-clamp-2 drop-shadow-lg ${isDark ? 'text-white' : 'text-gray-900'}`}>
              <Link to={`/truyen/${story.slug}`} className="hover:text-primary-500 transition-colors">
                {story.title}
              </Link>
            </h2>
            <p className={`mb-2 text-sm sm:text-base ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>{story.author}</p>
            {story.description && (
              <p className={`text-sm line-clamp-2 hidden sm:block max-w-lg ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>{story.description}</p>
            )}
            <div className="flex items-center gap-4 mt-5">
              <Link to={`/truyen/${story.slug}`} className="inline-flex items-center gap-2 justify-center px-7 py-3 bg-primary-500 text-white font-semibold rounded-lg hover:bg-primary-600 transition-colors text-sm shadow-lg shadow-primary-500/30">
                <FiPlay size={16} /> Đọc ngay
              </Link>
              {story.chapterCount > 0 && (
                <span className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>{story.chapterCount} chương</span>
              )}
              {story.status === 'completed' && (
                <span className="text-xs px-2 py-0.5 bg-green-500/20 text-green-500 rounded-full font-medium">Hoàn thành</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Navigation arrows */}
      {stories.length > 1 && (
        <>
          <button onClick={prev} className={`absolute left-4 top-1/2 -translate-y-1/2 w-12 h-20 flex items-center justify-center rounded transition-colors ${isDark ? 'bg-black/40 text-white hover:bg-primary-500' : 'bg-white/60 text-gray-700 hover:bg-primary-500 hover:text-white'}`}>
            <FiChevronLeft size={24} />
          </button>
          <button onClick={next} className={`absolute right-4 top-1/2 -translate-y-1/2 w-12 h-20 flex items-center justify-center rounded transition-colors ${isDark ? 'bg-black/40 text-white hover:bg-primary-500' : 'bg-white/60 text-gray-700 hover:bg-primary-500 hover:text-white'}`}>
            <FiChevronRight size={24} />
          </button>
        </>
      )}

      {/* Dots */}
      {stories.length > 1 && (
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 flex gap-2">
          {stories.map((_, i) => (
            <button
              key={i}
              onClick={() => goTo(i)}
              className={`h-2 rounded-full transition-all ${
                i === current ? 'bg-primary-500 w-6' : `${isDark ? 'bg-gray-500' : 'bg-gray-400'} w-2`
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}