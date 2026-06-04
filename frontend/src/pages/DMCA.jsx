import { useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { FiSend, FiCheck, FiAlertCircle } from 'react-icons/fi';
import { useTheme } from '../context/ThemeContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { pagesAPI } from '../services/api';

export default function DMCA() {
  const { theme } = useTheme();
  const { siteName, contactEmail } = useSiteSettings();
  const isDark = theme === 'dark';
  const cardBg = isDark ? 'bg-[#1e2130]' : 'bg-white';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';
  const border = isDark ? 'border-gray-800' : 'border-gray-200';
  const headingClass = isDark ? 'text-gray-200' : 'text-gray-800';
  const inputBg = isDark ? 'bg-[#2a2d3a] border-gray-700 text-white' : 'bg-white border-gray-300 text-gray-900';

  const [pageData, setPageData] = useState(null);
  const [form, setForm] = useState({ name: '', email: '', storyUrl: '', type: 'copyright', description: '' });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  // Derive DMCA email from contact email
  const dmcaEmail = contactEmail.includes('@')
    ? 'dmca@' + contactEmail.split('@')[1]
    : contactEmail;

  // Load page content from DB
  useState(() => {
    pagesAPI.get('bao-cao-ban-quyen')
      .then(res => setPageData(res.data.data))
      .catch(() => setPageData(null));
  });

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

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name || !form.email || !form.storyUrl || !form.description) {
      setError('Vui lòng điền đầy đủ thông tin');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/dmca', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (data.success) {
        setSubmitted(true);
      } else {
        setError(data.message || 'Có lỗi xảy ra');
      }
    } catch {
      setError('Có lỗi xảy ra, vui lòng thử lại hoặc gửi email trực tiếp');
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="page-container">
        <Helmet>
          <title>Báo cáo bản quyền - {siteName}</title>
          <meta name="description" content={`Báo cáo vi phạm bản quyền trên ${siteName}.`} />
        </Helmet>
        <div className={`${cardBg} rounded-2xl border ${border} p-10 max-w-2xl mx-auto text-center`}>
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-green-500/20 flex items-center justify-center">
            <FiCheck size={32} className="text-green-400" />
          </div>
          <h1 className={`text-xl font-bold ${textMain} mb-2`}>Đã nhận yêu cầu!</h1>
          <p className={`${textMuted} mb-4`}>
            Chúng tôi sẽ xem xét và xử lý yêu cầu của bạn trong <strong>48 giờ</strong>.
            Bạn sẽ nhận được phản hồi qua email.
          </p>
          <button onClick={() => { setSubmitted(false); setForm({ name: '', email: '', storyUrl: '', type: 'copyright', description: '' }); }}
            className="text-primary-400 hover:text-primary-300 text-sm">
            Gửi yêu cầu khác
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container">
      <Helmet>
        <title>Báo cáo bản quyền - {siteName}</title>
        <meta name="description" content={`Báo cáo vi phạm bản quyền trên ${siteName}.`} />
      </Helmet>

      <div className="max-w-4xl mx-auto">
        {/* Info section - from DB or fallback */}
        <div className={`${cardBg} rounded-2xl border ${border} p-6 md:p-10 mb-6`}>
          <h1 className={`text-2xl font-bold ${textMain} mb-6`}>
            {pageData?.title || 'Báo cáo bản quyền (DMCA)'}
          </h1>

          <div className={`space-y-4 text-sm leading-relaxed ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>
            {sections.length > 0 ? sections.map((s, i) => {
              const text = replaceVars(s.text);
              if (s.type === 'info') return (
                <div key={i} className={`${isDark ? 'bg-[#2a2d3a] border-amber-500/20' : 'bg-amber-50 border-amber-200'} rounded-xl p-4 border`}>
                  <p className={`font-semibold ${isDark ? 'text-amber-400' : 'text-amber-700'} mb-2`}>⚡ {replaceVars(s.heading) || 'Cam kết xử lý'}</p>
                  <p>{text}</p>
                </div>
              );
              if (s.type === 'section') return (
                <div key={i}>
                  {s.heading && <p className={`font-semibold ${headingClass} mb-1`}>{replaceVars(s.heading)}</p>}
                  <p>{text}</p>
                </div>
              );
              return <p key={i}>{text}</p>;
            }) : (
              <>
                <p>{siteName} tôn trọng quyền sở hữu trí tuệ của tác giả và chủ bản quyền. Nếu bạn tin rằng nội dung trên website vi phạm bản quyền của bạn, vui lòng gửi yêu cầu qua form dưới đây.</p>
                <div className={`${isDark ? 'bg-[#2a2d3a] border-amber-500/20' : 'bg-amber-50 border-amber-200'} rounded-xl p-4 border`}>
                  <p className={`font-semibold ${isDark ? 'text-amber-400' : 'text-amber-700'} mb-2`}>⚡ Cam kết xử lý</p>
                  <ul className={`space-y-1 ${isDark ? 'text-amber-200/80' : 'text-amber-800'}`}>
                    <li>• Phản hồi trong <strong>48 giờ</strong> kể từ khi nhận yêu cầu</li>
                    <li>• Gỡ nội dung vi phạm trong <strong>48–72 giờ</strong> sau xác minh</li>
                    <li>• Thông báo kết quả qua email</li>
                  </ul>
                </div>
                <p><strong>Yêu cầu hợp lệ cần có:</strong></p>
                <ul className="list-disc pl-5 space-y-1">
                  <li>Thông tin liên hệ của người báo cáo</li>
                  <li>Đường dẫn (URL) đến nội dung bị vi phạm trên {siteName}</li>
                  <li>Mô tả rõ ràng về bản quyền bị vi phạm</li>
                  <li>Xác nhận rằng thông tin cung cấp là chính xác</li>
                </ul>
              </>
            )}
          </div>
        </div>

        {/* Form */}
        <div className={`${cardBg} rounded-2xl border ${border} p-6 md:p-10`}>
          <h2 className={`text-lg font-semibold ${headingClass} mb-6`}>Gửi yêu cầu gỡ nội dung</h2>

          {error && (
            <div className="flex items-center gap-2 text-red-400 text-sm mb-4">
              <FiAlertCircle size={16} /> {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className={`text-sm font-medium ${textMuted} mb-1 block`}>Họ tên *</label>
                <input type="text" name="name" value={form.name} onChange={handleChange}
                  className={`w-full px-4 py-2.5 rounded-lg text-sm border ${inputBg} focus:border-primary-500 focus:outline-none`}
                  placeholder="Nguyễn Văn A" required />
              </div>
              <div>
                <label className={`text-sm font-medium ${textMuted} mb-1 block`}>Email *</label>
                <input type="email" name="email" value={form.email} onChange={handleChange}
                  className={`w-full px-4 py-2.5 rounded-lg text-sm border ${inputBg} focus:border-primary-500 focus:outline-none`}
                  placeholder="email@example.com" required />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className={`text-sm font-medium ${textMuted} mb-1 block`}>Loại yêu cầu *</label>
                <select name="type" value={form.type} onChange={handleChange}
                  className={`w-full px-4 py-2.5 rounded-lg text-sm border ${inputBg} focus:border-primary-500 focus:outline-none`}>
                  <option value="copyright">Vi phạm bản quyền</option>
                  <option value="plagiarism">Đạo văn / Sao chép</option>
                  <option value="inappropriate">Nội dung không phù hợp</option>
                  <option value="other">Khác</option>
                </select>
              </div>
              <div>
                <label className={`text-sm font-medium ${textMuted} mb-1 block`}>Đường dẫn nội dung *</label>
                <input type="url" name="storyUrl" value={form.storyUrl} onChange={handleChange}
                  className={`w-full px-4 py-2.5 rounded-lg text-sm border ${inputBg} focus:border-primary-500 focus:outline-none`}
                  placeholder={`https://${siteName.toLowerCase().replace(/\s+/g, '')}.com/truyen/...`} required />
              </div>
            </div>

            <div>
              <label className={`text-sm font-medium ${textMuted} mb-1 block`}>Mô tả chi tiết *</label>
              <textarea name="description" value={form.description} onChange={handleChange} rows={5}
                className={`w-full px-4 py-2.5 rounded-lg text-sm border ${inputBg} focus:border-primary-500 focus:outline-none resize-none`}
                placeholder="Mô tả rõ ràng về vi phạm bản quyền, bao gồm: tác phẩm gốc, bằng chứng sở hữu..." required />
            </div>

            <div className={`text-xs ${textMuted} p-3 rounded-lg ${isDark ? 'bg-[#2a2d3a]' : 'bg-gray-50'}`}>
              Bằng việc gửi yêu cầu, bạn xác nhận rằng thông tin cung cấp là chính xác và bạn là tác giả hoặc đại diện hợp pháp có quyền yêu cầu gỡ nội dung.
            </div>

            <button type="submit" disabled={submitting}
              className="flex items-center justify-center gap-2 w-full px-6 py-3 bg-primary-500 text-white font-medium rounded-xl hover:bg-primary-600 disabled:opacity-50 transition-colors">
              {submitting ? (
                <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Đang gửi...</>
              ) : (
                <><FiSend size={16} /> Gửi yêu cầu</>
              )}
            </button>
          </form>

          <div className={`mt-6 pt-4 border-t ${border} text-xs ${textMuted}`}>
            <p>Hoặc gửi yêu cầu trực tiếp qua email:</p>
            <p className="mt-1"><a href={`mailto:${dmcaEmail}`} className="text-primary-400 hover:text-primary-300">{dmcaEmail}</a></p>
          </div>
        </div>
      </div>
    </div>
  );
}