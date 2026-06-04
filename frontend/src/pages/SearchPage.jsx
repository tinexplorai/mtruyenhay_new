import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { searchAPI, categoriesAPI } from '../services/api';
import StoryCard from '../components/StoryCard';
import Pagination from '../components/Pagination';
import { LoadingSpinner } from '../components/Loading';
import { useTheme } from '../context/ThemeContext';

export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [stories, setStories] = useState([]);
  const [categories, setCategories] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(false);
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const cardBg = isDark ? 'bg-[#2a2d3a]' : 'bg-white shadow';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';

  const q = searchParams.get('q') || '';
  const category = searchParams.get('category') || '';
  const status = searchParams.get('status') || '';
  const sort = searchParams.get('sort') || '';
  const minChapters = searchParams.get('minChapters') || '';
  const maxChapters = searchParams.get('maxChapters') || '';
  const page = parseInt(searchParams.get('page')) || 1;

  // Derive chapter range value for select
  const chapterRangeValue = (() => {
    if (minChapters === '1000') return '1000+';
    if (maxChapters === '999') return '500-999';
    if (maxChapters === '499') return '0-499';
    return '';
  })();

  useEffect(() => {
    categoriesAPI.getAll().then((res) => setCategories(res.data.data || [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (!q && !category && !status && !minChapters && !maxChapters) {
      setStories([]);
      setPagination(null);
      return;
    }
    setLoading(true);
    searchAPI
      .search({
        q: q || undefined,
        category: category || undefined,
        status: status || undefined,
        sort: sort || undefined,
        minChapters: minChapters || undefined,
        maxChapters: maxChapters || undefined,
        page,
        limit: 20,
      })
      .then((res) => {
        setStories(res.data.data || []);
        setPagination(res.data.pagination);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [q, category, status, sort, minChapters, maxChapters, page]);

  const updateFilter = (key, value) => {
    const params = new URLSearchParams(searchParams);
    if (value) {
      params.set(key, value);
    } else {
      params.delete(key);
    }
    if (key !== 'page') params.set('page', '1');
    setSearchParams(params);
  };

  const updateChapterRange = (value) => {
    const params = new URLSearchParams(searchParams);
    if (value === '0-499') {
      params.set('minChapters', '0');
      params.set('maxChapters', '499');
    } else if (value === '500-999') {
      params.set('minChapters', '500');
      params.set('maxChapters', '999');
    } else if (value === '1000+') {
      params.set('minChapters', '1000');
      params.delete('maxChapters');
    } else {
      params.delete('minChapters');
      params.delete('maxChapters');
    }
    params.set('page', '1');
    setSearchParams(params);
  };

  const buildPaginationUrl = () => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (category) params.set('category', category);
    if (status) params.set('status', status);
    if (sort) params.set('sort', sort);
    if (minChapters) params.set('minChapters', minChapters);
    if (maxChapters) params.set('maxChapters', maxChapters);
    return `/tim-kiem?${params.toString()}`;
  };

  return (
    <div className="page-container">
      <Helmet>
        <title>{q ? `Tìm kiếm: ${q} - mtruyenhay` : 'Tìm kiếm truyện - mtruyenhay'}</title>
        <meta name="description" content={q ? `Kết quả tìm kiếm truyện "${q}" trên mtruyenhay. Đọc truyện online miễn phí.` : 'Tìm kiếm truyện online trên mtruyenhay.'} />
        <meta property="og:title" content={q ? `Tìm truyện: ${q}` : 'Tìm kiếm - mtruyenhay'} />
        <meta property="og:type" content="website" />
        <link rel="canonical" href="https://mtruyenhay.com/tim-kiem" />
      </Helmet>

      <h1 className={`text-2xl font-bold mb-6 ${textMain}`}>🔍 Tìm kiếm</h1>

      {/* Search form */}
      <div className={`${cardBg} rounded-lg p-4 mb-6`}>
        <form onSubmit={(e) => { e.preventDefault(); }} className="flex flex-wrap gap-3">
          <input
            type="text"
            value={q}
            onChange={(e) => updateFilter('q', e.target.value)}
            placeholder="Nhập tên truyện, tác giả..."
            className="input-field flex-1 min-w-[200px]"
          />
          <select
            value={category}
            onChange={(e) => updateFilter('category', e.target.value)}
            className="input-field w-auto"
          >
            <option value="">Tất cả thể loại</option>
            {categories.map((cat) => (
              <option key={cat._id} value={cat.slug}>{cat.name}</option>
            ))}
          </select>
          <select
            value={status}
            onChange={(e) => updateFilter('status', e.target.value)}
            className="input-field w-auto"
          >
            <option value="">Tất cả</option>
            <option value="ongoing">Đang ra</option>
            <option value="completed">Hoàn thành</option>
          </select>
          <select
            value={chapterRangeValue}
            onChange={(e) => updateChapterRange(e.target.value)}
            className="input-field w-auto"
          >
            <option value="">Số chương</option>
            <option value="0-499">Dưới 500</option>
            <option value="500-999">500 - 1000</option>
            <option value="1000+">Trên 1000</option>
          </select>
          <select
            value={sort}
            onChange={(e) => updateFilter('sort', e.target.value)}
            className="input-field w-auto"
          >
            <option value="">Mặc định</option>
            <option value="updated">Mới cập nhật</option>
            <option value="newest">Mới đăng</option>
            <option value="views">Xem nhiều</option>
            <option value="follows">Theo dõi nhiều</option>
          </select>
        </form>
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : (
        <>
          {(q || category || status || minChapters) && (
            <p className={`mb-4 ${textMuted}`}>
              Tìm thấy {pagination?.total || stories.length} kết quả
              {q && ` cho "${q}"`}
            </p>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {stories.map((story) => (
              <StoryCard key={story._id} story={story} />
            ))}
          </div>

          {stories.length === 0 && (q || category || status || minChapters) && (
            <p className={`${textMuted} text-center py-12`}>Không tìm thấy truyện nào phù hợp</p>
          )}

          <Pagination pagination={pagination} baseUrl={buildPaginationUrl()} />
        </>
      )}
    </div>
  );
}