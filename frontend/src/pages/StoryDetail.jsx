import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { FiEye, FiHeart, FiBookOpen, FiClock, FiBookmark, FiPlay, FiCheck } from 'react-icons/fi';
import { storiesAPI, chaptersAPI, userAPI, purchasesAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import StoryCard from '../components/StoryCard';
import PurchaseModal from '../components/PurchaseModal';
import { LoadingSpinner, ErrorMessage } from '../components/Loading';

export default function StoryDetail() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [story, setStory] = useState(null);
  const [chapters, setChapters] = useState([]);
  const [isFollowed, setIsFollowed] = useState(false);
  const [followLoading, setFollowLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [chapterPage, setChapterPage] = useState(1);
  const [activeTab, setActiveTab] = useState('chapters');
  const [showPurchaseModal, setShowPurchaseModal] = useState(false);
  const [hasPurchased, setHasPurchased] = useState(false);
  const [enablePurchases, setEnablePurchases] = useState(true);
  const CHAPTERS_PER_PAGE = 50;

  const Pagination = ({ page, totalPages, setPage, className = '' }) => {
    if (totalPages <= 1) return null;
    return (
      <div className={`flex items-center justify-center gap-1 flex-wrap ${className}`}>
        {page > 3 && (
          <>
            <button onClick={() => setPage(1)} className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${btnBg} ${textMuted} ${hoverBg}`}>1</button>
            {page > 4 && <span className={`px-1 ${textDim}`}>...</span>}
          </>
        )}
        {Array.from({ length: totalPages }, (_, i) => i + 1)
          .filter(p => {
            if (totalPages <= 9) return true;
            if (p === 1 || p === totalPages) return false;
            return Math.abs(p - page) <= 3;
          })
          .map(p => (
            <button key={p} onClick={() => setPage(p)}
              className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${
                page === p ? 'bg-primary-500 text-white' : `${btnBg} ${textMuted} ${hoverBg}`
              }`}>
              {p}
            </button>
          ))}
        {page < totalPages - 2 && (
          <>
            {page < totalPages - 4 && <span className={`px-1 ${textDim}`}>...</span>}
            <button onClick={() => setPage(totalPages)} className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${btnBg} ${textMuted} ${hoverBg}`}>{totalPages}</button>
          </>
        )}
        {totalPages > 9 && (
          <div className="flex items-center gap-1 ml-2">
            <span className={`text-xs ${textDim}`}>Đến trang</span>
            <input type="number" min={1} max={totalPages}
              className={`w-16 px-2 py-1 rounded text-sm text-center ${isDark ? 'bg-[#1a1d29] text-white border border-gray-700' : 'bg-white text-gray-900 border border-gray-300'} focus:outline-none focus:ring-1 focus:ring-primary-500`}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const val = parseInt(e.target.value);
                  if (val >= 1 && val <= totalPages) setPage(val);
                  e.target.value = '';
                }
              }}
              placeholder={`${page}`}
            />
          </div>
        )}
      </div>
    );
  };

  // Theme-aware classes
  const cardBg = isDark ? 'bg-[#2a2d3a]' : 'bg-white shadow';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textSub = isDark ? 'text-gray-200' : 'text-gray-700';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';
  const textDim = isDark ? 'text-gray-500' : 'text-gray-400';
  const coverBg = isDark ? 'bg-[#2a2d3a]' : 'bg-gray-200';
  const overlayBg = isDark ? 'bg-[#1a1d29]/90' : 'bg-white/90';
  const border = isDark ? 'border-gray-700' : 'border-gray-200';
  const hoverBg = isDark ? 'hover:bg-[#3a3d4a]' : 'hover:bg-gray-100';
  const btnBg = isDark ? 'bg-[#2a2d3a]' : 'bg-gray-100';
  const btnBorder = isDark ? 'border-gray-700' : 'border-gray-300';
  const starEmpty = isDark ? 'text-gray-600' : 'text-gray-300';

  useEffect(() => {
    setLoading(true);
    setError(null);
    storiesAPI
      .getBySlug(slug)
      .then((res) => {
        const data = res.data.data;
        setStory(data);
        setChapters(data.chapters || []);
        setEnablePurchases(data.enablePurchases !== false);
      })
      .catch((err) => setError(err.response?.data?.message || 'Không thể tải truyện'))
      .finally(() => setLoading(false));
  }, [slug]);

  useEffect(() => {
    if (user && story) {
      userAPI.getFollows().then((res) => {
        const followed = (res.data.data || []).some((s) => s._id === story._id);
        setIsFollowed(followed);
      }).catch(() => {});
      // Check purchase status
      purchasesAPI.check(story._id).then((res) => {
        setHasPurchased(res.data.data.hasAccess);
      }).catch(() => {});
    }
  }, [user, story]);

  const handleFollow = async () => {
    if (!user) { navigate('/dang-nhap'); return; }
    if (!story) return;
    setFollowLoading(true);
    try {
      if (isFollowed) {
        await userAPI.unfollow(story._id);
        setIsFollowed(false);
      } else {
        await userAPI.follow(story._id);
        setIsFollowed(true);
      }
    } catch (err) {} finally { setFollowLoading(false); }
  };

  if (loading) return <LoadingSpinner />;
  if (error) return <ErrorMessage message={error} />;
  if (!story) return <ErrorMessage message="Không tìm thấy truyện" />;

  const totalPages = Math.ceil(chapters.length / CHAPTERS_PER_PAGE);
  const currentChapters = chapters.slice(
    (chapterPage - 1) * CHAPTERS_PER_PAGE,
    chapterPage * CHAPTERS_PER_PAGE
  );
  const firstChapter = chapters[0];
  const lastChapter = chapters[chapters.length - 1];
  const hasRealRating = story.rating && story.rating > 0;
  const displayRating = hasRealRating ? story.rating : null;
  const fullStars = displayRating ? Math.floor(displayRating) : 0;
  const hasHalf = displayRating ? (displayRating - fullStars >= 0.3) : false;

  // Clean and format description — split into readable paragraphs/lines
  const formatDescription = (raw) => {
    if (!raw) return [];
    let text = raw.replace(/^Giới\s*Thiệu[\s\n\r]+/i, '').trim();
    // Split sentences glued together: "con lợn.Tin tốt" → "con lợn.\nTin tốt"
    text = text.replace(/([.!?。])\s*(?=[A-ZÀ-ỲĐ])/g, '$1\n');
    // Split by "—" em dash
    text = text.replace(/\s*—\s*/g, '\n— ');
    // Split "Thể loại: ..." onto its own line if followed by content
    text = text.replace(/(Thể\s*loại[^\n]*?)(?=\n)/gi, '$1');
    // If "Thể loại" is NOT at start of its own line, split it
    text = text.replace(/([^\n])(Thể\s*loại)/gi, '$1\n$2');
    // Split on comma-separated tag lists after "Thể loại:"
    // Turn "Thể loại: A, B, C" into "Thể loại:" + "A, B, C"
    const lines = text.split(/\n+/).filter(l => l.trim());
    return lines;
  };

  const descLines = formatDescription(story.description);

  // Separate genre line from content lines
  const genreLine = descLines.find(l => /^Thể\s*loại/i.test(l.trim()));
  const genreTags = genreLine ? genreLine.replace(/^Thể\s*loại\s*:\s*/i, '').split(/[,\/]/).map(t => t.trim()).filter(Boolean) : [];
  const contentLines = descLines.filter(l => !/^Thể\s*loại/i.test(l.trim()));

  return (
    <div>
      <Helmet>
        <title>{story.title + ' - mtruyenhay'}</title>
        <meta name="description" content={descLines.join(' ').substring(0, 160)} />
        <meta property="og:title" content={story.title + ' - Đọc truyện online miễn phí'} />
        <meta property="og:description" content={descLines.join(' ').substring(0, 200)} />
        <meta property="og:type" content="article" />
        <meta property="og:url" content={`https://mtruyenhay.com/truyen/${story.slug}`} />
        {story.coverImage && <meta property="og:image" content={story.coverImage} />}
        <meta property="og:site_name" content="mtruyenhay" />
        <meta name="article:author" content={story.author} />
        <meta name="article:section" content={story.categories?.map(c => c.name).join(', ')} />
        <link rel="canonical" href={`https://mtruyenhay.com/truyen/${story.slug}`} />
        <script type="application/ld+json">{JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Book",
          "name": story.title,
          "author": { "@type": "Person", "name": story.author },
          "description": descLines.join(' ').substring(0, 300),
          "genre": story.categories?.map(c => c.name).join(', '),
          "bookFormat": "EBook",
          "inLanguage": "vi",
          "numberOfPages": story.chapterCount,
          "image": story.coverImage || '',
          "url": `https://mtruyenhay.com/truyen/${story.slug}`,
          "publisher": { "@type": "Organization", "name": "mtruyenhay", "url": "https://mtruyenhay.com" }
        })}</script>
      </Helmet>

      {/* Hero-style header with cover background */}
      <div className="relative">
        {story.coverImage && (
          <div className="absolute inset-0 overflow-hidden">
            <img src={story.coverImage} alt="" className="w-full h-full object-cover blur-2xl opacity-20 scale-110" />
            <div className={`absolute inset-0 ${overlayBg}`} />
          </div>
        )}

        <div className="relative max-w-7xl mx-auto px-4 sm:px-8 lg:px-14 py-8 sm:py-10">
          <div className="flex flex-col md:flex-row gap-6 md:gap-8">
            {/* Cover */}
            <div className="w-40 sm:w-52 shrink-0 mx-auto md:mx-0">
              <div className={`aspect-[3/4] rounded-lg overflow-hidden ${coverBg} relative shadow-2xl`}>
                {story.coverImage ? (
                  <img src={story.coverImage} alt={story.title} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <FiBookOpen size={48} className={isDark ? 'text-gray-600' : 'text-gray-400'} />
                  </div>
                )}
                {story.status === 'completed' && (
                  <span className="absolute top-0 left-0 px-2 py-0.5 bg-green-500 text-white text-[10px] font-bold tracking-wide">
                    FULL
                  </span>
                )}
              </div>
            </div>

            {/* Info */}
            <div className="flex-1 pt-2">
              <h1 className={`text-2xl sm:text-3xl md:text-4xl font-bold ${textMain} mb-3 drop-shadow-lg`}>
                {story.title}
              </h1>

              {/* Rating */}
              <div className="flex items-center gap-2 mb-3">
                {displayRating ? (
                  <>
                    <div className="flex">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <span key={star} className={`text-lg ${star <= fullStars ? 'text-yellow-400' : star === fullStars + 1 && hasHalf ? 'text-yellow-400' : starEmpty}`}>★</span>
                      ))}
                    </div>
                    <span className={`text-sm font-medium ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>{displayRating.toFixed(1)}</span>
                  </>
                ) : (
                  <span className={`text-sm ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>Chưa có đánh giá</span>
                )}
              </div>

              <p className={`${textMuted} text-sm mb-3`}>
                Tác giả: <span className={textSub}>{story.author}</span>
              </p>

              {/* Categories */}
              {story.categories && story.categories.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-3">
                  {story.categories.map((cat) => (
                    <Link key={cat._id} to={`/the-loai/${cat.slug}`}
                      className="text-xs sm:text-sm px-2 sm:px-3 py-1 rounded-full bg-primary-500/20 text-primary-400 hover:bg-primary-500/30 transition-colors">
                      {cat.name}
                    </Link>
                  ))}
                </div>
              )}

              {/* Stats */}
              <div className={`flex items-center flex-wrap gap-3 sm:gap-5 text-xs sm:text-sm ${textDim} mb-5`}>
                <span className="flex items-center gap-1"><FiEye size={14} /> {story.views?.toLocaleString()}</span>
                <span className="flex items-center gap-1"><FiHeart size={14} /> {story.follows?.toLocaleString()}</span>
                <span className="flex items-center gap-1"><FiClock size={14} /> {new Date(story.updatedAt).toLocaleDateString('vi-VN')}</span>
                {story.status === 'completed' ? (
                  <span className="px-2 py-0.5 bg-green-500/20 text-green-500 text-xs font-medium rounded">Hoàn thành</span>
                ) : (
                  <span className="px-2 py-0.5 bg-blue-500/20 text-blue-400 text-xs font-medium rounded">Đang ra</span>
                )}
              </div>

              {/* Action buttons */}
              <div className="flex flex-wrap gap-3 mb-4">
                {firstChapter && (
                  <Link to={`/truyen/${story.slug}/${firstChapter.slug || 'chuong-' + firstChapter.chapterNumber}`}
                    className="inline-flex items-center gap-2 px-5 sm:px-6 py-2.5 sm:py-3 bg-primary-500 text-white font-semibold rounded-lg hover:bg-primary-600 transition-colors text-sm shadow-lg shadow-primary-500/30">
                    <FiPlay size={16} /> Bắt đầu đọc
                  </Link>
                )}
                {lastChapter && lastChapter.slug !== firstChapter?.slug && (
                  <Link to={`/truyen/${story.slug}/${lastChapter.slug || 'chuong-' + lastChapter.chapterNumber}`}
                    className={`inline-flex items-center gap-2 px-5 sm:px-6 py-2.5 sm:py-3 ${btnBg} ${textSub} font-medium rounded-lg ${hoverBg} transition-colors text-sm border ${btnBorder}`}>
                    Chương mới nhất
                  </Link>
                )}
                <button onClick={handleFollow} disabled={followLoading}
                  className={`inline-flex items-center gap-2 px-5 sm:px-6 py-2.5 sm:py-3 rounded-lg font-medium transition-colors text-sm ${
                    isFollowed
                      ? 'bg-primary-500/20 text-primary-400 hover:bg-primary-500/30 border border-primary-500/30'
                      : `${btnBg} ${textSub} ${hoverBg} border ${btnBorder}`
                  }`}>
                  <FiBookmark size={16} className={isFollowed ? 'fill-primary-400' : ''} />
                  {isFollowed ? 'Đã theo dõi' : 'Theo dõi'}
                </button>
                {/* When purchases disabled: all stories are free */}
                {!enablePurchases && (
                  <span className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                    <FiCheck size={14} />
                    <span>Đọc miễn phí</span>
                  </span>
                )}
                {/* Purchase button: only when purchases enabled, story > freeChapterLimit, not purchased */}
                {enablePurchases && story.chapterCount > (story.freeChapterLimit || 100) && !hasPurchased && (
                  <button onClick={() => { if (!user) { navigate('/dang-nhap'); return; } setShowPurchaseModal(true); }}
                    className="inline-flex items-center gap-2 px-5 sm:px-6 py-2.5 sm:py-3 rounded-lg font-semibold text-sm bg-gradient-to-r from-cyan-500 to-emerald-400 text-gray-900 hover:opacity-90 transition-opacity shadow-lg shadow-cyan-500/20">
                    🔓 Mua truyện ({story.freeChapterLimit || 100} chương đầu free)
                  </button>
                )}
                {/* Free story info: only when purchases enabled and story ≤ freeChapterLimit */}
                {enablePurchases && story.chapterCount <= (story.freeChapterLimit || 100) && !hasPurchased && (
                  <span className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                    <FiCheck size={14} />
                    <span>Truyện miễn phí ({story.chapterCount} chương)</span>
                  </span>
                )}
                {/* Purchased badge: only when purchases enabled */}
                {enablePurchases && hasPurchased && (
                  <span className="inline-flex items-center gap-1 px-4 py-2.5 rounded-lg text-sm bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                    ✅ Đã mua
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Description */}
      {(descLines.length > 0) && (
        <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-14 mb-4">
          <div className={`${cardBg} rounded-lg p-5`}>
            {/* Genre tags */}
            {genreTags.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-3">
                {genreTags.map((tag, i) => (
                  <span key={i} className="text-xs px-2.5 py-1 rounded-full bg-primary-500/20 text-primary-400">
                    {tag}
                  </span>
                ))}
              </div>
            )}
            {/* Content lines */}
            {contentLines.length > 0 && (
              <div className={`${textMuted} text-sm space-y-3`}>
                {contentLines.map((line, i) => (
                  <p key={i} className="leading-relaxed">{line.trim()}</p>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tabs: Chapters */}
      <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-14">
        <div className={`${cardBg} rounded-lg overflow-hidden`}>
          {/* Tab header */}
          <div className={`flex border-b ${border} px-5 pt-4`}>
            <button onClick={() => setActiveTab('chapters')}
              className={`px-4 py-3 text-sm font-medium transition-colors relative ${activeTab === 'chapters' ? 'text-primary-400' : `${textDim} ${isDark ? 'hover:text-gray-300' : 'hover:text-gray-600'}`}`}>
              📖 Mục Lục ({chapters.length})
              {activeTab === 'chapters' && <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary-500" />}
            </button>
          </div>

          {activeTab === 'chapters' && (
            <div className="p-4">
              <Pagination page={chapterPage} totalPages={totalPages} setPage={setChapterPage} className="mb-4" />
              <div className="space-y-1">
                {currentChapters.map((ch) => {
                  const freeLimit = story.freeChapterLimit || 100;
                  const isVIP = ch.chapterNumber > freeLimit;
                  const isPurchased = hasPurchased || story.isFreeStory || !enablePurchases;
                  return (
                    <Link key={ch._id} to={`/truyen/${story.slug}/${ch.slug || 'chuong-' + ch.chapterNumber}`}
                      className={`flex items-center justify-between px-4 py-2.5 rounded-lg ${isDark ? 'hover:bg-[#1a1d29]' : 'hover:bg-gray-50'} transition-colors group`}>
                      <span className={`text-sm ${enablePurchases && isVIP && !isPurchased ? 'text-gray-500' : textSub} group-hover:text-primary-400 flex items-center gap-1.5`}>
                        {ch.title && ch.title.startsWith('Chương') ? ch.title : `Chương ${ch.chapterNumber}${ch.title ? ': ' + ch.title : ''}`}
                        {enablePurchases && isVIP && !isPurchased && <span className="text-xs text-amber-400">🔒</span>}
                      </span>
                      <span className={`text-xs ${textDim} shrink-0 ml-2`}>{new Date(ch.createdAt).toLocaleDateString('vi-VN')}</span>
                    </Link>
                  );
                })}
              </div>
              <Pagination page={chapterPage} totalPages={totalPages} setPage={setChapterPage} className="mt-4" />
            </div>
          )}
        </div>
      </div>
      {/* Purchase Modal */}
      {showPurchaseModal && story && (
        <PurchaseModal story={story} onClose={() => setShowPurchaseModal(false)} />
      )}
    </div>
  );
}