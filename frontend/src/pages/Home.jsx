import { useState, useEffect, useRef } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { FiChevronLeft, FiChevronRight, FiBookOpen, FiClock } from 'react-icons/fi';
import { storiesAPI, categoriesAPI } from '../services/api';
import HeroBanner from '../components/HeroBanner';
import StoryCard from '../components/StoryCard';
import FeaturedSection from '../components/FeaturedSection';
import HomeRankingSection from '../components/HomeRankingSection';
import RankingSidebar from '../components/RankingSidebar';
import ThinhHanhSection from '../components/ThinhHanhSection';
import { LoadingSpinner } from '../components/Loading';
import { useTheme } from '../context/ThemeContext';

function SectionRow({ title, icon, stories, viewAllLink, isDark }) {
  const scrollRef = useRef(null);

  const scroll = (dir) => {
    if (scrollRef.current) {
      const amount = 280 * 3;
      scrollRef.current.scrollBy({ left: dir === 'left' ? -amount : amount, behavior: 'smooth' });
    }
  };

  if (!stories || stories.length === 0) return null;

  return (
    <section className="mb-10">
      <div className="flex items-center justify-between mb-4">
        <h2 className={`text-xl sm:text-2xl font-semibold flex items-center gap-2 ${isDark ? 'text-white' : 'text-gray-900'}`}>
          {icon} {title}
        </h2>
        <div className="flex items-center gap-2">
          {viewAllLink && (
            <Link to={viewAllLink} className={`text-sm ${isDark ? 'text-gray-400 hover:text-primary-400' : 'text-gray-500 hover:text-primary-500'} transition-colors`}>
              Xem tất cả →
            </Link>
          )}
          {stories.length > 6 && (
            <div className="hidden sm:flex gap-1">
              <button onClick={() => scroll('left')} className={`p-1.5 rounded-lg ${isDark ? 'hover:bg-[#2a2d3a] text-gray-400' : 'hover:bg-gray-200 text-gray-500'} transition-colors`}>
                <FiChevronLeft size={18} />
              </button>
              <button onClick={() => scroll('right')} className={`p-1.5 rounded-lg ${isDark ? 'hover:bg-[#2a2d3a] text-gray-400' : 'hover:bg-gray-200 text-gray-500'} transition-colors`}>
                <FiChevronRight size={18} />
              </button>
            </div>
          )}
        </div>
      </div>
      <div ref={scrollRef} className="flex gap-5 overflow-x-auto hide-scrollbar pb-2">
        {stories.map((story) => (
          <div key={story._id} className="shrink-0 w-[140px] sm:w-[150px] md:w-[160px]">
            <StoryCard story={story} />
          </div>
        ))}
      </div>
    </section>
  );
}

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

