import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { categoriesAPI } from '../services/api';
import StoryCard from '../components/StoryCard';
import Pagination from '../components/Pagination';
import { LoadingSpinner, ErrorMessage } from '../components/Loading';
import { useTheme } from '../context/ThemeContext';

export default function CategoryPage() {
  const { slug } = useParams();
  const [category, setCategory] = useState(null);
  const [stories, setStories] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';

  const searchParams = new URLSearchParams(window.location.search);
  const page = parseInt(searchParams.get('page')) || 1;

  useEffect(() => {
    setLoading(true);
    categoriesAPI
      .getBySlug(slug, { page, limit: 20 })
      .then((res) => {
        const data = res.data.data;
        setCategory(data.category);
        setStories(data.stories || []);
        setPagination(res.data.pagination);
      })
      .catch((err) => setError(err.response?.data?.message || 'Không thể tải thể loại'))
      .finally(() => setLoading(false));
  }, [slug, page]);

  if (loading) return <LoadingSpinner />;
  if (error) return <ErrorMessage message={error} />;

  return (
    <div className="page-container">
      <Helmet>
        <title>{category ? `${category.name} - Đọc truyện ${category.name} online - mtruyenhay` : 'Thể loại - mtruyenhay'}</title>
        <meta name="description" content={category ? `Đọc truyện ${category.name} hay nhất online miễn phí. Tuyển tập truyện ${category.name} full, cập nhật liên tục.` : 'Duyệt truyện theo thể loại trên mtruyenhay.'} />
        <meta property="og:title" content={category ? `Truyện ${category.name} hay nhất` : 'Thể loại - mtruyenhay'} />
        <meta property="og:description" content={category ? `Đọc truyện ${category.name} online miễn phí trên mtruyenhay.` : 'Duyệt truyện theo thể loại.'} />
        <meta property="og:type" content="website" />
        {category && <link rel="canonical" href={`https://mtruyenhay.com/the-loai/${category.slug}`} />}
      </Helmet>

      {category && (
        <>
          <h1 className={`text-2xl font-bold mb-2 ${textMain}`}>
            📚 {category.name}
          </h1>
          {category.description && (
            <p className={`${textMuted} mb-6`}>{category.description}</p>
          )}
        </>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
        {stories.map((story) => (
          <StoryCard key={story._id} story={story} />
        ))}
      </div>

      {stories.length === 0 && (
        <p className={`${textMuted} text-center py-12`}>Chưa có truyện nào trong thể loại này</p>
      )}

      <Pagination pagination={pagination} baseUrl={`/the-loai/${slug}`} />
    </div>
  );
}