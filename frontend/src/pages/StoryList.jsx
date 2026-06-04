import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { storiesAPI, categoriesAPI } from '../services/api';
import StoryCard from '../components/StoryCard';
import Pagination from '../components/Pagination';
import CategorySidebar from '../components/CategorySidebar';
import RankingSidebar from '../components/RankingSidebar';
import { LoadingSpinner } from '../components/Loading';
import { useTheme } from '../context/ThemeContext';

export default function StoryList() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [stories, setStories] = useState([]);
  const [categories, setCategories] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const cardBg = isDark ? 'bg-[#2a2d3a]' : 'bg-white shadow';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';
  const labelClass = isDark ? 'text-gray-400' : 'text-gray-500';

  const page = parseInt(searchParams.get('page')) || 1;
  const category = searchParams.get('category') || '';
  const status = searchParams.get('status') || '';
  const sort = searchParams.get('sort') || 'updated';

  useEffect(() => {
    categoriesAPI.getAll().then((res) => setCategories(res.data.data || [])).catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    storiesAPI
      .getAll({ page, limit: 40, category: category || undefined, status: status || undefined, sort })
      .then((res) => {
        setStories(res.data.data || []);
        setPagination(res.data.pagination);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [page, category, status, sort]);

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

  return (
    <div className="page-container">
      <Helmet>
        <title>Tìm truyện - mtruyenhay</title>
        <meta name="description" content="Tìm truyện online theo thể loại, tình trạng. Hơn 4000 truyện hay, cập nhật liên tục." />
        <meta property="og:title" content="Tìm truyện - mtruyenhay" />
        <meta property="og:description" content="Tìm truyện online theo thể loại, tình trạng. Hơn 4000 truyện hay, cập nhật liên tục." />
        <meta property="og:type" content="website" />
        <link rel="canonical" href="https://mtruyenhay.com/danh-sach" />
      </Helmet>

      <h1 className={`text-2xl font-bold mb-6 ${textMain}`}>🔍 Tìm truyện</h1>

      {/* Filters */}
      <div className={`${cardBg} rounded-lg p-4 mb-6`}>
        <div className="flex flex-wrap gap-4">
          <div>
            <label className={`block text-xs mb-1 ${labelClass}`}>Thể loại</label>
            <select value={category} onChange={(e) => updateFilter('category', e.target.value)}
              className="input-field text-sm py-1.5">
              <option value="">Tất cả</option>
              {categories.map((cat) => (
                <option key={cat._id} value={cat.slug}>{cat.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={`block text-xs mb-1 ${labelClass}`}>Tình trạng</label>
            <select value={status} onChange={(e) => updateFilter('status', e.target.value)}
              className="input-field text-sm py-1.5">
              <option value="">Tất cả</option>
              <option value="ongoing">Đang ra</option>
              <option value="completed">Hoàn thành</option>
            </select>
          </div>
          <div>
            <label className={`block text-xs mb-1 ${labelClass}`}>Sắp xếp</label>
            <select value={sort} onChange={(e) => updateFilter('sort', e.target.value)}
              className="input-field text-sm py-1.5">
              <option value="updated">Mới cập nhật</option>
              <option value="newest">Mới đăng</option>
              <option value="views">Xem nhiều</option>
              <option value="follows">Theo dõi nhiều</option>
            </select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="lg:col-span-3">
          {loading ? (
            <LoadingSpinner />
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {stories.map((story) => (
                  <StoryCard key={story._id} story={story} />
                ))}
              </div>

              {stories.length === 0 && (
                <p className={`${textMuted} text-center py-12`}>Không tìm thấy truyện nào</p>
              )}

              <Pagination
                pagination={pagination}
                baseUrl={`/danh-sach?category=${category}&status=${status}&sort=${sort}`}
              />
            </>
          )}
        </div>
        <div className="lg:col-span-1 space-y-6">
          <RankingSidebar />
          <CategorySidebar />
        </div>
      </div>
    </div>
  );
}