function RecentlyUpdatedList({ stories, isDark }) {
  if (!stories || stories.length === 0) return null;

  const rowBg = isDark ? 'hover:bg-[#2a2d3a]' : 'hover:bg-gray-50';
  const border = isDark ? 'border-gray-800' : 'border-gray-100';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textSub = isDark ? 'text-gray-400' : 'text-gray-500';
  const textMuted = isDark ? 'text-gray-500' : 'text-gray-400';

  return (
    <div className={`divide-y ${border}`}>
      {stories.map((story) => {
        const lc = story.latestChapter;
        const catNames = (story.categories || []).slice(0, 2).map(c => c.name || c).join(' · ');
        const isFull = story.status === 'completed';

        return (
          <div key={story._id} className={`flex items-center gap-3 sm:gap-4 py-3 px-2 ${rowBg} transition-colors`}>
            {/* Cover */}
            <Link to={`/truyen/${story.slug}`} className="shrink-0">
              <div className={`w-12 h-16 sm:w-14 sm:h-[72px] rounded overflow-hidden ${isDark ? 'bg-[#2a2d3a]' : 'bg-gray-200'} relative`}>
                {story.coverImage ? (
                  <img src={story.coverImage} alt={story.title} className="w-full h-full object-cover" loading="lazy" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <FiBookOpen size={18} className={textMuted} />
                  </div>
                )}
                {isFull && (
                  <span className="absolute top-0 left-0 px-1 py-0.5 bg-green-500 text-white text-[8px] font-bold">FULL</span>
                )}
              </div>
            </Link>

            {/* Info */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <Link to={`/truyen/${story.slug}`} className={`font-medium text-sm sm:text-base truncate ${isDark ? 'text-white hover:text-primary-400' : 'text-gray-900 hover:text-primary-500'} transition-colors`}>
                  {story.title}
                </Link>
              </div>
              <div className={`flex items-center gap-2 mt-0.5 text-xs ${textSub}`}>
                {catNames && <span>{catNames}</span>}
                {catNames && <span className={textMuted}>·</span>}
                <span>{story.chapterCount} chương</span>
              </div>
              {lc && (
                <Link
                  to={`/truyen/${story.slug}/${lc.slug}`}
                  className={`text-xs mt-1 block truncate ${isDark ? 'text-primary-400 hover:text-primary-300' : 'text-primary-500 hover:text-primary-600'} transition-colors`}
                >
                  ↳ {lc.title}
                </Link>
              )}
            </div>

            {/* Time */}
            <div className={`shrink-0 text-xs ${textMuted} hidden sm:block whitespace-nowrap`}>
              <div className="flex items-center gap-1">
                <FiClock size={12} />
                <span>{timeAgo(story.updatedAt)}</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function Home() {
  const [bannerStories, setBannerStories] = useState([]);
  const [sections, setSections] = useState({});
  const [recentlyUpdated, setRecentlyUpdated] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  useEffect(() => {
    async function loadHome() {
      try {
        const [
          bannerRes,
          thinhHanhRes,
          xuyenKhongRes,
          hoanThanhRes,
          ngonTinhRes,
          khoaHuyenRes,
          moiCapNhatRes,
          recentRes,
          catRes,
        ] = await Promise.all([
          storiesAPI.getByTag('noi-bat', 5),
          storiesAPI.getByTag('thinh-hanh', 7),
          storiesAPI.getByCategory('xuyen-khong', 20),
          storiesAPI.getByTag('hoan-thanh', 20),
          storiesAPI.getByCategory('ngon-tinh', 20),
          storiesAPI.getByCategory('khoa-huyen', 20),
          storiesAPI.getRecentlyUpdated(20),
          storiesAPI.getRecentlyUpdated(20),
          categoriesAPI.getAll(),
        ]);

        setBannerStories(bannerRes.data.data || []);
        setSections({
          noiBat: bannerRes.data.data || [],
          thinhHanh: thinhHanhRes.data.data || [],
          xuyenKhong: xuyenKhongRes.data.data || [],
          hoanThanh: hoanThanhRes.data.data || [],
          ngonTinh: ngonTinhRes.data.data || [],
          khoaHuyen: khoaHuyenRes.data.data || [],
          moiCapNhat: moiCapNhatRes.data.data || [],
        });
        setRecentlyUpdated(recentRes.data.data || []);
        setCategories(catRes.data.data || []);
      } catch (e) {
        console.error('Failed to load home:', e);
      } finally {
        setLoading(false);
      }
    }
    loadHome();
  }, []);

  if (loading) return <LoadingSpinner />;

  const sectionBg = isDark ? '' : 'bg-white rounded-xl shadow-sm p-6 mb-8';

  return (
    <div>
      <Helmet>
        <title>mtruyenhay - Đọc Truyện Online Miễn Phí</title>
        <meta name="description" content="mtruyenhay - Yêu truyện hay. Đọc truyện online miễn phí, truyện full, truyện hay nhất. Cập nhật nhanh, chất lượng cao." />
        <meta property="og:title" content="mtruyenhay - Đọc Truyện Online Miễn Phí" />
        <meta property="og:description" content="Đọc truyện online miễn phí, truyện full, truyện hay nhất. Hơn 4000 truyện, 380000 chương." />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://mtruyenhay.com" />
        <meta property="og:site_name" content="mtruyenhay" />
        <link rel="canonical" href="https://mtruyenhay.com" />
        <script type="application/ld+json">{JSON.stringify({
          "@context": "https://schema.org",
          "@type": "WebSite",
          "name": "mtruyenhay",
          "url": "https://mtruyenhay.com",
          "description": "Đọc truyện online miễn phí, truyện full, truyện hay nhất",
          "potentialAction": {
            "@type": "SearchAction",
            "target": "https://mtruyenhay.com/tim-kiem?q={search_term_string}",
            "query-input": "required name=search_term_string"
          }
        })}</script>
      </Helmet>

      {/* SEO h1 */}
      <h1 className="sr-only">Đọc truyện online miễn phí - mtruyenhay</h1>

      {/* Hero Banner */}
      {bannerStories.length > 0 && <HeroBanner stories={bannerStories} />}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Thịnh hành — featured layout with big card + 2-row grid */}
        {sections.thinhHanh?.length > 0 && (
          <ThinhHanhSection stories={sections.thinhHanh} isDark={isDark} />
        )}

        {/* Xuyên Không */}
        {sections.xuyenKhong?.length > 0 && (
          <div className={sectionBg}>
            <SectionRow title="Xuyên Không" icon="🌀" stories={sections.xuyenKhong} isDark={isDark} viewAllLink="/the-loai/xuyen-khong" />
          </div>
        )}

        {/* Hoàn thành */}
        {sections.hoanThanh?.length > 0 && (
          <div className={sectionBg}>
            <SectionRow title="Hoàn thành" icon="✅" stories={sections.hoanThanh} isDark={isDark} viewAllLink="/danh-sach?status=completed" />
          </div>
        )}

        {/* Ngôn Tình */}
        {sections.ngonTinh?.length > 0 && (
          <div className={sectionBg}>
            <SectionRow title="Ngôn Tình" icon="💕" stories={sections.ngonTinh} isDark={isDark} viewAllLink="/the-loai/ngon-tinh" />
          </div>
        )}

        {/* Khoa Huyễn */}
        {sections.khoaHuyen?.length > 0 && (
          <div className={sectionBg}>
            <SectionRow title="Khoa Huyễn" icon="🔬" stories={sections.khoaHuyen} isDark={isDark} viewAllLink="/the-loai/khoa-huyen" />
          </div>
        )}

        {/* Truyện mới cập nhật + Ranking - Two column layout */}
        {recentlyUpdated.length > 0 && (
          <div className={sectionBg}>
            <section className="mb-10">
              <div className="flex items-center justify-between mb-4">
                <h2 className={`text-xl sm:text-2xl font-semibold flex items-center gap-2 ${isDark ? 'text-white' : 'text-gray-900'}`}>
                  🆕 Truyện mới cập nhật
                </h2>
                <Link to="/danh-sach?sort=updated" className={`text-sm ${isDark ? 'text-gray-400 hover:text-primary-400' : 'text-gray-500 hover:text-primary-500'} transition-colors`}>
                  Xem tất cả →
                </Link>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Right: Recently updated list */}
                <div className="lg:col-span-7">
                  <FeaturedSection
                    stories={recentlyUpdated}
                    isDark={isDark}
                  />
                </div>
                {/* Left: Ranking */}
                <div className="lg:col-span-5">
                  <HomeRankingSection isDark={isDark} />
                </div>
              </div>
            </section>
          </div>
        )}

        {/* Categories row */}
        {categories.length > 0 && (
          <div className={sectionBg}>
            <h2 className={`text-xl sm:text-2xl font-semibold mb-4 ${isDark ? 'text-white' : 'text-gray-900'}`}>📚 Thể loại</h2>
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <Link
                  key={cat._id}
                  to={`/the-loai/${cat.slug}`}
                  className={`px-4 py-2 rounded-full text-sm transition-colors ${
                    isDark
                      ? 'bg-[#2a2d3a] text-gray-400 hover:bg-primary-500 hover:text-white'
                      : 'bg-gray-100 text-gray-600 hover:bg-primary-500 hover:text-white'
                  }`}
                >
                  {cat.name}
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}