import { useState, useEffect } from 'react';
import { useTheme } from '../context/ThemeContext';
import { pagesAPI } from '../services/api';
import { LoadingSpinner } from '../components/Loading';
import { showToast } from '../components/Toast';
import { FiEdit3, FiEye, FiEyeOff, FiSave, FiGlobe, FiPlus, FiTrash2, FiChevronUp, FiChevronDown, FiFileText } from 'react-icons/fi';

const PAGE_SLUGS = [
  { slug: 'dieu-hoan', label: 'Điều khoản sử dụng', icon: '📋' },
  { slug: 'chinh-sach-bao-mat', label: 'Chính sách bảo mật', icon: '🔒' },
  { slug: 'bao-cao-ban-quyen', label: 'Báo cáo bản quyền', icon: '©️' },
];

const SECTION_TYPES = [
  { value: 'heading', label: 'Tiêu đề chính' },
  { value: 'meta', label: 'Ghi chú' },
  { value: 'section', label: 'Mục có tiêu đề' },
  { value: 'info', label: 'Hộp thông tin' },
  { value: 'text', label: 'Đoạn văn bản' },
];

function parseContent(contentStr) {
  if (!contentStr) return [];
  try {
    const parsed = JSON.parse(contentStr);
    if (Array.isArray(parsed)) return parsed;
    return [];
  } catch {
    // Try to parse as plain text lines
    return contentStr.split('\n').filter(l => l.trim()).map(l => ({ type: 'text', text: l }));
  }
}

