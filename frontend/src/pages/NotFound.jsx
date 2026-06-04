import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useTheme } from '../context/ThemeContext';

export default function NotFound() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';

  return (
    <div className="page-container text-center py-20">
      <Helmet>
        <title>404 - Không tìm thấy trang - mtruyenhay</title>
        <meta name="description" content="Trang bạn tìm kiếm không tồn trên mtruyenhay." />
        <meta name="robots" content="noindex, follow" />
      </Helmet>
      <h1 className={`text-6xl font-bold mb-4 ${isDark ? 'text-primary-400' : 'text-primary-500'}`}>404</h1>
      <p className={`text-xl mb-2 ${textMain}`}>Trang không tồn tại</p>
      <p className={`mb-8 ${textMuted}`}>Có thể trang đã bị xóa hoặc đường dẫn không chính xác.</p>
      <Link to="/" className="inline-flex items-center justify-center px-6 py-3 bg-primary-500 text-white font-medium rounded-lg hover:bg-primary-600 transition-colors">
        ← Về trang chủ
      </Link>
    </div>
  );
}