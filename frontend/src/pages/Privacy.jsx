import { useState, useEffect } from 'react';
import { Helmet } from 'react-helmet-async';
import { useTheme } from '../context/ThemeContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { pagesAPI } from '../services/api';

export default function Privacy() {
  const { theme } = useTheme();
  const { siteName, contactEmail } = useSiteSettings();
  const isDark = theme === 'dark';
  const cardBg = isDark ? 'bg-[#1e2130]' : 'bg-white';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';
  const border = isDark ? 'border-gray-800' : 'border-gray-200';
  const headingClass = isDark ? 'text-gray-200' : 'text-gray-800';

  const [pageData, setPageData] = useState(null);

  useEffect(() => {
    pagesAPI.get('chinh-sach-bao-mat')
      .then(res => setPageData(res.data.data))
      .catch(() => setPageData(null));
  }, []);

  const sections = (() => {
    if (!pageData?.content) return [];
    try { return JSON.parse(pageData.content); } catch { return []; }
  })();

  const replaceVars = (text) => {
    if (!text) return text;
    return text
      .replace(/\{siteName\}/g, siteName)
      .replace(/\{contactEmail\}/g, contactEmail);
  };

  const fallbackSections = [
    { type: 'heading', level: 1, text: 'Chính sách bảo mật' },
    { type: 'meta', text: 'Cập nhật lần cuối: Tháng 5, 2025' },
    { type: 'section', heading: '1. Thông tin chúng tôi thu thập', text: 'Thông tin tài khoản (Email, tên người dùng), Lịch sử đọc, Truyện theo dõi, Dữ liệu sử dụng, Cookie.' },
    { type: 'section', heading: '2. Cách chúng tôi sử dụng thông tin', text: `Cung cấp và cải thiện dịch vụ đọc truyện. Lưu tiến trình đọc và sở thích. Gửi thông báo về truyện đang theo dõi. Phân tích anonymously để cải thiện trải nghiệm.` },
    { type: 'section', heading: '3. Chúng tôi KHÔNG làm gì', text: '❌ Bán hoặc chia sẻ thông tin cá nhân cho bên thứ ba. ❌ Hiển thị quảng cáo nhắm mục tiêu dựa trên dữ liệu cá nhân. ❌ Thu thập thông tin nhạy cảm. ❌ Theo dõi bạn ngoài website.' },
    { type: 'section', heading: '4. Cookie', text: 'Chúng tôi sử dụng cookie cho: token (duy trì phiên đăng nhập), user (thông tin người dùng cơ bản), theme (cài đặt giao diện sáng/tối).' },
    { type: 'section', heading: '5. Bảo mật dữ liệu', text: 'Mật khẩu được mã hóa (bcrypt). Giao tiếp giữa browser và server được mã hóa (HTTPS). Chỉ bạn mới có thể xem hồ sơ, lịch sử đọc và truyện theo dõi.' },
    { type: 'section', heading: '6. Quyền của bạn', text: 'Xem và chỉnh sửa thông tin cá nhân. Xóa lịch sử đọc và danh sách theo dõi. Yêu cầu xóa tài khoản. Từ chối cookie.' },
    { type: 'section', heading: '7. Liên hệ', text: `Email: ${contactEmail}` },
  ];

  const displaySections = sections.length > 0 ? sections : fallbackSections;

  const renderSection = (s, i) => {
    const text = replaceVars(s.text);
    if (s.type === 'heading') return <h1 key={i} className={`text-2xl font-bold ${textMain} mb-6`}>{text}</h1>;
    if (s.type === 'meta') return <p key={i} className={`text-sm ${textMuted} mb-6`}>{text}</p>;
    if (s.type === 'section') return (
      <section key={i} className="mb-6">
        {s.heading && <h2 className={`text-lg font-semibold ${headingClass} mb-3`}>{replaceVars(s.heading)}</h2>}
        <p className={`text-sm leading-relaxed ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>{text}</p>
      </section>
    );
    if (s.type === 'info') return (
      <div key={i} className={`${isDark ? 'bg-[#2a2d3a] border-amber-500/20' : 'bg-amber-50 border-amber-200'} rounded-xl p-4 border mb-4`}>
        <p className={`text-sm leading-relaxed ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>{text}</p>
      </div>
    );
    return <p key={i} className={`text-sm leading-relaxed ${isDark ? 'text-gray-300' : 'text-gray-600'} mb-2`}>{text}</p>;
  };

  return (
    <div className="page-container">
      <Helmet>
        <title>{pageData?.title || 'Chính sách bảo mật'} - {siteName}</title>
        <meta name="description" content={`Chính sách bảo mật thông tin người dùng của ${siteName}.`} />
      </Helmet>
      <div className={`${cardBg} rounded-2xl border ${border} p-6 md:p-10 max-w-4xl mx-auto`}>
        {displaySections.map(renderSection)}
      </div>
    </div>
  );
}