function SectionEditor({ section, index, total, onChange, onRemove, onMoveUp, onMoveDown, isDark }) {
  const inputBg = isDark ? 'bg-[#1e2130] border-gray-600 text-white' : 'bg-white border-gray-300 text-gray-900';
  const labelClass = 'block text-xs font-medium mb-1 ' + (isDark ? 'text-gray-400' : 'text-gray-500');
  const sectionType = SECTION_TYPES.find(t => t.value === section.type) || SECTION_TYPES[2];

  return (
    <div className={`${isDark ? 'bg-[#1e2130] border-gray-600' : 'bg-gray-50 border-gray-200'} border rounded-xl p-4 space-y-3`}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xs px-2 py-0.5 rounded-full bg-primary-500/20 text-primary-400 font-medium">
            #{index + 1} · {sectionType.label}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={onMoveUp} disabled={index === 0}
            className="p-1.5 rounded-lg hover:bg-gray-500/20 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            title="Lên">
            <FiChevronUp size={14} className={isDark ? 'text-gray-400' : 'text-gray-500'} />
          </button>
          <button onClick={onMoveDown} disabled={index === total - 1}
            className="p-1.5 rounded-lg hover:bg-gray-500/20 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            title="Xuống">
            <FiChevronDown size={14} className={isDark ? 'text-gray-400' : 'text-gray-500'} />
          </button>
          <button onClick={onRemove}
            className="p-1.5 rounded-lg hover:bg-red-500/20 text-red-400 transition-colors"
            title="Xóa mục">
            <FiTrash2 size={14} />
          </button>
        </div>
      </div>

      {/* Type selector */}
      <div>
        <label className={labelClass}>Loại nội dung</label>
        <select value={section.type} onChange={e => onChange({ ...section, type: e.target.value })}
          className={`w-full px-3 py-2 rounded-lg text-sm border ${inputBg} focus:border-primary-500 focus:outline-none`}>
          {SECTION_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </div>

      {/* Heading field (for section & heading types) */}
      {(section.type === 'section' || section.type === 'heading') && (
        <div>
          <label className={labelClass}>Tiêu đề mục</label>
          <input type="text" value={section.heading || ''}
            onChange={e => onChange({ ...section, heading: e.target.value })}
            className={`w-full px-3 py-2 rounded-lg text-sm border ${inputBg} focus:border-primary-500 focus:outline-none`}
            placeholder="Nhập tiêu đề..." />
        </div>
      )}

      {/* Level field (for heading type) */}
      {section.type === 'heading' && (
        <div>
          <label className={labelClass}>Cấp tiêu đề (1-3)</label>
          <input type="number" min={1} max={3} value={section.level || 1}
            onChange={e => onChange({ ...section, level: parseInt(e.target.value) || 1 })}
            className={`w-20 px-3 py-2 rounded-lg text-sm border ${inputBg} focus:border-primary-500 focus:outline-none`} />
        </div>
      )}

      {/* Text content */}
      {section.type !== 'heading' && (
        <div>
          <label className={labelClass}>Nội dung</label>
          <textarea value={section.text || ''} rows={3}
            onChange={e => onChange({ ...section, text: e.target.value })}
            className={`w-full px-3 py-2 rounded-lg text-sm border ${inputBg} focus:border-primary-500 focus:outline-none resize-y`}
            placeholder="Nhập nội dung..." />
        </div>
      )}
    </div>
  );
}

function PreviewPanel({ sections, isDark }) {
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';
  const headingClass = isDark ? 'text-gray-200' : 'text-gray-800';

  if (!sections.length) {
    return <p className={`text-sm ${textMuted} italic`}>Chưa có nội dung</p>;
  }

  return sections.map((s, i) => {
    if (s.type === 'heading') {
      const sizes = { 1: 'text-2xl', 2: 'text-xl', 3: 'text-lg' };
      return <h1 key={i} className={`${sizes[s.level] || 'text-2xl'} font-bold ${textMain} mb-4`}>{s.text || s.heading || 'Tiêu đề'}</h1>;
    }
    if (s.type === 'meta') return <p key={i} className={`text-sm ${textMuted} mb-4`}>{s.text}</p>;
    if (s.type === 'section') return (
      <div key={i} className="mb-5">
        {s.heading && <h2 className={`text-lg font-semibold ${headingClass} mb-2`}>{s.heading}</h2>}
        <p className={`text-sm leading-relaxed ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>{s.text}</p>
      </div>
    );
    if (s.type === 'info') return (
      <div key={i} className={`${isDark ? 'bg-[#2a2d3a] border-amber-500/20' : 'bg-amber-50 border-amber-200'} rounded-xl p-4 border mb-4`}>
        {s.heading && <p className={`font-semibold ${isDark ? 'text-amber-400' : 'text-amber-700'} mb-1`}>{s.heading}</p>}
        <p className={`text-sm leading-relaxed ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>{s.text}</p>
      </div>
    );
    return <p key={i} className={`text-sm leading-relaxed ${isDark ? 'text-gray-300' : 'text-gray-600'} mb-2`}>{s.text}</p>;
  });
}

export default function PagesTab() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [pages, setPages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingSlug, setEditingSlug] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [sections, setSections] = useState([]);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(false);
  const [rawMode, setRawMode] = useState(false);
  const [rawContent, setRawContent] = useState('');

  const cardBg = isDark ? 'bg-[#2a2d3a]' : 'bg-white shadow';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';
  const border = isDark ? 'border-gray-700' : 'border-gray-200';
  const inputBg = isDark ? 'bg-[#1e2130] border-gray-600 text-white' : 'bg-white border-gray-300 text-gray-900';

  useEffect(() => { loadPages(); }, []);

  const loadPages = async () => {
    try {
      setLoading(true);
      const res = await pagesAPI.list();
      setPages(res.data.data || []);
    } catch (e) {
      console.error('Failed to load pages:', e);
    } finally {
      setLoading(false);
    }
  };

  const getPage = (slug) => pages.find(p => p.slug === slug);

  const startEdit = (slug) => {
    const page = getPage(slug);
    const content = page?.content || '';
    setEditingSlug(slug);
    setEditTitle(page?.title || PAGE_SLUGS.find(p => p.slug === slug)?.label || '');
    setSections(parseContent(content));
    setRawContent(content);
    setPreview(false);
    setRawMode(false);
  };

  const handleSectionChange = (index, newSection) => {
    const updated = [...sections];
    updated[index] = newSection;
    setSections(updated);
  };

  const addSection = (type = 'section') => {
    setSections([...sections, { type, text: '', heading: '' }]);
  };

  const removeSection = (index) => {
    setSections(sections.filter((_, i) => i !== index));
  };

  const moveSection = (index, direction) => {
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= sections.length) return;
    const updated = [...sections];
    [updated[index], updated[newIndex]] = [updated[newIndex], updated[index]];
    setSections(updated);
  };

  const handleSave = async () => {
    if (!editTitle.trim()) {
      showToast('Vui lòng nhập tiêu đề', 'error');
      return;
    }
    setSaving(true);
    try {
      const content = rawMode ? rawContent : JSON.stringify(sections, null, 2);
      await pagesAPI.save(editingSlug, { title: editTitle, content });
      showToast('Đã lưu trang thành công!', 'success');
      await loadPages();
    } catch (e) {
      showToast('Lỗi khi lưu trang', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async (slug, isPublished) => {
    try {
      await pagesAPI.publish(slug, !isPublished);
      showToast(!isPublished ? 'Đã xuất bản trang!' : 'Đã ẩn trang!', 'success');
      await loadPages();
    } catch (e) {
      showToast('Lỗi khi thay đổi trạng thái', 'error');
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div>
      <h1 className={`text-2xl font-bold ${textMain} mb-6`}>📝 Quản lý trang nội dung</h1>

      <div className="space-y-4">
        {PAGE_SLUGS.map(({ slug, label, icon }) => {
          const page = getPage(slug);
          const isEditing = editingSlug === slug;

          return (
            <div key={slug} className={`${cardBg} rounded-xl border ${border} overflow-hidden`}>
              {/* Header */}
              <div className={`flex items-center justify-between p-4 border-b ${border}`}>
                <div className="flex items-center gap-3">
                  <span className="text-xl">{icon}</span>
                  <div>
                    <h3 className={`font-semibold ${textMain}`}>{page?.title || label}</h3>
                    <p className={`text-xs ${textMuted}`}>
                      /{slug} · {page ? `Cập nhật: ${new Date(page.updatedAt).toLocaleDateString('vi-VN')}` : 'Chưa có nội dung'}
                      {page?.isPublished && <span className="ml-2 text-green-400">● Đã xuất bản</span>}
                      {page && !page.isPublished && <span className="ml-2 text-gray-400">● Ẩn</span>}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {page && (
                    <button
                      onClick={() => handlePublish(slug, page.isPublished)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                        page.isPublished
                          ? 'bg-green-500/20 text-green-400 hover:bg-green-500/30'
                          : 'bg-gray-500/20 text-gray-400 hover:bg-gray-500/30'
                      }`}
                      title={page.isPublished ? 'Đang xuất bản - Click để ẩn' : 'Đang ẩn - Click để xuất bản'}
                    >
                      {page.isPublished ? <><FiEye size={14} /> Xuất bản</> : <><FiEyeOff size={14} /> Ẩn</>}
                    </button>
                  )}
                  <button
                    onClick={() => isEditing ? (setEditingSlug(null), setPreview(false)) : startEdit(slug)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                      isEditing
                        ? 'bg-red-500/20 text-red-400 hover:bg-red-500/30'
                        : 'bg-primary-500/20 text-primary-400 hover:bg-primary-500/30'
                    }`}
                  >
                    {isEditing ? <><FiEyeOff size={14} /> Đóng</> : <><FiEdit3 size={14} /> Sửa</>}
                  </button>
                </div>
              </div>

              {/* Editor */}
              {isEditing && (
                <div className="p-4 space-y-4">
                  {/* Title */}
                  <div>
                    <label className={`block text-sm font-medium mb-1 ${textMuted}`}>Tiêu đề trang</label>
                    <input
                      type="text"
                      value={editTitle}
                      onChange={e => setEditTitle(e.target.value)}
                      className={`w-full px-4 py-2.5 rounded-lg text-sm border ${inputBg} focus:border-primary-500 focus:outline-none`}
                      placeholder="Tiêu đề..."
                    />
                  </div>

                  {/* Toolbar */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      onClick={() => setPreview(!preview)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm transition-colors ${
                        preview
                          ? 'bg-primary-500 text-white'
                          : isDark ? 'bg-[#1e2130] text-gray-300 hover:bg-[#3a3d4a]' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      <FiGlobe size={14} /> {preview ? 'Sửa' : 'Xem trước'}
                    </button>
                    <button
                      onClick={() => setRawMode(!rawMode)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm transition-colors ${
                        rawMode
                          ? 'bg-amber-500 text-white'
                          : isDark ? 'bg-[#1e2130] text-gray-300 hover:bg-[#3a3d4a]' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      <FiFileText size={14} /> {rawMode ? 'Trực quan' : 'JSON'}
                    </button>
                    {!preview && !rawMode && (
                      <>
                        <span className={`text-xs ${textMuted}`}>Thêm:</span>
                        {SECTION_TYPES.map(t => (
                          <button key={t.value} onClick={() => addSection(t.value)}
                            className={`px-2 py-1 rounded-lg text-xs ${isDark ? 'bg-[#1e2130] text-gray-300 hover:bg-[#3a3d4a]' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'} transition-colors`}>
                            + {t.label}
                          </button>
                        ))}
                      </>
                    )}
                  </div>

                  {preview ? (
                    /* Preview */
                    <div className={`${isDark ? 'bg-[#1e2130]' : 'bg-gray-50'} rounded-xl p-6`}>
                      <PreviewPanel sections={sections} isDark={isDark} />
                    </div>
                  ) : rawMode ? (
                    /* Raw JSON editor */
                    <div>
                      <textarea
                        value={rawMode ? rawContent : JSON.stringify(sections, null, 2)}
                        onChange={e => setRawContent(e.target.value)}
                        rows={25}
                        className={`w-full px-4 py-3 rounded-lg text-sm border font-mono ${inputBg} focus:border-primary-500 focus:outline-none resize-y`}
                        placeholder='[{"type":"section","heading":"Tiêu đề","text":"Nội dung..."}]'
                      />
                      <p className={`text-xs mt-1 ${textMuted}`}>
                        💡 Chỉnh sửa JSON trực tiếp. Chuyển sang "Trực quan" để quay lại editor.
                      </p>
                    </div>
                  ) : (
                    /* Section-based editor */
                    <div className="space-y-3">
                      {sections.length === 0 && (
                        <div className={`text-center py-8 ${textMuted}`}>
                          <p className="text-sm">Chưa có nội dung. Click nút "Thêm" phía trên để bắt đầu.</p>
                        </div>
                      )}
                      {sections.map((section, index) => (
                        <SectionEditor
                          key={index}
                          section={section}
                          index={index}
                          total={sections.length}
                          onChange={(newSec) => handleSectionChange(index, newSec)}
                          onRemove={() => removeSection(index)}
                          onMoveUp={() => moveSection(index, -1)}
                          onMoveDown={() => moveSection(index, 1)}
                          isDark={isDark}
                        />
                      ))}
                    </div>
                  )}

                  {/* Save button */}
                  <div className="flex justify-end pt-2">
                    <button
                      onClick={handleSave}
                      disabled={saving}
                      className="flex items-center gap-2 px-5 py-2.5 bg-primary-500 text-white font-medium rounded-xl hover:bg-primary-600 disabled:opacity-50 transition-colors"
                    >
                      {saving ? (
                        <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Đang lưu...</>
                      ) : (
                        <><FiSave size={16} /> Lưu trang</>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* Preview snippet (when not editing) */}
              {!isEditing && page?.content && (
                <div className={`p-4 ${isDark ? 'bg-[#1e2130]' : 'bg-gray-50'}`}>
                  <div className="text-xs leading-relaxed line-clamp-3">
                    {(() => {
                      try {
                        const secs = JSON.parse(page.content);
                        return <p className={textMuted}>{secs.filter(s => s.text).map(s => s.text).join(' ').substring(0, 200)}...</p>;
                      } catch {
                        return <p className={textMuted}>{page.content.substring(0, 200)}...</p>;
                      }
                    })()}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}