import { Link } from 'react-router-dom';
import { categoriesAPI } from '../services/api';
import { useState, useEffect } from 'react';
import { useTheme } from '../context/ThemeContext';
import { useSiteSettings } from '../context/SiteSettingsContext';

export default function Footer() {
  const [categories, setCategories] = useState([]);
  const { siteName, logoUrl } = useSiteSettings();
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  useEffect(() => {
    categoriesAPI.getAll().then((res) => {
      setCategories(res.data.data || []);
    }).catch(() => {});
  }, []);

  const bg = isDark ? 'bg-[#12141e]' : 'bg-gray-100';
  const border = isDark ? 'border-gray-800' : 'border-gray-200';
  const titleClass = isDark ? 'text-white' : 'text-gray-900';
  const linkClass = isDark ? 'text-gray-500 hover:text-primary-400' : 'text-gray-500 hover:text-primary-500';
  const mutedText = isDark ? 'text-gray-600' : 'text-gray-400';

  return (
    <footer className={`${bg} mt-auto border-t ${border} transition-colors duration-300`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* About */}
          <div>
            <Link to="/" className="flex items-center gap-2">
              {logoUrl ? (
                <img src={logoUrl} alt={siteName} className="h-7 w-auto object-contain" />
              ) : null}
              <span className="text-xl font-bold text-primary-500">
                {siteName}
              </span>
            </Link>
            <p className={`mt-2 text-sm ${isDark ? 'text-gray-500' : 'text-gray-500'}`}>
              Đọc truyện online miễn phí — Cập nhật nhanh nhất, chất lượng cao nhất. Kho truyện đồ sộ với nhiều thể loại đa dạng.
            </p>
          </div>

          {/* Categories */}
          <div>
            <h3 className={`font-semibold mb-3 ${titleClass}`}>Thể loại</h3>
            <div className="grid grid-cols-2 gap-1">
              {categories.slice(0, 10).map((cat) => (
                <Link
                  key={cat._id}
                  to={`/the-loai/${cat.slug}`}
                  className={`text-sm ${linkClass} transition-colors`}
                >
                  {cat.name}
                </Link>
              ))}
            </div>
          </div>

          {/* Links */}
          <div>
            <h3 className={`font-semibold mb-3 ${titleClass}`}>Liên kết</h3>
            <div className="flex flex-col gap-2 text-sm">
              <Link to="/danh-sach" className={`${linkClass} transition-colors`}>Tìm truyện</Link>
              <Link to="/tim-kiem" className={`${linkClass} transition-colors`}>Tìm kiếm</Link>
              <Link to="/ho-so" className={`${linkClass} transition-colors`}>Hồ sơ</Link>
            </div>
          </div>

          {/* Legal */}
          <div>
            <h3 className={`font-semibold mb-3 ${titleClass}`}>Pháp lý</h3>
            <div className="flex flex-col gap-2 text-sm">
              <Link to="/dieu-khoan" className={`${linkClass} transition-colors`}>Điều khoản sử dụng</Link>
              <Link to="/chinh-sach-bao-mat" className={`${linkClass} transition-colors`}>Chính sách bảo mật</Link>
              <Link to="/bao-cao-ban-quyen" className={`${linkClass} transition-colors`}>Báo cáo bản quyền</Link>
            </div>
          </div>
        </div>

        {/* Disclaimer */}
        <div className={`mt-6 p-3 rounded-lg text-xs ${isDark ? 'bg-[#1a1d29] text-gray-500' : 'bg-gray-200 text-gray-400'} text-center`}>
          Tất cả truyện trên website được thu thập từ các nguồn công khai trên Internet. Chúng tôi không sở hữu bản quyền.
          Nếu bạn là tác giả hoặc chủ sở hữu và muốn gỡ tác phẩm, <Link to="/bao-cao-ban-quyen" className="text-primary-400 hover:text-primary-300">báo cáo tại đây</Link>.
        </div>

        <div className={`mt-4 pt-4 border-t ${border} text-center text-sm ${mutedText}`}>
          <p>© 2025 {siteName}. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}