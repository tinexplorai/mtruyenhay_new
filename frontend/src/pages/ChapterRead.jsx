import { useState, useEffect, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { FiChevronLeft, FiChevronRight, FiList, FiMinus, FiPlus, FiHome } from 'react-icons/fi';
import { chaptersAPI, storiesAPI, userAPI, purchasesAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { LoadingSpinner, ErrorMessage } from '../components/Loading';
import PurchaseModal from '../components/PurchaseModal';

function getChapterSlug(ch) {
  if (!ch) return null;
  return ch.slug || 'chuong-' + ch.chapterNumber;
}

export default function ChapterRead() {
  const { slug, chapterSlug } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [fontSize, setFontSize] = useState(() => {
    const saved = localStorage.getItem('readingFontSize');
    return saved ? parseInt(saved) : 18;
  });
  const [showChapterList, setShowChapterList] = useState(false);
  const [showPurchaseModal, setShowPurchaseModal] = useState(false);
  const [hasPurchased, setHasPurchased] = useState(false);
  const [pricingTiers, setPricingTiers] = useState([]);
  const [enablePurchases, setEnablePurchases] = useState(true);


  // Theme-aware classes
  const bg = isDark ? 'bg-[#1a1d29]' : 'bg-gray-50';
  const navBg = isDark ? 'bg-[#2a2d3a]' : 'bg-white';
  const border = isDark ? 'border-gray-700' : 'border-gray-200';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';
  const textDim = isDark ? 'text-gray-500' : 'text-gray-400';
  const hoverBg = isDark ? 'hover:bg-[#3a3d4a]' : 'hover:bg-gray-100';
  const btnBg = isDark ? 'bg-[#2a2d3a]' : 'bg-gray-100';
  const btnBgHover = isDark ? 'bg-[#3a3d4a]' : 'bg-gray-200';
  const chapterItem = isDark ? 'hover:bg-[#3a3d4a]' : 'hover:bg-gray-100';

  useEffect(() => {
    localStorage.setItem('readingFontSize', fontSize);
  }, [fontSize]);

  useEffect(() => {
    setLoading(true);
    chaptersAPI
      .getChapter(slug, chapterSlug)
      .then((res) => {
        setData(res.data.data);
        // Check if backend says user has purchased
        if (res.data.data.hasPurchased !== undefined) {
          setHasPurchased(res.data.data.hasPurchased);
        }
        if (user && res.data.data.story && res.data.data.chapter) {
          userAPI.addHistory({
            storyId: res.data.data.story._id,
            chapterId: res.data.data.chapter._id,
            chapterNumber: res.data.data.chapter.chapterNumber,
          }).catch(() => {});
        }
        // Fetch pricing if this is a VIP chapter
        // Also set enablePurchases from story data
        if (res.data.data.story) {
          setEnablePurchases(res.data.data.story.enablePurchases !== false);
        }
        if (res.data.data.chapter?.isPreview) {
          purchasesAPI.getPricing().then(pr => {
            if (pr.data?.data?.tiers) setPricingTiers(pr.data.data.tiers);
          }).catch(() => {});
        }
      })
      .catch((err) => {
        const msg = err.response && err.response.data && err.response.data.message
          ? err.response.data.message
          : 'Không thể tải chương';
        setError(msg);
      })
      .finally(() => setLoading(false));
  }, [slug, chapterSlug, user]);

  const goToChapter = useCallback(
    (targetSlug) => {
      if (targetSlug) {
        navigate('/truyen/' + slug + '/' + targetSlug);
      }
    },
    [navigate, slug]
  );

  if (loading) return <LoadingSpinner />;
  if (error) return <ErrorMessage message={error} />;
  if (!data) return <ErrorMessage message="Không tìm thấy chương" />;

  const { story, chapter, prevChapter, nextChapter, chapterList } = data;

  return (
    <div className={`min-h-screen ${bg} transition-colors duration-300`}>
      <Helmet>
        <title>{`${chapter.title} - ${story.title} - Đọc truyện online`}</title>
        <meta name="description" content={`Đọc ${chapter.title} - ${story.title}. ${story.description?.substring(0, 120) || 'Truyện online miễn phí trên mtruyenhay.'}`} />
        <meta property="og:title" content={`${chapter.title} - ${story.title}`} />
        <meta property="og:description" content={`Đọc ${chapter.title} truyện ${story.title} online miễn phí.`} />
        <meta property="og:type" content="article" />
        <meta property="og:url" content={`https://mtruyenhay.com/truyen/${story.slug}/${chapter.slug}`} />
        {story.coverImage && <meta property="og:image" content={story.coverImage} />}
        <meta property="og:site_name" content="mtruyenhay" />
        <meta name="article:author" content={story.author} />
        <link rel="canonical" href={`https://mtruyenhay.com/truyen/${story.slug}/${chapter.slug}`} />
        <script type="application/ld+json">{JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Chapter",
          "name": chapter.title,
          "isPartOf": {
            "@type": "Book",
            "name": story.title,
            "author": { "@type": "Person", "name": story.author }
          },
          "position": chapter.chapterNumber,
          "url": `https://mtruyenhay.com/truyen/${story.slug}/${chapter.slug}`,
          "inLanguage": "vi",
          "publisher": { "@type": "Organization", "name": "mtruyenhay" }
        })}</script>
      </Helmet>

      {/* Top navigation bar */}
      <div className={`sticky top-16 z-40 ${navBg} border-b ${border} transition-colors duration-300`}>
        <div className="max-w-4xl mx-auto px-4 py-2">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Link to={'/truyen/' + slug} className={`${textMuted} hover:text-primary-400 shrink-0`} title="Về trang truyện">
                <FiHome size={18} />
              </Link>
              <span className={`text-sm ${textMuted} truncate`}>
                {story.title}
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button onClick={() => setFontSize((s) => Math.max(12, s - 2))}
                className={`p-1.5 rounded ${hoverBg} ${textMuted} transition-colors`} title="Giảm cỡ chữ">
                <FiMinus size={16} />
              </button>
              <span className={`text-xs w-8 text-center ${textDim}`}>{fontSize}</span>
              <button onClick={() => setFontSize((s) => Math.min(28, s + 2))}
                className={`p-1.5 rounded ${hoverBg} ${textMuted} transition-colors`} title="Tăng cỡ chữ">
                <FiPlus size={16} />
              </button>
              <button onClick={() => setShowChapterList(!showChapterList)}
                className={`p-1.5 rounded ${hoverBg} ${textMuted} transition-colors`} title="Danh sách chương">
                <FiList size={16} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Chapter dropdown */}
      {showChapterList && (
        <div className={`sticky top-[104px] z-30 ${navBg} border-b ${border} shadow-lg max-h-64 overflow-y-auto`}>
          <div className="max-w-4xl mx-auto px-4 py-2">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1">
              {chapterList.map((ch) => (
                <button key={ch._id}
                  onClick={() => { goToChapter(getChapterSlug(ch)); setShowChapterList(false); }}
                  className={'text-left text-sm px-2 py-1 rounded transition-colors truncate ' + (
                    getChapterSlug(ch) === chapterSlug
                      ? 'bg-primary-500 text-white'
                      : `${textMuted} ${chapterItem}`
                  )}>
                  {'Ch.' + ch.chapterNumber}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Chapter content */}
      <div className="max-w-3xl mx-auto px-4 py-8">
        <h1 className={`text-xl md:text-2xl font-bold text-center ${textMain} mb-2`}>
          {chapter.title && chapter.title.startsWith('Chương') ? chapter.title : `Chương ${chapter.chapterNumber}${chapter.title ? ': ' + chapter.title : ''}`}
        </h1>
        <p className={`text-center text-sm ${textDim} mb-8`}>
          {story.title}
        </p>

        <div
          className="chapter-content"
          style={{ fontSize: fontSize + 'px' }}
          dangerouslySetInnerHTML={{ __html: chapter.content }}
        />

        {/* VIP purchase prompt — only shown when purchases are enabled and chapter is a preview */}
        {enablePurchases && data.chapter?.isPreview && !hasPurchased && (
          <div className="mt-10 relative overflow-hidden rounded-2xl border border-cyan-500/30 bg-gradient-to-br from-[#0a1628] via-[#0f1f3a] to-[#0a2a1f]">
            {/* Decorative blur orbs */}
            <div className="absolute -top-10 -right-10 w-32 h-32 bg-cyan-500/20 rounded-full blur-3xl" />
            <div className="absolute -bottom-10 -left-10 w-28 h-28 bg-emerald-500/15 rounded-full blur-3xl" />
            <div className="relative px-6 py-8 text-center">
              {/* Lock icon */}
              <div className="mx-auto mb-4 w-16 h-16 rounded-full bg-gradient-to-br from-cyan-500/20 to-emerald-400/20 border border-cyan-500/30 flex items-center justify-center">
                <span className="text-3xl">🔒</span>
              </div>

              <h3 className="text-xl font-bold text-white mb-2">Chương VIP</h3>
              <p className="text-gray-400 mb-1 text-sm">
                Bạn đã đọc hết <strong className="text-cyan-400">{story.freeChapterLimit || 100} chương miễn phí</strong>
              </p>
              <p className="text-gray-500 mb-5 text-sm">
                Mua truyện để đọc trọn <strong className="text-emerald-400">{(story.purchaseDurationDays || 365)} ngày</strong> — không giới hạn số chương
              </p>

              {/* Pricing tiers - only show tiers relevant to this story */}
              {pricingTiers && pricingTiers.length > 0 && (() => {
                const relevantTiers = pricingTiers.filter(tier => {
                  const max = tier.maxChapters === 999999 ? Infinity : tier.maxChapters;
                  return story.chapterCount <= max;
                });
                const bestTier = relevantTiers.length > 0 ? [relevantTiers[0]] : [];
                return bestTier.map((tier) => (
                  <button
                    key={tier.tier}
                    onClick={() => { if (!user) { navigate('/dang-nhap'); return; } setShowPurchaseModal(true); }}
                    className="w-full max-w-xs mx-auto flex items-center justify-between px-5 py-4 rounded-xl border border-cyan-500/50 bg-cyan-500/10 hover:border-cyan-400 hover:bg-cyan-500/20 transition-all text-left"
                  >
                    <div>
                      <p className="text-sm font-medium text-white">{tier.label}</p>
                      <p className="text-xs text-gray-400">{story.chapterCount} chương • Đọc trọn {(story.purchaseDurationDays || 365)} ngày</p>
                    </div>
                    <span className="text-lg font-bold text-cyan-400">{tier.display}</span>
                  </button>
                ));
              })()}

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  onClick={() => { if (!user) { navigate('/dang-nhap'); return; } setShowPurchaseModal(true); }}
                  className="inline-flex items-center gap-2 px-7 py-3 bg-gradient-to-r from-cyan-500 to-emerald-400 text-gray-900 font-bold rounded-xl hover:shadow-lg hover:shadow-cyan-500/25 hover:scale-[1.02] transition-all text-sm"
                >
                  🛒 Mua truyện ngay
                </button>
                <Link
                  to={'/truyen/' + slug}
                  className="inline-flex items-center gap-1 text-gray-500 hover:text-gray-300 text-sm transition-colors"
                >
                  ← Về trang truyện
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Navigation */}
        <div className={`flex items-center justify-between mt-12 pt-6 border-t ${border}`}>
          {prevChapter ? (
            <button onClick={() => goToChapter(getChapterSlug(prevChapter))}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg ${btnBg} ${textMuted} hover:bg-primary-500 hover:text-white transition-colors`}>
              <FiChevronLeft /> Chương trước
            </button>
          ) : (
            <div />
          )}

          <Link to={'/truyen/' + slug}
            className={`px-4 py-2 rounded-lg ${btnBg} ${textMuted} hover:bg-primary-500 hover:text-white transition-colors`}>
            Về trang truyện
          </Link>

          {nextChapter ? (
            <button onClick={() => goToChapter(getChapterSlug(nextChapter))}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary-500 text-white hover:bg-primary-600 transition-colors">
              Chương sau <FiChevronRight />
            </button>
          ) : (
            <div />
          )}
        </div>
      </div>
      {/* Purchase Modal */}
      {showPurchaseModal && data?.story && (
        <PurchaseModal story={data.story} onClose={() => setShowPurchaseModal(false)} />
      )}
    </div>
  );
}