import { useState, useEffect } from 'react';
import { Helmet } from 'react-helmet-async';
import { useTheme } from '../context/ThemeContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { pagesAPI } from '../services/api';

export default function Terms() {
  const { theme } = useTheme();
  const { siteName, contactEmail } = useSiteSettings();
  const isDark = theme === 'dark';
  const cardBg = isDark ? 'bg-[#1e2130]' : 'bg-white';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';
  const border = isDark ? 'border-gray-800' : 'border-gray-200';
  const headingClass = isDark ? 'text-gray-200' : 'text-gray-800';

  const [pageData, setPageData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    pagesAPI.get('dieu-khoan')
      .then(res => setPageData(res.data.data))
      .catch(() => setPageData(null))
      .finally(() => setLoading(false));
  }, []);

  const sections = (() => {
    if (!pageData?.content) return [];
    try { return JSON.parse(pageData.content); } catch { return []; }
  })();

  // Replace {siteName} and {contactEmail} in text
  const replaceVars = (text) => {
    if (!text) return text;
    return text
      .replace(/\{siteName\}/g, siteName)
      .replace(/\{contactEmail\}/g, contactEmail);
  };

  const fallbackSections = [
    { type: 'heading', level: 1, text: 'Điều khoản sử dụng' },
    { type: 'meta', text: 'Cập nhật lần cuối: Tháng 5, 2025' },
    { type: 'section', heading: '1. Chấp nhận điều khoản', text: `Bằng việc truy cập và sử dụng website ${siteName}, bạn đồng ý tuân thủ các điều khoản dưới đây. Nếu bạn không đồng ý với bất kỳ điều khoản nào, vui lòng ngừng sử dụng website.` },
    { type: 'section', heading: '2. Bản quyền nội dung', text: `${siteName} không sở hữu bản quyền của các tác phẩm văn học, truyện được đăng tải trên website. Tất cả nội dung truyện được thu thập từ các nguồn công khai trên Internet. Các tác phẩm thuộc bản quyền của tác giả gốc và/hoặc nhà xuất bản. ${siteName} hoạt động với mục đích phi thương mại, không thu phí đọc truyện. Nếu bạn là tác giả hoặc đại diện hợp pháp và muốn gỡ tác phẩm, vui lòng liên hệ qua trang Báo cáo bản quyền. ${siteName} cam kết gỡ bỏ nội dung vi phạm trong thời gian 48 giờ kể từ khi nhận được yêu cầu hợp lệ.` },
    { type: 'section', heading: '3. Trách nhiệm người dùng', text: 'Không sao chép, phân phối lại nội dung truyện dưới bất kỳ hình thức nào khi chưa có sự cho phép. Không sử dụng website cho mục đích thương mại trái phép. Không đăng tải nội dung vi phạm pháp luật, đạo đức. Không sử dụng công cụ tự động để thu thập dữ liệu.' },
    { type: 'section', heading: '4. Tài khoản người dùng', text: 'Bạn chịu trách nhiệm bảo mật thông tin tài khoản. Không chia sẻ tài khoản cho người khác. ' + siteName + ' có quyền suspend hoặc xóa tài khoản vi phạm điều khoản.' },
    { type: 'section', heading: '5. Miễn trừ trách nhiệm', text: `${siteName} không chịu trách nhiệm về tính chính xác, đầy đủ của nội dung truyện. Không đảm bảo website hoạt động liên tục, không lỗi.` },
    { type: 'section', heading: '6. Thay đổi điều khoản', text: `${siteName} có quyền thay đổi các điều khoản này bất cứ lúc nào. Việc tiếp tục sử dụng đồng nghĩa với việc bạn chấp nhận điều khoản mới.` },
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
        <title>{pageData?.title || 'Điều khoản sử dụng'} - {siteName}</title>
        <meta name="description" content={`Điều khoản sử dụng dịch vụ của ${siteName}.`} />
      </Helmet>
      <div className={`${cardBg} rounded-2xl border ${border} p-6 md:p-10 max-w-4xl mx-auto`}>
        {displaySections.map(renderSection)}
      </div>
    </div>
  );
}
