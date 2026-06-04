import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { FiBookmark, FiClock, FiTrash2, FiUser, FiSettings, FiHeart, FiBarChart2, FiFileText, FiGlobe, FiCreditCard, FiDollarSign } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { storiesAPI, categoriesAPI, chaptersAPI, userAPI, statsAPI, adminAPI, purchasesAPI } from '../services/api';
import StoryCard from '../components/StoryCard';
import { LoadingSpinner } from '../components/Loading';
import ConfirmModal from '../components/ConfirmModal';
import PagesTab from '../components/PagesTab';
import SiteSettingsTab from '../components/SiteSettingsTab';
import PaymentSettingsTab from '../components/PaymentSettingsTab';
import PurchaseConfigTab from '../components/PurchaseConfigTab';
import { showToast } from '../components/Toast';

const TAG_OPTIONS = [
  { key: 'thinh-hanh', label: '🔥 Thịnh hành' },
  { key: 'de-xuat', label: '💡 Đề xuất' },
  { key: 'noi-bat', label: '⭐ Nổi bật' },
  { key: 'hoan-thanh', label: '✅ Hoàn thành' },
  { key: 'don-doc', label: '📖 Đón đọc' },
  { key: 'yeu-thich', label: '❤️ Yêu thích' },
  { key: 'moi-cap-nhat', label: '🆕 Mới cập nhật' },
];

const PAGE_SIZE_OPTIONS = [
  { value: 20, label: '20' },
  { value: 50, label: '50' },
  { value: 100, label: '100' },
];

// ─── Admin Story Form ──────────────────────────────────
function AdminStoryForm({ story, categories, onSave, onCancel }) {
  const [title, setTitle] = useState(story?.title || '');
  const [author, setAuthor] = useState(story?.author || '');
  const [description, setDescription] = useState(story?.description || '');
  const [coverImage, setCoverImage] = useState(story?.coverImage || '');
  const [selectedCategories, setSelectedCategories] = useState(
    story?.categories?.map(c => (typeof c === 'object' ? c._id : c)) || []
  );
  const [status, setStatus] = useState(story?.status || 'ongoing');
  const [featured, setFeatured] = useState(story?.featured || false);
  const [selectedTags, setSelectedTags] = useState(story?.tags || []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const cardBg = isDark ? 'bg-[#2a2d3a]' : 'bg-white shadow';
  const labelClass = 'block text-sm font-medium mb-1 ' + (isDark ? 'text-gray-300' : 'text-gray-700');

  const toggleCategory = (catId) => {
    setSelectedCategories(prev => prev.includes(catId) ? prev.filter(id => id !== catId) : [...prev, catId]);
  };
  const toggleTag = (tagKey) => {
    setSelectedTags(prev => prev.includes(tagKey) ? prev.filter(t => t !== tagKey) : [...prev, tagKey]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title || !author) { setError('Vui lòng nhập tên truyện và tác giả'); return; }
    setSaving(true); setError('');
    try {
      const data = { title, author, description, coverImage, categories: selectedCategories, status, featured, tags: selectedTags };
      if (story) await storiesAPI.update(story.slug, data);
      else await storiesAPI.create(data);
      onSave();
    } catch (err) { setError(err.response?.data?.message || 'Lỗi khi lưu truyện'); }
    finally { setSaving(false); }
  };

  return (
    <div className={`${cardBg} rounded-lg p-6 mb-6`}>
      <h3 className={`text-lg font-bold mb-4 ${isDark ? 'text-white' : 'text-gray-900'}`}>{story ? '✏️ Sửa truyện' : '➕ Thêm truyện mới'}</h3>
      {error && <div className="bg-red-500/20 text-red-400 p-3 rounded-lg mb-4 text-sm">{error}</div>}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div><label className={labelClass}>Tên truyện *</label><input type="text" value={title} onChange={e => setTitle(e.target.value)} className="input-field" required /></div>
          <div><label className={labelClass}>Tác giả *</label><input type="text" value={author} onChange={e => setAuthor(e.target.value)} className="input-field" required /></div>
        </div>
        <div><label className={labelClass}>Mô tả</label><textarea value={description} onChange={e => setDescription(e.target.value)} rows={4} className="input-field" /></div>
        <div><label className={labelClass}>URL ảnh bìa</label><input type="url" value={coverImage} onChange={e => setCoverImage(e.target.value)} placeholder="https://..." className="input-field" />
          {coverImage && <div className={`mt-2 w-32 aspect-[3/4] rounded overflow-hidden ${isDark ? 'bg-[#2a2d3a]' : 'bg-gray-100'}`}><img src={coverImage} alt="Preview" className="w-full h-full object-cover" onError={e => e.target.style.display='none'} /></div>}
        </div>
        <div><label className={labelClass}>Thể loại</label><div className="flex flex-wrap gap-2">{categories.map(cat => (
          <button key={cat._id} type="button" onClick={() => toggleCategory(cat._id)} className={`px-3 py-1 rounded-full text-sm transition-colors ${selectedCategories.includes(cat._id) ? 'bg-primary-500 text-white' : isDark ? 'bg-[#2a2d3a] text-gray-400 hover:bg-[#3a3d4a]' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>{cat.name}</button>
        ))}</div></div>
        <div><label className={labelClass}>Chuyên mục trang chủ</label><p className={`text-xs mb-2 ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>Chọn các mục mà truyện sẽ hiển thị trên trang chủ</p>
          <div className="flex flex-wrap gap-2">{TAG_OPTIONS.map(tag => (
            <button key={tag.key} type="button" onClick={() => toggleTag(tag.key)} className={`px-3 py-1.5 rounded-full text-sm transition-colors ${selectedTags.includes(tag.key) ? 'bg-primary-500 text-white' : isDark ? 'bg-[#1a1d29] text-gray-400 hover:bg-[#3a3d4a]' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>{tag.label}</button>
          ))}</div></div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div><label className={labelClass}>Tình trạng</label><select value={status} onChange={e => setStatus(e.target.value)} className="input-field"><option value="ongoing">Đang ra</option><option value="completed">Hoàn thành</option></select></div>
          <div className="flex items-end"><label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={featured} onChange={e => setFeatured(e.target.checked)} className="w-4 h-4 rounded border-gray-700 text-primary-500 focus:ring-primary-500" /><span className={`text-sm ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>Truyện đề cử</span></label></div>
        </div>
        <div className="flex gap-3">
          <button type="submit" disabled={saving} className="btn-primary disabled:opacity-50">{saving ? 'Đang lưu...' : story ? '💾 Cập nhật' : '➕ Thêm truyện'}</button>
          <button type="button" onClick={onCancel} className="btn-secondary">Hủy</button>
        </div>
      </form>
    </div>
  );
}

// ─── Admin Chapter Form ──────────────────────────────────
function AdminChapterForm({ storySlug, chapter, onSave, onCancel }) {
  const [title, setTitle] = useState(chapter?.title || '');
  const [chapterNumber, setChapterNumber] = useState(chapter?.chapterNumber || '');
  const [content, setContent] = useState(chapter?.content || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const cardBg = isDark ? 'bg-[#2a2d3a]' : 'bg-white shadow';
  const labelClass = 'block text-sm font-medium mb-1 ' + (isDark ? 'text-gray-300' : 'text-gray-700');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title || !content) { setError('Vui lòng nhập tên chương và nội dung'); return; }
    setSaving(true); setError('');
    try {
      const data = { title, content };
      if (chapterNumber) data.chapterNumber = parseInt(chapterNumber);
      if (chapter) await chaptersAPI.update(storySlug, chapter.slug, data);
      else await chaptersAPI.create(storySlug, data);
      onSave();
    } catch (err) { setError(err.response?.data?.message || 'Lỗi khi lưu chương'); }
    finally { setSaving(false); }
  };

  return (
    <div className={`${cardBg} rounded-lg p-6 mb-6`}>
      <h3 className={`text-lg font-bold mb-4 ${isDark ? 'text-white' : 'text-gray-900'}`}>{chapter ? `✏️ Sửa ${chapter.title}` : '➕ Thêm chương mới'}</h3>
      {error && <div className="bg-red-500/20 text-red-400 p-3 rounded-lg mb-4 text-sm">{error}</div>}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div><label className={labelClass}>Tên chương *</label><input type="text" value={title} onChange={e => setTitle(e.target.value)} placeholder="Chương 1: ..." className="input-field" required /></div>
          <div><label className={labelClass}>Số chương</label><input type="number" value={chapterNumber} onChange={e => setChapterNumber(e.target.value)} placeholder="Tự động nếu để trống" className="input-field" /></div>
        </div>
        <div><label className={labelClass}>Nội dung *</label><textarea value={content} onChange={e => setContent(e.target.value)} rows={20} className="input-field font-mono text-sm" placeholder="Nội dung chương..." required /></div>
        <div className="flex gap-3">
          <button type="submit" disabled={saving} className="btn-primary disabled:opacity-50">{saving ? 'Đang lưu...' : chapter ? '💾 Cập nhật chương' : '➕ Thêm chương'}</button>
          <button type="button" onClick={onCancel} className="btn-secondary">Hủy</button>
        </div>
      </form>
    </div>
  );
}

// ─── Admin Story Detail ──────────────────────────────────
function AdminStoryDetail({ storySlug, onBack, onStoryDeleted }) {
  const [story, setStory] = useState(null);
  const [chapters, setChapters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showChapterForm, setShowChapterForm] = useState(false);
  const [editingChapter, setEditingChapter] = useState(null);
  const [loadingChapterId, setLoadingChapterId] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [showDeleteStoryModal, setShowDeleteStoryModal] = useState(false);
  const [deleteChapterTarget, setDeleteChapterTarget] = useState(null);
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const cardBg = isDark ? 'bg-[#2a2d3a]' : 'bg-white shadow';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';
  const hoverBg = isDark ? 'hover:bg-[#1a1d29]' : 'hover:bg-gray-50';

  const loadData = async () => {
    try {
      const [storyRes, chaptersRes] = await Promise.all([storiesAPI.getBySlug(storySlug), chaptersAPI.getByStory(storySlug)]);
      setStory(storyRes.data.data);
      setChapters(chaptersRes.data.data || []);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  useEffect(() => { loadData(); }, [storySlug]);

  const handleEditChapter = async (ch) => {
    setLoadingChapterId(ch._id);
    try {
      const res = await chaptersAPI.getChapter(storySlug, ch.slug);
      setEditingChapter(res.data.data.chapter);
      setShowChapterForm(true);
    } catch (err) { showToast('Không thể tải nội dung chương', 'error'); }
    finally { setLoadingChapterId(null); }
  };

  const confirmDeleteChapter = async () => {
    const slug = deleteChapterTarget;
    setDeleteChapterTarget(null); setDeleting(slug);
    try { await chaptersAPI.delete(storySlug, slug); showToast('Đã xóa chương'); loadData(); }
    catch (err) { showToast(err.response?.data?.message || 'Lỗi xóa chương', 'error'); }
    finally { setDeleting(null); }
  };

  const confirmDeleteStory = async () => {
    setShowDeleteStoryModal(false); setDeleting('story');
    try { await storiesAPI.delete(storySlug); showToast('Đã xóa truyện!'); if (onStoryDeleted) onStoryDeleted(); onBack(); }
    catch (err) { showToast(err.response?.data?.message || 'Lỗi xóa truyện', 'error'); }
    finally { setDeleting(null); }
  };

  if (loading) return <LoadingSpinner />;
  if (!story) return <p className="text-center text-gray-400 py-8">Không tìm thấy truyện</p>;

  return (
    <div>
      <div className="flex items-center gap-3 mb-6">
        <button onClick={onBack} className={`p-2 rounded-lg ${isDark ? 'hover:bg-[#3a3d4a]' : 'hover:bg-gray-200'} transition-colors`}>← Quay lại</button>
        <h2 className={`text-xl font-bold ${textMain}`}>{story.title}</h2>
        <span className={`px-2 py-0.5 rounded text-xs font-medium ${story.status === 'completed' ? 'bg-teal-500/20 text-teal-500' : 'bg-blue-500/20 text-blue-400'}`}>{story.status === 'completed' ? 'Hoàn thành' : 'Đang ra'}</span>
      </div>
      {story.tags?.length > 0 && <div className="flex flex-wrap gap-2 mb-4">{story.tags.map(tag => { const found = TAG_OPTIONS.find(t => t.key === tag); return found ? <span key={tag} className="text-xs px-2 py-1 rounded-full bg-primary-500/20 text-primary-400">{found.label}</span> : null; })}</div>}
      <div className={`${cardBg} rounded-lg p-6 mb-6`}>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
          <div className="text-center"><p className="text-2xl font-bold text-primary-500">{story.chapterCount}</p><p className={`text-xs ${textMuted}`}>Chương</p></div>
          <div className="text-center"><p className="text-2xl font-bold text-primary-500">{story.views?.toLocaleString()}</p><p className={`text-xs ${textMuted}`}>Lượt xem</p></div>
          <div className="text-center"><p className="text-2xl font-bold text-primary-500">{story.follows?.toLocaleString()}</p><p className={`text-xs ${textMuted}`}>Theo dõi</p></div>
          <div className="text-center"><p className="text-sm font-bold text-primary-500">{story.categories?.map(c => c.name).join(', ') || '—'}</p><p className={`text-xs ${textMuted}`}>Thể loại</p></div>
        </div>
        <button onClick={() => setShowDeleteStoryModal(true)} disabled={deleting === 'story'} className="px-3 py-1.5 text-sm rounded-lg bg-red-500/20 text-red-400 hover:bg-red-500 hover:text-white transition-colors disabled:opacity-50">{deleting === 'story' ? '⏳ Đang xóa...' : '🗑️ Xóa truyện'}</button>
      </div>
      <ConfirmModal open={showDeleteStoryModal} title="Xóa truyện" message={`Bạn có chắc muốn xóa truyện "${story?.title}"? Tất cả chương sẽ bị xóa vĩnh viễn!`} confirmText="🗑️ Xóa truyện" onConfirm={confirmDeleteStory} onCancel={() => setShowDeleteStoryModal(false)} />
      <div className={`${cardBg} rounded-lg p-6 mb-6`}>
        <div className="flex items-center justify-between mb-4">
          <h3 className={`text-lg font-bold ${textMain}`}>📋 Danh sách chương ({chapters.length})</h3>
          <button onClick={() => { setEditingChapter(null); setShowChapterForm(true); }} className="btn-primary text-sm">➕ Thêm chương</button>
        </div>
        {showChapterForm && <AdminChapterForm storySlug={storySlug} chapter={editingChapter} onSave={() => { setShowChapterForm(false); setEditingChapter(null); loadData(); }} onCancel={() => { setShowChapterForm(false); setEditingChapter(null); }} />}
        <div className="space-y-1 max-h-[500px] overflow-y-auto">
          {chapters.map((ch) => (
            <div key={ch._id} className={`flex items-center justify-between px-3 py-2 rounded-lg ${hoverBg}`}>
              <div className="flex-1 min-w-0"><span className={`text-sm ${isDark ? 'text-gray-300' : 'text-gray-700'}`}><span className="font-medium">Ch.{ch.chapterNumber}</span> — {ch.title}</span><span className={`text-xs ml-2 ${textMuted}`}>{ch.views?.toLocaleString()} views</span></div>
              <div className="flex gap-1">
                {loadingChapterId === ch._id ? <span className={`text-xs px-2 py-1 ${textMuted}`}>⏳</span> : (<>
                  <button onClick={() => handleEditChapter(ch)} className="text-xs px-2 py-1 rounded bg-blue-500/20 text-blue-400 hover:bg-blue-500 hover:text-white">✏️ Sửa</button>
                  <button onClick={() => setDeleteChapterTarget(ch.slug)} disabled={deleting === ch.slug} className="text-xs px-2 py-1 rounded bg-red-500/20 text-red-400 hover:bg-red-500 hover:text-white disabled:opacity-50">{deleting === ch.slug ? '⏳' : '🗑️'}</button>
                </>)}
              </div>
            </div>
          ))}
          {chapters.length === 0 && <p className={`text-center ${textMuted} py-4`}>Chưa có chương nào</p>}
        </div>
      </div>
      <ConfirmModal open={!!deleteChapterTarget} title="Xóa chương" message="Bạn có chắc muốn xóa chương này?" confirmText="🗑️ Xóa chương" onConfirm={confirmDeleteChapter} onCancel={() => setDeleteChapterTarget(null)} />
    </div>
  );
}

// ─── Follows Tab ──────────────────────────────────
function FollowsTab() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [follows, setFollows] = useState([]);
  const [loading, setLoading] = useState(true);

  const cardBg = isDark ? 'bg-[#2a2d3a]' : 'bg-white shadow';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';

  useEffect(() => {
    if (user) {
      userAPI.getFollows().then(res => setFollows(res.data.data || [])).catch(() => {}).finally(() => setLoading(false));
    }
  }, [user]);

  const handleUnfollow = async (storyId) => {
    try { await userAPI.unfollow(storyId); setFollows(prev => prev.filter(s => s._id !== storyId)); showToast('Đã bỏ theo dõi'); }
    catch (err) { showToast('Lỗi', 'error'); }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div>
      {follows.length === 0 ? (
        <div className={`text-center py-12 ${textMuted}`}>
          <FiBookmark size={48} className="mx-auto mb-4 opacity-50" />
          <p className="text-lg mb-2">Chưa theo dõi truyện nào</p>
          <Link to="/danh-sach" className="text-primary-500 hover:text-primary-400">Khám phá truyện ngay →</Link>
        </div>
      ) : (
        <div>
          <p className={`text-sm ${textMuted} mb-4`}>{follows.length} truyện đang theo dõi</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {follows.map(story => (
              <div key={story._id} className="relative group">
                <StoryCard story={story} />
                <button onClick={() => handleUnfollow(story._id)} className="absolute top-2 right-2 p-1.5 rounded-full bg-red-500/80 text-white opacity-0 group-hover:opacity-100 transition-opacity" title="Bỏ theo dõi">
                  <FiTrash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── History Tab ──────────────────────────────────
function HistoryTab() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  const cardBg = isDark ? 'bg-[#2a2d3a]' : 'bg-white shadow';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';
  const hoverBg = isDark ? 'hover:bg-[#1a1d29]' : 'hover:bg-gray-50';
  const border = isDark ? 'border-gray-700' : 'border-gray-200';

  useEffect(() => {
    if (user) {
      userAPI.getHistory().then(res => setHistory(res.data.data || [])).catch(() => {}).finally(() => setLoading(false));
    }
  }, [user]);

  const handleClearHistory = async () => {
    try { await userAPI.clearHistory(); setHistory([]); showToast('Đã xóa lịch sử'); }
    catch (err) { showToast('Lỗi', 'error'); }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div>
      {history.length > 0 && (
        <div className="flex justify-end mb-4">
          <button onClick={handleClearHistory} className="text-sm text-red-500 hover:text-red-400 flex items-center gap-1"><FiTrash2 size={14} /> Xóa lịch sử</button>
        </div>
      )}
      {history.length === 0 ? (
        <div className={`text-center py-12 ${textMuted}`}>
          <FiClock size={48} className="mx-auto mb-4 opacity-50" />
          <p className="text-lg mb-2">Chưa có lịch sử đọc</p>
          <Link to="/danh-sach" className="text-primary-500 hover:text-primary-400">Bắt đầu đọc ngay →</Link>
        </div>
      ) : (
        <div className={`${cardBg} rounded-lg overflow-hidden`}>
          {history.map(item => (
            <Link key={item._id} to={item.storyId && item.chapterId ? `/truyen/${item.storyId.slug}/${item.chapterId.slug}` : '#'}
              className={`flex items-center gap-4 px-4 py-3 ${hoverBg} border-b ${border} last:border-0`}>
              <div className={`w-12 h-16 shrink-0 rounded overflow-hidden ${isDark ? 'bg-[#3a3d4a]' : 'bg-gray-200'}`}>
                {item.storyId?.coverImage ? <img src={item.storyId.coverImage} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-xs text-gray-400">📖</div>}
              </div>
              <div className="flex-1 min-w-0">
                <p className={`text-sm font-medium truncate ${textMain}`}>{item.storyId?.title || '—'}</p>
                <p className={`text-xs ${textMuted}`}>{item.chapterId?.title || `Chương ${item.chapterNumber}`}</p>
              </div>
              <span className={`text-xs ${textMuted} shrink-0`}>{new Date(item.updatedAt).toLocaleDateString('vi-VN')}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── DMCA Tab ──────────────────────────────────
function DMCATab() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(null);
  const [note, setNote] = useState('');
  const [filter, setFilter] = useState('all');

  const cardBg = isDark ? 'bg-[#2a2d3a]' : 'bg-white shadow';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';
  const border = isDark ? 'border-gray-700' : 'border-gray-200';

  const loadReports = async () => {
    try {
      const res = await fetch('/api/dmca', {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      const data = await res.json();
      setReports(data.data || []);
    } catch { showToast('Lỗi tải báo cáo', 'error'); }
    finally { setLoading(false); }
  };

  useEffect(() => { loadReports(); }, []);

  const updateStatus = async (id, status, noteText) => {
    setUpdating(id);
    try {
      const res = await fetch(`/api/dmca/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
        body: JSON.stringify({ status, note: noteText || undefined })
      });
      const data = await res.json();
      if (data.success) {
        setReports(prev => prev.map(r => r._id === id ? { ...r, status, note: noteText || r.note, ...(status === 'resolved' || status === 'rejected' ? { resolvedAt: new Date() } : {}) } : r));
        showToast(`Đã cập nhật: ${status === 'resolved' ? 'Đã giải quyết' : status === 'rejected' ? 'Đã từ chối' : status === 'reviewing' ? 'Đang xem xét' : status}`);
      } else { showToast(data.message || 'Lỗi cập nhật', 'error'); }
    } catch { showToast('Lỗi kết nối', 'error'); }
    finally { setUpdating(null); setNote(''); }
  };

  const statusConfig = {
    pending: { label: 'Chờ xử lý', color: 'bg-yellow-500/20 text-yellow-400', dot: 'bg-yellow-400' },
    reviewing: { label: 'Đang xem xét', color: 'bg-blue-500/20 text-blue-400', dot: 'bg-blue-400' },
    resolved: { label: 'Đã giải quyết', color: 'bg-green-500/20 text-green-400', dot: 'bg-green-400' },
    rejected: { label: 'Đã từ chối', color: 'bg-red-500/20 text-red-400', dot: 'bg-red-400' },
  };

  const typeConfig = {
    copyright: 'Vi phạm bản quyền',
    plagiarism: 'Đạo văn',
    inappropriate: 'Nội dung không phù hợp',
    other: 'Khác',
  };

  const filtered = filter === 'all' ? reports : reports.filter(r => r.status === filter);
  const counts = { all: reports.length, pending: 0, reviewing: 0, resolved: 0, rejected: 0 };
  reports.forEach(r => { if (counts[r.status] !== undefined) counts[r.status]++; });

  if (loading) return <LoadingSpinner />;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className={`text-2xl font-bold ${textMain}`}>Báo cáo bản quyền</h1>
        <span className={`text-sm ${textMuted}`}>{reports.length} báo cáo</span>
      </div>

      {/* Filter tabs */}
      <div className={`flex gap-2 mb-6 flex-wrap`}>
        {['all', 'pending', 'reviewing', 'resolved', 'rejected'].map(key => (
          <button key={key} onClick={() => setFilter(key)}
            className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
              filter === key
                ? 'bg-primary-500 text-white'
                : isDark ? 'bg-[#3a3d4a] text-gray-400 hover:bg-[#4a4d5a]' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}>
            {key === 'all' ? 'Tất cả' : statusConfig[key].label} ({key === 'all' ? reports.length : counts[key]})
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className={`text-center py-12 ${textMuted}`}>
          <p className="text-lg mb-2">Không có báo cáo nào</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map(report => {
            const sc = statusConfig[report.status] || statusConfig.pending;
            const isUpdating = updating === report._id;
            return (
              <div key={report._id} className={`${cardBg} rounded-lg p-5 border ${border}`}>
                {/* Header */}
                <div className="flex items-start justify-between gap-4 mb-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${sc.color}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${sc.dot}`}></span>
                        {sc.label}
                      </span>
                      <span className={`text-xs ${textMuted}`}>{typeConfig[report.type] || report.type}</span>
                    </div>
                    <p className={`font-medium ${textMain} truncate`}>{report.name} · {report.email}</p>
                  </div>
                  <span className={`text-xs ${textMuted} shrink-0`}>{new Date(report.createdAt).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                </div>

                {/* Story URL */}
                <div className="mb-3">
                  <span className={`text-xs ${textMuted}`}>URL:</span>{' '}
                  <a href={report.storyUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-primary-400 hover:text-primary-300 break-all">{report.storyUrl}</a>
                </div>

                {/* Description */}
                <div className={`text-sm ${textMuted} mb-4 p-3 rounded-lg ${isDark ? 'bg-[#1a1d29]' : 'bg-gray-50'} whitespace-pre-wrap`}>{report.description}</div>

                {/* Note */}
                {report.note && (
                  <div className={`text-sm mb-3 p-2 rounded ${isDark ? 'bg-[#1a1d29] border border-gray-700' : 'bg-yellow-50 border border-yellow-200'}`}>
                    <span className={`text-xs font-medium ${isDark ? 'text-yellow-400' : 'text-yellow-600'}`}>Ghi chú:</span>{' '}
                    <span className={textMuted}>{report.note}</span>
                  </div>
                )}

                {/* Resolved date */}
                {report.resolvedAt && (
                  <p className={`text-xs ${textMuted} mb-3`}>Xử lý lúc: {new Date(report.resolvedAt).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
                )}

                {/* Actions */}
                {report.status !== 'resolved' && report.status !== 'rejected' && (
                  <div className="flex items-center gap-2 flex-wrap">
                    {report.status === 'pending' && (
                      <button onClick={() => updateStatus(report._id, 'reviewing')} disabled={isUpdating}
                        className="px-3 py-1.5 rounded-lg text-sm bg-blue-500 hover:bg-blue-600 text-white disabled:opacity-50 transition-colors">
                        {isUpdating ? '...' : '👀 Đang xem xét'}
                      </button>
                    )}
                    <button onClick={() => updateStatus(report._id, 'resolved', note)} disabled={isUpdating}
                      className="px-3 py-1.5 rounded-lg text-sm bg-green-500 hover:bg-green-600 text-white disabled:opacity-50 transition-colors">
                      {isUpdating ? '...' : '✅ Đã giải quyết'}
                    </button>
                    <button onClick={() => updateStatus(report._id, 'rejected', note)} disabled={isUpdating}
                      className="px-3 py-1.5 rounded-lg text-sm bg-red-500 hover:bg-red-600 text-white disabled:opacity-50 transition-colors">
                      {isUpdating ? '...' : '❌ Từ chối'}
                    </button>
                    <input type="text" value={updating === report._id ? note : ''} onChange={e => setNote(e.target.value)} placeholder="Ghi chú..."
                      className={`flex-1 min-w-[200px] px-3 py-1.5 rounded-lg text-sm ${isDark ? 'bg-[#1a1d29] border border-gray-700 text-white' : 'bg-white border border-gray-300 text-gray-900'} focus:outline-none focus:ring-1 focus:ring-primary-500`} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Admin Page ──────────────────────────────────
function StatisticsTab() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  const cardBg = isDark ? 'bg-[#2a2d3a]' : 'bg-white shadow';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';
  const border = isDark ? 'border-gray-700' : 'border-gray-200';

  useEffect(() => {
    statsAPI.getDashboard().then(res => setStats(res.data.data)).catch(() => {}).finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner />;
  if (!stats) return <p className={`text-center ${textMuted} py-8`}>Không thể tải thống kê</p>;

  const formatNum = (n) => {
    if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
    if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
    return (n || 0).toLocaleString('vi-VN');
  };

  const statCards = [
    { label: 'Tổng truyện', value: stats.totalStories, icon: '📚', color: 'from-blue-500 to-blue-600' },
    { label: 'Tổng chương', value: stats.totalChapters, icon: '📖', color: 'from-purple-500 to-purple-600' },
    { label: 'Tổng views', value: stats.totalViews, icon: '👁️', color: 'from-green-500 to-green-600' },
    { label: 'Từ đã viết', value: stats.totalWords, icon: '✍️', color: 'from-orange-500 to-orange-600' },
    { label: 'Người dùng', value: stats.totalUsers, icon: '👤', color: 'from-pink-500 to-pink-600' },
    { label: 'Theo dõi', value: stats.totalFollows, icon: '❤️', color: 'from-red-500 to-red-600' },
  ];

  return (
    <div>
      {/* Overview Cards */}
      <h2 className={`text-xl font-bold ${textMain} mb-4`}>📊 Tổng quan</h2>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-8">
        {statCards.map(card => (
          <div key={card.label} className={`${cardBg} rounded-xl p-4 border ${border} hover:shadow-lg transition-shadow`}>
            <div className="text-2xl mb-1">{card.icon}</div>
            <p className={`text-xl font-bold ${textMain}`}>{formatNum(card.value)}</p>
            <p className={`text-xs ${textMuted}`}>{card.label}</p>
          </div>
        ))}
      </div>

      {/* Status Breakdown */}
      <h2 className={`text-xl font-bold ${textMain} mb-4`}>📈 Trạng thái truyện</h2>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <div className={`${cardBg} rounded-xl p-5 border ${border}`}>
          <div className="flex items-center justify-between mb-2">
            <span className={`text-sm ${textMuted}`}>✅ Hoàn thành</span>
            <span className="text-lg font-bold text-teal-500">{stats.completedStories}</span>
          </div>
          <div className={`w-full h-2 rounded-full ${isDark ? 'bg-gray-700' : 'bg-gray-200'}`}>
            <div className="h-2 rounded-full bg-teal-500" style={{ width: `${stats.totalStories ? (stats.completedStories / stats.totalStories * 100) : 0}%` }} />
          </div>
          <p className={`text-xs ${textMuted} mt-1`}>{stats.totalStories ? (stats.completedStories / stats.totalStories * 100).toFixed(1) : 0}% tổng truyện</p>
        </div>
        <div className={`${cardBg} rounded-xl p-5 border ${border}`}>
          <div className="flex items-center justify-between mb-2">
            <span className={`text-sm ${textMuted}`}>📝 Đang ra</span>
            <span className="text-lg font-bold text-blue-400">{stats.ongoingStories}</span>
          </div>
          <div className={`w-full h-2 rounded-full ${isDark ? 'bg-gray-700' : 'bg-gray-200'}`}>
            <div className="h-2 rounded-full bg-blue-500" style={{ width: `${stats.totalStories ? (stats.ongoingStories / stats.totalStories * 100) : 0}%` }} />
          </div>
          <p className={`text-xs ${textMuted} mt-1`}>{stats.totalStories ? (stats.ongoingStories / stats.totalStories * 100).toFixed(1) : 0}% tổng truyện</p>
        </div>
        <div className={`${cardBg} rounded-xl p-5 border ${border}`}>
          <div className="flex items-center justify-between mb-2">
            <span className={`text-sm ${textMuted}`}>🆕 Mới tuần này</span>
            <span className="text-lg font-bold text-primary-400">{stats.newThisWeek}</span>
          </div>
          <div className={`w-full h-2 rounded-full ${isDark ? 'bg-gray-700' : 'bg-gray-200'}`}>
            <div className="h-2 rounded-full bg-primary-500" style={{ width: `${stats.totalStories ? (stats.newThisWeek / stats.totalStories * 100) : 0}%` }} />
          </div>
          <p className={`text-xs ${textMuted} mt-1`}>Cập nhật 7 ngày qua: {stats.recentlyUpdated}</p>
        </div>
      </div>

      {/* Two column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        {/* By Category */}
        <div>
          <h2 className={`text-xl font-bold ${textMain} mb-4`}>📂 Truyện theo thể loại</h2>
          <div className={`${cardBg} rounded-xl border ${border} overflow-hidden`}>
            <div className={`px-4 py-3 ${isDark ? 'bg-[#1a1d29]' : 'bg-gray-50'} flex justify-between`}>
              <span className={`text-xs font-medium uppercase ${textMuted}`}>Thể loại</span>
              <span className={`text-xs font-medium uppercase ${textMuted}`}>Số truyện</span>
            </div>
            {stats.storiesByCategory.length === 0 && <p className={`text-center ${textMuted} py-6 text-sm`}>Chưa có dữ liệu</p>}
            {stats.storiesByCategory.map(cat => (
              <div key={cat._id} className={`flex items-center justify-between px-4 py-2.5 ${isDark ? 'hover:bg-[#1a1d29]' : 'hover:bg-gray-50'} border-b ${border} last:border-0`}>
                <span className={`text-sm ${textMain}`}>{cat.name}</span>
                <div className="flex items-center gap-2 min-w-[120px] justify-end">
                  <div className={`w-24 h-1.5 rounded-full ${isDark ? 'bg-gray-700' : 'bg-gray-200'} overflow-hidden`}>
                    <div className="h-1.5 rounded-full bg-primary-500" style={{ width: `${stats.totalStories ? Math.min(cat.count / stats.totalStories * 100, 100) : 0}%` }} />
                  </div>
                  <span className={`text-sm font-medium ${isDark ? 'text-gray-300' : 'text-gray-700'} min-w-[32px] text-right`}>{cat.count}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* By Tag */}
        <div>
          <h2 className={`text-xl font-bold ${textMain} mb-4`}>🏷️ Truyện theo chuyên mục</h2>
          <div className={`${cardBg} rounded-xl border ${border} overflow-hidden`}>
            <div className={`px-4 py-3 ${isDark ? 'bg-[#1a1d29]' : 'bg-gray-50'} flex justify-between`}>
              <span className={`text-xs font-medium uppercase ${textMuted}`}>Chuyên mục</span>
              <span className={`text-xs font-medium uppercase ${textMuted}`}>Số truyện</span>
            </div>
            {stats.storiesByTag.length === 0 && <p className={`text-center ${textMuted} py-6 text-sm`}>Chưa có dữ liệu</p>}
            {stats.storiesByTag.map(tag => (
              <div key={tag.key} className={`flex items-center justify-between px-4 py-2.5 ${isDark ? 'hover:bg-[#1a1d29]' : 'hover:bg-gray-50'} border-b ${border} last:border-0`}>
                <span className="text-sm">{tag.label}</span>
                <div className="flex items-center gap-2 min-w-[120px] justify-end">
                  <div className={`w-24 h-1.5 rounded-full ${isDark ? 'bg-gray-700' : 'bg-gray-200'} overflow-hidden`}>
                    <div className="h-1.5 rounded-full bg-yellow-500" style={{ width: `${stats.totalStories ? Math.min(tag.count / stats.totalStories * 100, 100) : 0}%` }} />
                  </div>
                  <span className={`text-sm font-medium ${isDark ? 'text-gray-300' : 'text-gray-700'} min-w-[32px] text-right`}>{tag.count}</span>
                </div>
              </div>
            ))}
            {stats.storiesNoTag > 0 && (
              <div className={`flex items-center justify-between px-4 py-2.5 ${isDark ? 'hover:bg-[#1a1d29]' : 'hover:bg-gray-50'}`}>
                <span className={`text-sm ${textMuted}`}>Chưa gắn chuyên mục</span>
                <span className={`text-sm font-medium ${textMuted}`}>{stats.storiesNoTag}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Growth Charts */}
      {(stats.monthlyGrowth?.length > 0 || stats.monthlyChapterGrowth?.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          <div>
            <h2 className={`text-xl font-bold ${textMain} mb-4`}>📈 Truyện mới theo tháng</h2>
            <div className={`${cardBg} rounded-xl border ${border} p-4`}>
              {stats.monthlyGrowth?.length > 0 ? (() => {
                const maxCount = Math.max(...stats.monthlyGrowth.map(m => m.count), 1);
                return (
                  <div className="flex items-end gap-2 h-40">
                    {stats.monthlyGrowth.map(m => (
                      <div key={m._id} className="flex-1 flex flex-col items-center justify-end h-full">
                        <span className={`text-xs font-medium ${textMain}`}>{m.count}</span>
                        <div className="w-full bg-primary-500 rounded-t" style={{ height: `${(m.count / maxCount) * 100}%`, minHeight: '4px' }} />
                        <span className={`text-[10px] ${textMuted} mt-1`}>{m._id.slice(5)}</span>
                      </div>
                    ))}
                  </div>
                );
              })() : <p className={`text-center ${textMuted} py-6 text-sm`}>Chưa có dữ liệu</p>}
            </div>
          </div>
          <div>
            <h2 className={`text-xl font-bold ${textMain} mb-4`}>📖 Chương mới theo tháng</h2>
            <div className={`${cardBg} rounded-xl border ${border} p-4`}>
              {stats.monthlyChapterGrowth?.length > 0 ? (() => {
                const maxCount = Math.max(...stats.monthlyChapterGrowth.map(m => m.count), 1);
                return (
                  <div className="flex items-end gap-2 h-40">
                    {stats.monthlyChapterGrowth.map(m => (
                      <div key={m._id} className="flex-1 flex flex-col items-center justify-end h-full">
                        <span className={`text-xs font-medium ${textMain}`}>{formatNum(m.count)}</span>
                        <div className="w-full bg-purple-500 rounded-t" style={{ height: `${(m.count / maxCount) * 100}%`, minHeight: '4px' }} />
                        <span className={`text-[10px] ${textMuted} mt-1`}>{m._id.slice(5)}</span>
                      </div>
                    ))}
                  </div>
                );
              })() : <p className={`text-center ${textMuted} py-6 text-sm`}>Chưa có dữ liệu</p>}
            </div>
          </div>
        </div>
      )}

      {/* Top Stories */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top by Views */}
        <div>
          <h2 className={`text-xl font-bold ${textMain} mb-4`}>👁️ Top truyện xem nhiều</h2>
          <div className={`${cardBg} rounded-xl border ${border} overflow-hidden`}>
            {stats.topStories?.slice(0, 10).map((s, i) => (
              <div key={s._id} className={`flex items-center gap-3 px-4 py-2.5 ${isDark ? 'hover:bg-[#1a1d29]' : 'hover:bg-gray-50'} border-b ${border} last:border-0`}>
                <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${i < 3 ? 'bg-primary-500 text-white' : isDark ? 'bg-[#3a3d4a] text-gray-300' : 'bg-gray-200 text-gray-600'}`}>{i + 1}</span>
                <div className="flex-1 min-w-0">
                  <p className={`text-sm font-medium truncate ${textMain}`}>{s.title}</p>
                  <p className={`text-xs ${textMuted}`}>{s.author} · {s.chapterCount} chương</p>
                </div>
                <span className={`text-sm font-medium ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>{formatNum(s.views)}</span>
              </div>
            ))}
            {(!stats.topStories || stats.topStories.length === 0) && <p className={`text-center ${textMuted} py-6 text-sm`}>Chưa có dữ liệu</p>}
          </div>
        </div>

        {/* Top by Chapters */}
        <div>
          <h2 className={`text-xl font-bold ${textMain} mb-4`}>📚 Top truyện nhiều chương</h2>
          <div className={`${cardBg} rounded-xl border ${border} overflow-hidden`}>
            {stats.topChapterStories?.slice(0, 10).map((s, i) => (
              <div key={s._id} className={`flex items-center gap-3 px-4 py-2.5 ${isDark ? 'hover:bg-[#1a1d29]' : 'hover:bg-gray-50'} border-b ${border} last:border-0`}>
                <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${i < 3 ? 'bg-purple-500 text-white' : isDark ? 'bg-[#3a3d4a] text-gray-300' : 'bg-gray-200 text-gray-600'}`}>{i + 1}</span>
                <div className="flex-1 min-w-0">
                  <p className={`text-sm font-medium truncate ${textMain}`}>{s.title}</p>
                  <p className={`text-xs ${textMuted}`}>{s.author} · {s.views?.toLocaleString()} views</p>
                </div>
                <span className={`text-sm font-medium ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>{s.chapterCount} chương</span>
              </div>
            ))}
            {(!stats.topChapterStories || stats.topChapterStories.length === 0) && <p className={`text-center ${textMuted} py-6 text-sm`}>Chưa có dữ liệu</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Crawl Log Tab ──────────────────────────────────
// ─── Crawl Tab ──────────────────────────────────

function CrawlLogTab() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [triggering, setTriggering] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);
  const [selectedLog, setSelectedLog] = useState(null);
  const [activeCrawl, setActiveCrawl] = useState(null);
  const [source, setSource] = useState('truyenfull');
  const [mode, setMode] = useState('update');
  const [crawlTab, setCrawlTab] = useState('manager'); // manager | url | stories | search
  const [urlInput, setUrlInput] = useState('');
  const [maxChapters, setMaxChapters] = useState(0);
  const [crawlingUrl, setCrawlingUrl] = useState(false);
  const [storySearch, setStorySearch] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [storiesList, setStoriesList] = useState([]);
  const [storiesPagination, setStoriesPagination] = useState(null);
  const [storiesPage, setStoriesPage] = useState(1);
  const [storiesFilter, setStoriesFilter] = useState('');
  const [storiesSort, setStoriesSort] = useState('title');

  const cardBg = isDark ? 'bg-[#2a2d3a]' : 'bg-white shadow';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';
  const border = isDark ? 'border-gray-700' : 'border-gray-200';

  const loadLogs = async (p = 1) => {
    try {
      const res = await adminAPI.getCrawlLogs({ page: p, limit: 10 });
      setLogs(res.data.data);
      setPagination(res.data.pagination);
      setPage(p);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  const checkActive = async () => {
    try {
      const res = await adminAPI.getActiveCrawl();
      setActiveCrawl(res.data.data);
    } catch (err) { console.error(err); }
  };

  const loadStories = async (p = 1) => {
    try {
      const res = await adminAPI.getStories({ page: p, limit: 30, source: storiesFilter, sort: storiesSort });
      setStoriesList(res.data.data);
      setStoriesPagination(res.data.pagination);
      setStoriesPage(p);
    } catch (err) { console.error(err); }
  };

  const searchStories = async (q) => {
    if (!q || q.length < 2) { setSearchResults([]); return; }
    setSearchLoading(true);
    try {
      const res = await adminAPI.searchStories({ q, limit: 20 });
      setSearchResults(res.data.data);
    } catch (err) { console.error(err); }
    finally { setSearchLoading(false); }
  };

  useEffect(() => { loadLogs(); checkActive(); }, []);

  // Load stories list when switching to stories tab
  useEffect(() => { if (crawlTab === 'stories') loadStories(1); }, [crawlTab]);

  // Poll active crawl every 5s
  useEffect(() => {
    if (!activeCrawl) return;
    const interval = setInterval(async () => {
      await checkActive();
      await loadLogs(page);
    }, 5000);
    return () => clearInterval(interval);
  }, [activeCrawl ? activeCrawl._id : null, page]);

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => searchStories(storySearch), 400);
    return () => clearTimeout(timer);
  }, [storySearch]);

  const handleTrigger = async () => {
    if (triggering) return;
    setTriggering(true);
    try {
      await adminAPI.triggerCrawl({ mode, source });
      showToast('🚀 Đã bắt đầu crawl từ ' + (source === 'truyenfull' ? 'Truyện Full' : 'mtruyenhay'), 'success');
      setTimeout(() => { loadLogs(1); checkActive(); }, 2000);
    } catch (err) {
      showToast(err.response?.data?.message || 'Lỗi khi trigger crawl', 'error');
    } finally { setTriggering(false); }
  };

  const handleCrawlUrl = async () => {
    if (!urlInput.trim()) { showToast('Vui lòng nhập URL', 'error'); return; }
    setCrawlingUrl(true);
    try {
      await adminAPI.crawlUrl({ url: urlInput.trim(), maxChapters });
      showToast('🚀 Đã bắt đầu crawl URL!', 'success');
      setUrlInput('');
      setCrawlTab('manager');
      setTimeout(() => { loadLogs(1); checkActive(); }, 2000);
    } catch (err) {
      showToast(err.response?.data?.message || 'Lỗi khi crawl URL', 'error');
    } finally { setCrawlingUrl(false); }
  };

  const handleStop = async () => {
    if (stopping) return;
    setStopping(true);
    try {
      await adminAPI.stopCrawl();
      showToast('🛑 Đã dừng crawl', 'success');
      setActiveCrawl(null);
      setTimeout(() => { loadLogs(page); }, 2000);
    } catch (err) {
      showToast(err.response?.data?.message || 'Lỗi khi dừng crawl', 'error');
    } finally { setStopping(false); }
  };

  const formatDuration = (sec) => {
    if (!sec) return '-';
    if (sec < 60) return sec + 's';
    return Math.floor(sec / 60) + 'm ' + (sec % 60) + 's';
  };

  const statusBadge = (s) => {
    if (s === 'completed') return 'bg-green-500/20 text-green-400';
    if (s === 'running') return 'bg-yellow-500/20 text-yellow-400';
    if (s === 'failed') return 'bg-red-500/20 text-red-400';
    if (s === 'stopped') return 'bg-orange-500/20 text-orange-400';
    return 'bg-gray-500/20 text-gray-400';
  };

  const statusLabel = (s) => {
    if (s === 'running') return '⏳ Running';
    if (s === 'completed') return '✅ Completed';
    if (s === 'failed') return '❌ Failed';
    if (s === 'stopped') return '🛑 Stopped';
    return s;
  };

  const sourceLabel = (s) => s === 'truyenfull' ? '📚 Truyện Full' : '🌐 mtruyenhay';

  if (loading) return <LoadingSpinner />;

  const crawlTabs = [
    { key: 'manager', label: '📋 Manager', icon: '📋' },
    { key: 'url', label: '🔗 Crawl URL', icon: '🔗' },
    { key: 'stories', label: '📚 Stories', icon: '📚' },
    { key: 'search', label: '🔍 Search', icon: '🔍' },
  ];

  return (
    <div>
      {/* Sub tabs */}
      <div className={'flex gap-2 mb-4 overflow-x-auto pb-1'}>
        {crawlTabs.map(t => (
          <button key={t.key} onClick={() => setCrawlTab(t.key)}
            className={'px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ' +
              (crawlTab === t.key
                ? 'bg-primary-500 text-white'
                : isDark ? 'bg-[#1a1d29] text-gray-300 hover:bg-[#2a2d3a]' : 'bg-gray-100 text-gray-600 hover:bg-gray-200')}>
            {t.label}
          </button>
        ))}
      </div>

      {/* ─── URL CRAWL TAB ─── */}
      {crawlTab === 'url' && (
        <div className={cardBg + ' rounded-xl p-6 mb-6'}>
          <h3 className={'text-lg font-bold mb-4 ' + textMain}>🔗 Crawl từ URL</h3>
          <p className={'text-sm mb-4 ' + textMuted}>
            Nhập link truyện hoặc danh sách truyện từ truyenfull.today để crawl về website.
            Hỗ trợ link 1 truyện hoặc trang danh sách (truyện hot, thể loại...).
          </p>

          <div className="flex flex-col sm:flex-row gap-3 mb-4">
            <input
              type="url"
              value={urlInput}
              onChange={e => setUrlInput(e.target.value)}
              placeholder="https://truyenfull.today/than-dao-dan-ton-6060282/"
              className={'flex-1 px-4 py-3 rounded-lg border text-sm ' +
                (isDark ? 'bg-[#1a1d29] border-gray-600 text-white placeholder-gray-500' : 'bg-gray-50 border-gray-300 text-gray-900 placeholder-gray-400')}
            />
            <button onClick={handleCrawlUrl} disabled={crawlingUrl || !!activeCrawl}
              className="btn-primary flex items-center gap-2 whitespace-nowrap disabled:opacity-50">
              {crawlingUrl ? '⏳ Đang bắt đầu...' : '🚀 Crawl URL'}
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center mb-3">
            <label className={'text-sm ' + textMuted}>Số chương tối đa mỗi truyện:</label>
            <select value={maxChapters} onChange={e => setMaxChapters(parseInt(e.target.value))}
              className={'text-sm px-3 py-2 rounded-lg border ' +
                (isDark ? 'bg-[#1a1d29] border-gray-600 text-white' : 'bg-gray-100 border-gray-300 text-gray-700')}>
              <option value={0}>Tất cả</option>
              <option value={20}>20 chương</option>
              <option value={50}>50 chương</option>
              <option value={100}>100 chương</option>
              <option value={200}>200 chương</option>
            </select>
          </div>

          <div className={'text-xs p-3 rounded-lg ' + (isDark ? 'bg-[#1a1d29]' : 'bg-gray-50')}>
            <p className={'font-medium mb-1 ' + textMain}>💡 Hướng dẫn:</p>
            <ul className={'list-disc list-inside space-y-1 ' + textMuted}>
              <li><strong>Link 1 truyện:</strong> https://truyenfull.today/ten-truyen/</li>
              <li><strong>Link danh sách:</strong> https://truyenfull.today/danh-sach/truyen-hot/</li>
              <li><strong>Link thể loại:</strong> https://truyenfull.today/the-loai/tien-hiep/</li>
              <li>Truyện đã có trong DB sẽ được bỏ qua (không crawl lại)</li>
              <li>Hệ thống tự động strip ID truyenfull để tránh trùng</li>
            </ul>
          </div>

          {activeCrawl && (
            <div className={(isDark ? 'bg-yellow-500/10 border-yellow-500/30' : 'bg-yellow-50 border-yellow-200') + ' border rounded-xl p-4 mt-4'}>
              <div className="flex items-center gap-3 mb-2">
                <div className="w-3 h-3 rounded-full bg-yellow-400 animate-pulse" />
                <span className={'font-bold ' + (isDark ? 'text-yellow-300' : 'text-yellow-700')}>
                  Đang crawl: {activeCrawl.mode === 'url' ? 'URL Mode' : sourceLabel(activeCrawl.source)}
                </span>
                <span className={'text-xs ' + textMuted}>
                  Bắt đầu: {new Date(activeCrawl.startedAt).toLocaleTimeString('vi-VN')}
                </span>
              </div>
              {activeCrawl.activeProgress?.currentStory && (
                <div className={'text-sm ' + textMuted}>
                  📖 <strong className={textMain}>{activeCrawl.activeProgress.currentStory}</strong>
                  {activeCrawl.activeProgress.currentStoryTitle && ` — ${activeCrawl.activeProgress.currentStoryTitle}`}
                  {activeCrawl.activeProgress.storiesProcessed > 0 && (
                    <span className="ml-3">✅ {activeCrawl.activeProgress.storiesProcessed} truyện</span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ─── STORIES LIST TAB ─── */}
      {crawlTab === 'stories' && (
        <div>
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-4">
            <h3 className={'text-lg font-bold ' + textMain}>📚 Danh sách truyện</h3>
            <div className="flex items-center gap-2 flex-wrap">
              <select value={storiesFilter} onChange={e => { setStoriesFilter(e.target.value); loadStories(1); }}
                className={'text-sm px-3 py-2 rounded-lg border ' + (isDark ? 'bg-[#1a1d29] border-gray-600 text-white' : 'bg-gray-100 border-gray-300 text-gray-700')}>
                <option value="">Tất cả nguồn</option>
                <option value="truyenfull">📚 Truyện Full</option>
                <option value="mtruyenhay">🌐 mtruyenhay</option>
              </select>
              <select value={storiesSort} onChange={e => { setStoriesSort(e.target.value); loadStories(1); }}
                className={'text-sm px-3 py-2 rounded-lg border ' + (isDark ? 'bg-[#1a1d29] border-gray-600 text-white' : 'bg-gray-100 border-gray-300 text-gray-700')}>
                <option value="title">Theo tên</option>
                <option value="newest">Mới nhất</option>
                <option value="chapters">Nhiều chương</option>
                <option value="views">Nhiều view</option>
              </select>
              <button onClick={() => loadStories(storiesPage)}
                className={'text-sm px-3 py-2 rounded-lg ' + (isDark ? 'bg-[#1a1d29] text-gray-300' : 'bg-gray-100 text-gray-600')}>
                🔄
              </button>
            </div>
          </div>

          {/* Stories table */}
          <div className={'rounded-xl border overflow-hidden ' + (isDark ? 'border-gray-700' : 'border-gray-200')}>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className={isDark ? 'bg-[#1a1d29]' : 'bg-gray-50'}>
                  <tr>
                    <th className={'text-left px-4 py-3 ' + textMuted}>Truyện</th>
                    <th className={'text-left px-4 py-3 ' + textMuted}>Tác giả</th>
                    <th className={'text-center px-4 py-3 ' + textMuted}>Chương</th>
                    <th className={'text-center px-4 py-3 ' + textMuted}>Nguồn</th>
                    <th className={'text-center px-4 py-3 ' + textMuted}>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {storiesList.map(s => (
                    <tr key={s._id} className={'border-t ' + border + (isDark ? ' hover:bg-[#1a1d29]' : ' hover:bg-gray-50')}>
                      <td className="px-4 py-2">
                        <div className="flex items-center gap-2">
                          {s.coverImage ? (
                            <img src={s.coverImage} alt="" className="w-8 h-10 object-cover rounded" />
                          ) : (
                            <div className="w-8 h-10 bg-gray-300 dark:bg-gray-600 rounded flex items-center justify-center text-xs">📄</div>
                          )}
                          <div>
                            <div className={'font-medium ' + textMain}>{s.title}</div>
                            <div className={'text-xs ' + textMuted}>{s.slug}</div>
                          </div>
                        </div>
                      </td>
                      <td className={'px-4 py-2 ' + textMuted}>{s.author}</td>
                      <td className={'text-center px-4 py-2 ' + textMain}>{s.chapterCount || 0}</td>
                      <td className="text-center px-4 py-2">
                        <span className={'text-xs px-2 py-1 rounded ' + (s.crawlSource === 'truyenfull' ? 'bg-blue-500/20 text-blue-400' : 'bg-green-500/20 text-green-400')}>
                          {s.crawlSource === 'truyenfull' ? '📚 TF' : '🌐 MT'}
                        </span>
                      </td>
                      <td className="text-center px-4 py-2">
                        <span className={'text-xs px-2 py-1 rounded ' + (s.status === 'completed' ? 'bg-green-500/20 text-green-400' : 'bg-yellow-500/20 text-yellow-400')}>
                          {s.status === 'completed' ? '✅ Full' : '📝 Ongoing'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pagination */}
          {storiesPagination && storiesPagination.totalPages > 1 && (
            <div className="flex justify-center gap-2 mt-4">
              <button onClick={() => loadStories(storiesPage - 1)} disabled={storiesPage <= 1}
                className={'px-3 py-1 rounded ' + (isDark ? 'bg-[#1a1d29] text-gray-300' : 'bg-gray-100 text-gray-600') + ' disabled:opacity-50'}>
                ← Trước
              </button>
              <span className={'px-3 py-1 ' + textMuted}>
                {storiesPage}/{storiesPagination.totalPages}
              </span>
              <button onClick={() => loadStories(storiesPage + 1)} disabled={storiesPage >= storiesPagination.totalPages}
                className={'px-3 py-1 rounded ' + (isDark ? 'bg-[#1a1d29] text-gray-300' : 'bg-gray-100 text-gray-600') + ' disabled:opacity-50'}>
                Sau →
              </button>
            </div>
          )}
        </div>
      )}

      {/* ─── SEARCH TAB ─── */}
      {crawlTab === 'search' && (
        <div>
          <h3 className={'text-lg font-bold mb-4 ' + textMain}>🔍 Tìm kiếm truyện</h3>
          <input
            type="text"
            value={storySearch}
            onChange={e => setStorySearch(e.target.value)}
            placeholder="Nhập tên truyện, slug, hoặc tác giả..."
            className={'w-full px-4 py-3 rounded-lg border text-sm mb-4 ' +
              (isDark ? 'bg-[#1a1d29] border-gray-600 text-white placeholder-gray-500' : 'bg-gray-50 border-gray-300 text-gray-900 placeholder-gray-400')}
          />

          {searchLoading && <p className={textMuted}>Đang tìm...</p>}

          {searchResults.length > 0 && (
            <div className={'rounded-xl border overflow-hidden ' + (isDark ? 'border-gray-700' : 'border-gray-200')}>
              <table className="w-full text-sm">
                <thead className={isDark ? 'bg-[#1a1d29]' : 'bg-gray-50'}>
                  <tr>
                    <th className={'text-left px-4 py-3 ' + textMuted}>Truyện</th>
                    <th className={'text-left px-4 py-3 ' + textMuted}>Tác giả</th>
                    <th className={'text-center px-4 py-3 ' + textMuted}>Chương</th>
                    <th className={'text-center px-4 py-3 ' + textMuted}>Nguồn</th>
                    <th className={'text-center px-4 py-3 ' + textMuted}>Views</th>
                  </tr>
                </thead>
                <tbody>
                  {searchResults.map(s => (
                    <tr key={s._id} className={'border-t ' + border + (isDark ? ' hover:bg-[#1a1d29]' : ' hover:bg-gray-50')}>
                      <td className="px-4 py-2">
                        <div className="flex items-center gap-2">
                          {s.coverImage ? (
                            <img src={s.coverImage} alt="" className="w-8 h-10 object-cover rounded" />
                          ) : (
                            <div className="w-8 h-10 bg-gray-300 dark:bg-gray-600 rounded flex items-center justify-center text-xs">📄</div>
                          )}
                          <div>
                            <div className={'font-medium ' + textMain}>{s.title}</div>
                            <div className={'text-xs ' + textMuted}>{s.slug}</div>
                          </div>
                        </div>
                      </td>
                      <td className={'px-4 py-2 ' + textMuted}>{s.author}</td>
                      <td className={'text-center px-4 py-2 ' + textMain}>{s.chapterCount || 0}</td>
                      <td className="text-center px-4 py-2">
                        <span className={'text-xs px-2 py-1 rounded ' + (s.crawlSource === 'truyenfull' ? 'bg-blue-500/20 text-blue-400' : 'bg-green-500/20 text-green-400')}>
                          {s.crawlSource === 'truyenfull' ? '📚 TF' : '🌐 MT'}
                        </span>
                      </td>
                      <td className={'text-center px-4 py-2 ' + textMuted}>{s.views || 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {storySearch && searchResults.length === 0 && !searchLoading && (
            <p className={'text-center py-8 ' + textMuted}>Không tìm thấy truyện nào</p>
          )}
        </div>
      )}

      {/* ─── MANAGER TAB (original crawl log + trigger) ─── */}
      {crawlTab === 'manager' && (
        <div>
          {/* Trigger controls */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-6">
            <h2 className={'text-xl font-bold ' + textMain}>🔄 Crawl Manager</h2>
            <div className="flex items-center gap-2 flex-wrap">
              {activeCrawl && (
                <button onClick={handleStop} disabled={stopping}
                  className="px-4 py-2 rounded-lg bg-red-500/20 text-red-400 hover:bg-red-500 hover:text-white transition-colors flex items-center gap-2 disabled:opacity-50">
                  {stopping ? '⏳ Đang dừng...' : '🛑 Dừng Crawl'}
                </button>
              )}
              <select value={source} onChange={e => setSource(e.target.value)}
                className={'text-sm px-3 py-2 rounded-lg border ' + (isDark ? 'bg-[#1a1d29] border-gray-600 text-white' : 'bg-gray-100 border-gray-300 text-gray-700')}>
                <option value="mtruyenhay">🌐 mtruyenhay</option>
                <option value="truyenfull">📚 Truyện Full</option>
              </select>
              <select value={mode} onChange={e => setMode(e.target.value)}
                className={'text-sm px-3 py-2 rounded-lg border ' + (isDark ? 'bg-[#1a1d29] border-gray-600 text-white' : 'bg-gray-100 border-gray-300 text-gray-700')}>
                <option value="update">📦 Update (chỉ truyện mới)</option>
                <option value="full">📥 Full (tất cả)</option>
                <option value="fill-content">📝 Fill nội dung thiếu</option>
              </select>
              <button onClick={handleTrigger} disabled={triggering || !!activeCrawl}
                className="btn-primary flex items-center gap-2 disabled:opacity-50">
                {triggering ? '⏳ Đang bắt đầu...' : '🚀 Bắt đầu Crawl'}
              </button>
            </div>
          </div>

          {/* Active Crawl Progress */}
          {activeCrawl && (
            <div className={(isDark ? 'bg-yellow-500/10 border-yellow-500/30' : 'bg-yellow-50 border-yellow-200') + ' border rounded-xl p-4 mb-6'}>
              <div className="flex items-center gap-3 mb-2">
                <div className="w-3 h-3 rounded-full bg-yellow-400 animate-pulse" />
                <span className={'font-bold ' + (isDark ? 'text-yellow-300' : 'text-yellow-700')}>
                  Đang crawl từ {sourceLabel(activeCrawl.source)}
                </span>
                <span className={'text-xs ' + textMuted}>
                  Bắt đầu: {new Date(activeCrawl.startedAt).toLocaleTimeString('vi-VN')}
                </span>
              </div>
              {activeCrawl.activeProgress && activeCrawl.activeProgress.currentStory && (
                <div className={'text-sm ' + textMuted + ' mt-1'}>
                  📖 Đang xử lý: <strong className={textMain}>{activeCrawl.activeProgress.currentStory}</strong>
                  {activeCrawl.activeProgress.currentStoryTitle && (
                    <span> — {activeCrawl.activeProgress.currentStoryTitle}</span>
                  )}
                  {activeCrawl.activeProgress.storiesProcessed > 0 && (
                    <span className="ml-3">✅ {activeCrawl.activeProgress.storiesProcessed} truyện đã xong</span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Logs list */}
          <div className="flex items-center justify-between mb-3">
            <h3 className={'font-semibold ' + textMain}>📋 Crawl Logs</h3>
            <button onClick={() => { loadLogs(page); checkActive(); }} className={'text-xs ' + textMuted + ' hover:text-primary-400'}>
              🔄 Refresh
            </button>
          </div>

          {logs.length === 0 ? (
            <p className={'text-center py-8 ' + textMuted}>Chưa có crawl log nào</p>
          ) : (
            <div className="space-y-2">
              {logs.map(log => (
                <div key={log._id}
                  onClick={() => setSelectedLog(selectedLog?._id === log._id ? null : log)}
                  className={'rounded-lg border p-3 cursor-pointer transition-colors ' +
                    (isDark ? 'border-gray-700 hover:bg-[#1a1d29]' : 'border-gray-200 hover:bg-gray-50') +
                    (selectedLog?._id === log._id ? ' ring-2 ring-primary-500' : '')}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className={'text-xs px-2 py-1 rounded-full ' + statusBadge(log.status)}>
                        {statusLabel(log.status)}
                      </span>
                      <span className={'text-sm font-medium ' + textMain}>
                        {sourceLabel(log.source)}
                      </span>
                      <span className={'text-xs ' + textMuted}>
                        {log.mode} • {new Date(log.startedAt).toLocaleString('vi-VN')}
                      </span>
                    </div>
                    <div className={'text-xs ' + textMuted}>
                      {log.storiesProcessed || 0} truyện • {log.chaptersSaved || 0} chương • {formatDuration(log.durationSec)}
                    </div>
                  </div>
                  {selectedLog?._id === log._id && log.logText && (
                    <div className="mt-3">
                      <pre className={'text-xs p-3 rounded-lg overflow-auto max-h-60 ' +
                        (isDark ? 'bg-[#1a1d29] text-gray-300' : 'bg-gray-50 text-gray-600')}>
                        {log.logText.slice(-3000)}
                      </pre>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Pagination */}
          {pagination && pagination.totalPages > 1 && (
            <div className="flex justify-center gap-2 mt-4">
              <button onClick={() => loadLogs(page - 1)} disabled={page <= 1}
                className={'px-3 py-1 rounded ' + (isDark ? 'bg-[#1a1d29] text-gray-300' : 'bg-gray-100 text-gray-600') + ' disabled:opacity-50'}>
                ←
              </button>
              <span className={'px-3 py-1 ' + textMuted}>{page}/{pagination.totalPages}</span>
              <button onClick={() => loadLogs(page + 1)} disabled={page >= pagination.totalPages}
                className={'px-3 py-1 rounded ' + (isDark ? 'bg-[#1a1d29] text-gray-300' : 'bg-gray-100 text-gray-600') + ' disabled:opacity-50'}>
                →
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}function UsersTab() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');

  const cardBg = isDark ? 'bg-[#2a2d3a]' : 'bg-white shadow';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';
  const border = isDark ? 'border-gray-700' : 'border-gray-200';

  const loadUsers = async (p = 1) => {
    setLoading(true);
    try {
      const params = { page: p, limit: 20 };
      if (search) params.search = search;
      if (roleFilter) params.role = roleFilter;
      const res = await adminAPI.getUsers(params);
      setUsers(res.data.data);
      setPagination(res.data.pagination);
      setPage(p);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  useEffect(() => { loadUsers(); }, []);

  const handleRoleChange = async (userId, newRole) => {
    try {
      await adminAPI.updateUserRole(userId, newRole);
      showToast(`Đã cập nhật role thành ${newRole}`);
      loadUsers(page);
    } catch (err) {
      showToast(err.response?.data?.message || 'Lỗi cập nhật role', 'error');
    }
  };

  const handleDeleteUser = async (userId, username) => {
    if (!confirm(`Bạn có chắc muốn xóa user "${username}"? Hành động này không thể hoàn tác!`)) return;
    try {
      await adminAPI.deleteUser(userId);
      showToast(`Đã xóa user ${username}`);
      loadUsers(page);
    } catch (err) {
      showToast(err.response?.data?.message || 'Lỗi xóa user', 'error');
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div>
      <h2 className={`text-xl font-bold ${textMain} mb-4`}>👥 Danh sách User</h2>

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <input type="text" value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Tìm user..." className="input-field flex-1" />
        <select value={roleFilter} onChange={e => { setRoleFilter(e.target.value); }} className="input-field w-auto">
          <option value="">Tất cả role</option>
          <option value="user">User</option>
          <option value="admin">Admin</option>
        </select>
        <button onClick={() => loadUsers(1)} className="btn-primary">🔍 Tìm</button>
      </div>

      {users.length === 0 && (
        <div className={`${cardBg} rounded-xl p-8 text-center ${border}`}>
          <p className={textMuted}>Không tìm thấy user nào</p>
        </div>
      )}

      <div className={`${cardBg} rounded-xl border ${border} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead
              className={isDark ? 'bg-[#1a1d29]' : 'bg-gray-50'}>
              <tr>
                <th className={`px-4 py-3 text-left text-xs font-medium uppercase ${textMuted}`}>User</th>
                <th className={`px-4 py-3 text-left text-xs font-medium uppercase ${textMuted}`}>Email</th>
                <th className={`px-4 py-3 text-left text-xs font-medium uppercase ${textMuted}`}>Role</th>
                <th className={`px-4 py-3 text-center text-xs font-medium uppercase ${textMuted}`}>Theo dõi</th>
                <th className={`px-4 py-3 text-center text-xs font-medium uppercase ${textMuted}`}>Lịch sử</th>
                <th className={`px-4 py-3 text-left text-xs font-medium uppercase ${textMuted}`}>Ngày tham gia</th>
                <th className={`px-4 py-3 text-right text-xs font-medium uppercase ${textMuted}`}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {users.map(u => (
                <tr key={u._id} className={`border-b ${border} ${isDark ? 'hover:bg-[#1a1d29]' : 'hover:bg-gray-50'}`}>
                  <td className={`px-4 py-3 ${textMain}`}>
                    <div className="flex items-center gap-2">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${u.role === 'admin' ? 'bg-primary-500/20 text-primary-400' : isDark ? 'bg-[#3a3d4a] text-gray-300' : 'bg-gray-200 text-gray-600'}`}>
                        {u.username?.charAt(0)?.toUpperCase() || '?'}
                      </div>
                      <div>
                        <p className="font-medium text-sm">{u.displayName || u.username}</p>
                        <p className={`text-xs ${textMuted}`}>@{u.username}</p>
                      </div>
                    </div>
                  </td>
                  <td className={`px-4 py-3 text-sm ${textMuted}`}>{u.email}</td>
                  <td className="px-4 py-3">
                    <select value={u.role} onChange={e => handleRoleChange(u._id, e.target.value)}
                      className={"text-xs px-2 py-1 rounded border " + (u.role === "admin" ? "bg-primary-500/20 text-primary-400 border-primary-500/50" : isDark ? "bg-[#3a3d4a] text-gray-300 border-gray-600" : "bg-gray-100 text-gray-600 border-gray-300")}>
                      <option value="user">User</option>
                      <option value="admin">Admin</option>
                    </select>
                  </td>
                  <td className={`px-4 py-3 text-center text-sm ${textMuted}`}>{u.followCount || 0}</td>
                  <td className={`px-4 py-3 text-center text-sm ${textMuted}`}>{u.historyCount || 0}</td>
                  <td className={`px-4 py-3 text-sm ${textMuted}`}>{new Date(u.createdAt).toLocaleDateString('vi-VN')}</td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => handleDeleteUser(u._id, u.username)}
                      className="text-xs px-2 py-1 rounded bg-red-500/20 text-red-400 hover:bg-red-500 hover:text-white transition-colors">🗑️</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 mt-4">
          <button onClick={() => loadUsers(page - 1)} disabled={!pagination.hasPrev}
            className={`px-3 py-1.5 rounded-lg text-sm ${isDark ? 'bg-[#3a3d4a]' : 'bg-gray-200'} disabled:opacity-50`}>← Trước</button>
          <span className={`text-sm ${textMuted}`}>Trang {page}/{pagination.totalPages}</span>
          <button onClick={() => loadUsers(page + 1)} disabled={!pagination.hasNext}
            className={`px-3 py-1.5 rounded-lg text-sm ${isDark ? 'bg-[#3a3d4a]' : 'bg-gray-200'} disabled:opacity-50`}>Sau →</button>
        </div>
      )}
    </div>
  );
}

// ─── Main Admin Page ──────────────────────────────────
// ─── Purchases Tab ──────────────────────────────────
function PurchasesTab() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [purchases, setPurchases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('pending');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const cardBg = isDark ? 'bg-[#2a2d3a]' : 'bg-white shadow';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';
  const headerBg = isDark ? 'bg-[#1a1d29]' : 'bg-gray-50';

  const loadPurchases = useCallback(async () => {
    try {
      const res = await purchasesAPI.adminList({ status: filter || undefined, page, limit: 20 });
      setPurchases(res.data.data || []);
      setTotal(res.data.total || 0);
      setTotalPages(res.data.totalPages || 1);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  }, [filter, page]);

  useEffect(() => { loadPurchases(); }, [loadPurchases]);

  const handleConfirm = async (id) => {
    try {
      await purchasesAPI.adminConfirm(id);
      showToast('Đã xác nhận đơn hàng!');
      loadPurchases();
    } catch (err) {
      showToast(err.response?.data?.message || 'Lỗi xác nhận', 'error');
    }
  };

  const handleReject = async (id) => {
    try {
      await purchasesAPI.adminReject(id);
      showToast('Đã hủy đơn hàng');
      loadPurchases();
    } catch (err) {
      showToast(err.response?.data?.message || 'Lỗi hủy đơn', 'error');
    }
  };

  const formatVND = (amount) => new Intl.NumberFormat('vi-VN').format(amount) + 'đ';

  const statusBadge = (status) => {
    const map = {
      pending: { text: 'Chờ xác nhận', cls: 'bg-yellow-500/20 text-yellow-400' },
      confirmed: { text: 'Đã xác nhận', cls: 'bg-green-500/20 text-green-400' },
      expired: { text: 'Đã hủy', cls: 'bg-red-500/20 text-red-400' },
      refunded: { text: 'Hoàn tiền', cls: 'bg-blue-500/20 text-blue-400' },
    };
    const s = map[status] || { text: status, cls: 'bg-gray-500/20 text-gray-400' };
    return <span className={`text-xs px-2 py-0.5 rounded font-medium ${s.cls}`}>{s.text}</span>;
  };

  if (loading) return <LoadingSpinner />;

  const filterTabs = [
    { key: '', label: 'Tất cả' },
    { key: 'pending', label: '⏳ Chờ xác nhận' },
    { key: 'confirmed', label: '✅ Đã xác nhận' },
    { key: 'expired', label: '❌ Đã hủy' },
  ];

  return (
    <div>
      <h2 className={`text-xl font-bold ${textMain} mb-4`}>💳 Quản lý đơn mua truyện</h2>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3 mb-4">
        <div className={`${cardBg} rounded-lg p-4 text-center`}>
          <p className={`text-2xl font-bold text-yellow-400`}>{purchases.filter(p => p.paymentStatus === 'pending').length}</p>
          <p className={`text-xs ${textMuted}`}>Chờ xác nhận</p>
        </div>
        <div className={`${cardBg} rounded-lg p-4 text-center`}>
          <p className={`text-2xl font-bold text-green-400`}>{purchases.filter(p => p.paymentStatus === 'confirmed').length}</p>
          <p className={`text-xs ${textMuted}`}>Đã xác nhận</p>
        </div>
        <div className={`${cardBg} rounded-lg p-4 text-center`}>
          <p className={`text-2xl font-bold ${textMain}`}>{total}</p>
          <p className={`text-xs ${textMuted}`}>Tổng đơn hàng</p>
        </div>
      </div>

      {/* Filter tabs */}
      <div className={`flex gap-2 mb-4`}>
        {filterTabs.map(ft => (
          <button key={ft.key} onClick={() => { setFilter(ft.key); setPage(1); }}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              filter === ft.key ? 'bg-primary-500 text-white' : isDark ? 'bg-[#3a3d4a] text-gray-300 hover:bg-[#4a4d5a]' : 'bg-gray-200 text-gray-600 hover:bg-gray-300'
            }`}>
            {ft.label}
          </button>
        ))}
      </div>

      {/* Purchases table */}
      <div className={`${cardBg} rounded-lg overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className={headerBg}>
              <tr>
                <th className={`px-4 py-3 text-left text-xs font-medium uppercase ${textMuted}`}>Người dùng</th>
                <th className={`px-4 py-3 text-left text-xs font-medium uppercase ${textMuted}`}>Truyện</th>
                <th className={`px-4 py-3 text-center text-xs font-medium uppercase ${textMuted}`}>Giá</th>
                <th className={`px-4 py-3 text-center text-xs font-medium uppercase ${textMuted}`}>Trạng thái</th>
                <th className={`px-4 py-3 text-left text-xs font-medium uppercase ${textMuted}`}>Nội dung CK</th>
                <th className={`px-4 py-3 text-left text-xs font-medium uppercase ${textMuted}`}>Ngày tạo</th>
                <th className={`px-4 py-3 text-right text-xs font-medium uppercase ${textMuted}`}>Thao tác</th>
              </tr>
            </thead>
            <tbody className={isDark ? 'divide-y divide-gray-800' : 'divide-y divide-gray-200'}>
              {purchases.map(p => (
                <tr key={p._id} className={isDark ? 'hover:bg-[#1a1d29]' : 'hover:bg-gray-50'}>
                  <td className={`px-4 py-3 text-sm ${textMain}`}>
                    <div>{p.user?.username || 'N/A'}</div>
                    <div className={`text-xs ${textMuted}`}>{p.user?.email}</div>
                  </td>
                  <td className={`px-4 py-3 text-sm ${textMain}`}>
                    <div className="font-medium">{p.story?.title || 'N/A'}</div>
                    <div className={`text-xs ${textMuted}`}>{p.chapterCount} chương</div>
                  </td>
                  <td className="px-4 py-3 text-sm text-center font-medium text-cyan-400">{formatVND(p.price)}</td>
                  <td className="px-4 py-3 text-center">{statusBadge(p.paymentStatus)}</td>
                  <td className={`px-4 py-3 text-xs font-mono ${textMuted}`}>
                    {p.transferInfo?.transferContent || '-'}
                  </td>
                  <td className={`px-4 py-3 text-xs ${textMuted}`}>
                    {new Date(p.createdAt).toLocaleString('vi-VN')}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {p.paymentStatus === 'pending' ? (
                      <div className="flex gap-1 justify-end">
                        <button onClick={() => handleConfirm(p._id)} className="text-xs px-2.5 py-1.5 rounded bg-green-500/20 text-green-400 hover:bg-green-500 hover:text-white transition-colors">✅ Duyệt</button>
                        <button onClick={() => handleReject(p._id)} className="text-xs px-2.5 py-1.5 rounded bg-red-500/20 text-red-400 hover:bg-red-500 hover:text-white transition-colors">❌ Hủy</button>
                      </div>
                    ) : (
                      <span className={`text-xs ${textMuted}`}>-</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {purchases.length === 0 && <p className={`text-center ${textMuted} py-8`}>Chưa có đơn hàng nào</p>}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 mt-4">
          <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
            className={`px-3 py-1.5 rounded-lg text-sm ${isDark ? 'bg-[#3a3d4a]' : 'bg-gray-200'} disabled:opacity-50`}>{"← Trước"} Trước</button>
          <span className={`text-sm ${textMuted}`}>Trang {page}/{totalPages}</span>
          <button onClick={() => setPage(p => p + 1)} disabled={page === totalPages}
            className={`px-3 py-1.5 rounded-lg text-sm ${isDark ? 'bg-[#3a3d4a]' : 'bg-gray-200'} disabled:opacity-50`}>{"Sau →"} →</button>
        </div>
      )}
    </div>
  );
}

export default function AdminPage() {
  const { user, isAdmin, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [activeTab, setActiveTab] = useState('manage');
  const [stories, setStories] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showStoryForm, setShowStoryForm] = useState(false);
  const [editingStory, setEditingStory] = useState(null);
  const [selectedStory, setSelectedStory] = useState(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [pagination, setPagination] = useState(null);
  const [filter, setFilter] = useState({ status: '', sort: 'updated', tag: '' });
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [deletingStory, setDeletingStory] = useState(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const cardBg = isDark ? 'bg-[#2a2d3a]' : 'bg-white shadow';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';
  const hoverBg = isDark ? 'hover:bg-[#1a1d29]' : 'hover:bg-gray-50';
  const headerBg = isDark ? 'bg-[#1a1d29]' : 'bg-gray-50';

  useEffect(() => {
    // Wait until auth is resolved before checking permissions
    if (authLoading) return;
    if (!user) { navigate('/dang-nhap'); return; }
    if (!isAdmin) { navigate('/'); return; }
  }, [user, isAdmin, authLoading]);

  const loadData = async () => {
    try {
      const [storiesRes, catsRes] = await Promise.all([
        storiesAPI.getAll({ page, limit: pageSize, ...filter, tag: filter.tag || undefined }),
        categoriesAPI.getAll(),
      ]);
      setStories(storiesRes.data.data || []);
      setPagination(storiesRes.data.pagination);
      setCategories(catsRes.data.data || []);
      setSelectedIds(new Set()); // Clear selection on reload
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  useEffect(() => { if (isAdmin) loadData(); }, [page, pageSize, filter, isAdmin]);

  const toggleSelect = (id) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === stories.length && stories.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(stories.map(s => s._id)));
    }
  };

  const handleDeleteStory = (slug) => { setDeleteTarget(slug); setShowDeleteModal(true); };

  const toggleStoryTag = async (story, tagKey) => {
    const currentTags = story.tags || [];
    const newTags = currentTags.includes(tagKey) ? currentTags.filter(t => t !== tagKey) : [...currentTags, tagKey];
    try {
      await storiesAPI.update(story.slug, { tags: newTags });
      showToast(newTags.includes(tagKey) ? `Đã thêm ${TAG_OPTIONS.find(t => t.key === tagKey)?.label}` : `Đã bỏ ${TAG_OPTIONS.find(t => t.key === tagKey)?.label}`);
      loadData();
    } catch (err) { showToast('Lỗi khi cập nhật tag', 'error'); }
  };

  const confirmDeleteStory = async () => {
    const slug = deleteTarget;
    setShowDeleteModal(false);
    if (!slug) return;
    setDeletingStory(slug);
    try { await storiesAPI.delete(slug); showToast('Đã xóa truyện!'); loadData(); }
    catch (err) { showToast(err.response?.data?.message || 'Lỗi xóa truyện', 'error'); }
    finally { setDeletingStory(null); setDeleteTarget(null); }
  };

  const handleBulkDelete = () => {
    if (selectedIds.size === 0) return;
    setShowBulkDeleteModal(true);
  };

  const confirmBulkDelete = async () => {
    setShowBulkDeleteModal(false);
    setBulkDeleting(true);
    let deleted = 0, failed = 0;
    for (const id of selectedIds) {
      const story = stories.find(s => s._id === id);
      if (story) {
        try { await storiesAPI.delete(story.slug); deleted++; }
        catch (err) { failed++; }
      }
    }
    setBulkDeleting(false);
    setSelectedIds(new Set());
    showToast(`Đã xóa ${deleted} truyện${failed > 0 ? `, ${failed} lỗi` : ''}`);
    loadData();
  };

  if (loading) return <LoadingSpinner />;
  if (!isAdmin) return null;

  if (selectedStory) {
    return (
      <div className="page-container">
        <Helmet><title>Quản lý - mtruyenhay Admin</title></Helmet>
        <AdminStoryDetail storySlug={selectedStory} onBack={() => setSelectedStory(null)} onStoryDeleted={loadData} />
      </div>
    );
  }

  const tabs = [
    { key: 'stats', label: 'Thống kê' },
    { key: 'manage', label: 'Truyện' },
    { key: 'crawl', label: 'Crawl' },
    { key: 'users', label: 'Người dùng' },
    { key: 'pages', label: 'Trang tĩnh' },
    { key: 'follows', label: 'Theo dõi' },
    { key: 'payment', label: 'Thanh toán' },
    { key: 'purchase-config', label: 'Giá truyện' },
    { key: 'purchases', label: 'Đơn mua' },
    { key: 'settings', label: 'Cài đặt' },
    { key: 'dmca', label: 'Bản quyền' },
    { key: 'history', label: 'Lịch sử' },
  ];

  return (
    <div className="page-container">
      <Helmet><title>Admin - mtruyenhay</title></Helmet>

      {/* Tabs */}
      <div className={`flex flex-wrap gap-1.5 mb-6 p-1 rounded-lg ${isDark ? 'bg-[#1a1d29]' : 'bg-gray-100'}`}>
        {tabs.map(tab => (
          <button key={tab.key} onClick={() => setActiveTab(tab.key)}
            className={`px-3 py-2 text-sm font-medium rounded-md transition-all whitespace-nowrap ${
              activeTab === tab.key
                ? 'bg-primary-500 text-white shadow-sm'
                : `${textMuted} hover:bg-primary-500/10 hover:text-primary-400`
            }`}>
            {tab.label}
          </button>
        ))}
      </div>

      {/* User info card */}
      <div className={`${cardBg} rounded-lg p-5 mb-6 flex items-center gap-4`}>
        <div className="w-12 h-12 bg-primary-500/20 rounded-full flex items-center justify-center">
          <FiUser size={24} className="text-primary-500" />
        </div>
        <div>
          <p className={`font-medium ${textMain}`}>{user?.username}</p>
          <p className={`text-xs ${textMuted}`}>{user?.email} · Admin</p>
        </div>
      </div>

      {/* === STATS TAB === */}
      {activeTab === 'stats' && <StatisticsTab />}

      {/* === MANAGE TAB === */}
      {activeTab === 'manage' && (
        <div>
          <div className="flex items-center justify-between mb-6">
            <h1 className={`text-2xl font-bold ${textMain}`}>⚙️ Quản lý truyện</h1>
            <button onClick={() => { setEditingStory(null); setShowStoryForm(true); }} className="btn-primary">➕ Thêm truyện mới</button>
          </div>

          {showStoryForm && (
            <AdminStoryForm story={editingStory} categories={categories}
              onSave={() => { setShowStoryForm(false); setEditingStory(null); loadData(); }}
              onCancel={() => { setShowStoryForm(false); setEditingStory(null); }} />
          )}

          {/* Filters */}
          <div className={`${cardBg} rounded-lg p-4 mb-6`}>
            <div className="flex flex-wrap gap-4 items-end">
              <div>
                <label className={`block text-xs mb-1 ${textMuted}`}>Tình trạng</label>
                <select value={filter.status} onChange={e => { setFilter(f => ({ ...f, status: e.target.value })); setPage(1); }} className="input-field text-sm py-1.5 w-auto">
                  <option value="">Tất cả</option><option value="ongoing">Đang ra</option><option value="completed">Hoàn thành</option>
                </select>
              </div>
              <div>
                <label className={`block text-xs mb-1 ${textMuted}`}>Chuyên mục</label>
                <select value={filter.tag} onChange={e => { setFilter(f => ({ ...f, tag: e.target.value })); setPage(1); }} className="input-field text-sm py-1.5 w-auto">
                  <option value="">Tất cả</option>
                  {TAG_OPTIONS.map(tag => <option key={tag.key} value={tag.key}>{tag.label}</option>)}
                </select>
              </div>
              <div>
                <label className={`block text-xs mb-1 ${textMuted}`}>Sắp xếp</label>
                <select value={filter.sort} onChange={e => setFilter(f => ({ ...f, sort: e.target.value }))} className="input-field text-sm py-1.5 w-auto">
                  <option value="updated">Mới cập nhật</option><option value="newest">Mới đăng</option><option value="views">Xem nhiều</option>
                </select>
              </div>
            </div>
          </div>

          {/* Bulk actions */}
          {selectedIds.size > 0 && (
            <div className={`flex items-center gap-3 mb-4 px-4 py-2 rounded-lg ${isDark ? 'bg-red-500/10' : 'bg-red-50'} border ${isDark ? 'border-red-500/30' : 'border-red-200'}`}>
              <span className={`text-sm ${isDark ? 'text-red-400' : 'text-red-600'}`}>Đã chọn {selectedIds.size} truyện</span>
              <button onClick={handleBulkDelete} disabled={bulkDeleting}
                className="px-3 py-1.5 text-sm rounded-lg bg-red-500 text-white hover:bg-red-600 disabled:opacity-50 transition-colors">
                {bulkDeleting ? '⏳ Đang xóa...' : '🗑️ Xóa đã chọn'}
              </button>
              <button onClick={() => setSelectedIds(new Set())} className={`px-3 py-1.5 text-sm rounded-lg ${isDark ? 'bg-[#3a3d4a] text-gray-300' : 'bg-gray-200 text-gray-700'} transition-colors`}>
                Bỏ chọn
              </button>
            </div>
          )}

          {/* Stories table */}
          <div className={`${cardBg} rounded-lg overflow-hidden`}>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className={headerBg}>
                  <tr>
                    <th className={`px-3 py-3 text-center`}>
                      <input type="checkbox" checked={selectedIds.size === stories.length && stories.length > 0}
                        onChange={toggleSelectAll}
                        className="w-4 h-4 rounded border-gray-600 text-primary-500 focus:ring-primary-500 cursor-pointer" />
                    </th>
                    <th className={`px-4 py-3 text-left text-xs font-medium uppercase ${textMuted}`}>Truyện</th>
                    <th className={`px-4 py-3 text-left text-xs font-medium uppercase hidden md:table-cell ${textMuted}`}>Tác giả</th>
                    <th className={`px-4 py-3 text-center text-xs font-medium uppercase ${textMuted}`}>Chương</th>
                    <th className={`px-4 py-3 text-center text-xs font-medium uppercase hidden sm:table-cell ${textMuted}`}>Views</th>
                    <th className={`px-4 py-3 text-center text-xs font-medium uppercase ${textMuted}`}>Trạng thái</th>
                    <th className={`px-4 py-3 text-center text-xs font-medium uppercase ${textMuted}`}>Chuyên mục</th>
                    <th className={`px-4 py-3 text-right text-xs font-medium uppercase ${textMuted}`}>Thao tác</th>
                  </tr>
                </thead>
                <tbody className={isDark ? 'divide-y divide-gray-800' : 'divide-y divide-gray-200'}>
                  {stories.map(story => (
                    <tr key={story._id} className={`${hoverBg} ${selectedIds.has(story._id) ? (isDark ? 'bg-primary-500/10' : 'bg-primary-50') : ''}`}>
                      <td className="px-3 py-3 text-center">
                        <input type="checkbox" checked={selectedIds.has(story._id)} onChange={() => toggleSelect(story._id)}
                          className="w-4 h-4 rounded border-gray-600 text-primary-500 focus:ring-primary-500 cursor-pointer" />
                      </td>
                      <td className="px-4 py-3">
                        <button onClick={() => setSelectedStory(story.slug)} className={`text-sm font-medium text-left hover:text-primary-500 ${textMain}`}>{story.title}</button>
                        <div className="flex gap-1 mt-1">{story.categories?.slice(0, 2).map(c => <span key={c._id} className="text-xs px-1.5 py-0.5 bg-primary-500/20 text-primary-400 rounded">{c.name}</span>)}</div>
                      </td>
                      <td className={`px-4 py-3 text-sm hidden md:table-cell ${textMuted}`}>{story.author}</td>
                      <td className={`px-4 py-3 text-sm text-center ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>{story.chapterCount || 0}</td>
                      <td className={`px-4 py-3 text-sm text-center hidden sm:table-cell ${textMuted}`}>{story.views?.toLocaleString()}</td>
                      <td className="px-4 py-3 text-center">
                        <span className={`text-xs px-2 py-0.5 rounded font-medium ${story.status === 'completed' ? 'bg-teal-500/20 text-teal-500' : 'bg-blue-500/20 text-blue-400'}`}>
                          {story.status === 'completed' ? 'HT' : 'Đang ra'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="flex flex-wrap gap-0.5 justify-center">
                          {TAG_OPTIONS.map(tag => {
                            const isActive = (story.tags || []).includes(tag.key);
                            return (
                              <button key={tag.key} onClick={() => toggleStoryTag(story, tag.key)} title={`${isActive ? 'Bỏ' : 'Thêm'} ${tag.label}`}
                                className={`text-[10px] px-1.5 py-0.5 rounded transition-colors cursor-pointer ${isActive ? 'bg-primary-500/30 text-primary-400 ring-1 ring-primary-500/50' : isDark ? 'bg-[#1a1d29] text-gray-500 hover:bg-[#3a3d4a]' : 'bg-gray-100 text-gray-400 hover:bg-gray-200'}`}>
                                {tag.label.split(' ').slice(1).join(' ')}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex gap-1 justify-end">
                          <button onClick={() => setSelectedStory(story.slug)} className="text-xs px-2 py-1 rounded bg-blue-500/20 text-blue-400 hover:bg-blue-500 hover:text-white transition-colors">📋</button>
                          <button onClick={() => { setEditingStory(story); setShowStoryForm(true); }} className="text-xs px-2 py-1 rounded bg-yellow-500/20 text-yellow-400 hover:bg-yellow-500 hover:text-white transition-colors">✏️</button>
                          <button onClick={() => handleDeleteStory(story.slug)} disabled={deletingStory === story.slug} className="text-xs px-2 py-1 rounded bg-red-500/20 text-red-400 hover:bg-red-500 hover:text-white disabled:opacity-50 transition-colors">{deletingStory === story.slug ? '⏳' : '🗑️'}</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {stories.length === 0 && <p className={`text-center ${textMuted} py-8`}>Chưa có truyện nào</p>}
          </div>

          {/* Pagination + Page size */}
          {pagination && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mt-6">
              <div className="flex items-center gap-2">
                <span className={`text-sm ${textMuted}`}>Hiển thị:</span>
                {PAGE_SIZE_OPTIONS.map(opt => (
                  <button key={opt.value} onClick={() => { setPageSize(opt.value); setPage(1); }}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${pageSize === opt.value ? 'bg-primary-500 text-white' : isDark ? 'bg-[#3a3d4a] text-gray-300' : 'bg-gray-200 text-gray-600'}`}>
                    {opt.label}
                  </button>
                ))}
              </div>
              {pagination.totalPages > 1 && (
                <div className="flex items-center gap-2">
                  <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={!pagination.hasPrev}
                    className={`px-3 py-1.5 rounded-lg text-sm ${isDark ? 'bg-[#3a3d4a]' : 'bg-gray-200'} disabled:opacity-50`}>← Trước</button>
                  <span className={`text-sm ${textMuted}`}>Trang {pagination.page}/{pagination.totalPages}</span>
                  <button onClick={() => setPage(p => p + 1)} disabled={!pagination.hasNext}
                    className={`px-3 py-1.5 rounded-lg text-sm ${isDark ? 'bg-[#3a3d4a]' : 'bg-gray-200'} disabled:opacity-50`}>Sau →</button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* === CRAWL TAB === */}
      {activeTab === 'crawl' && <CrawlLogTab />}

      {/* === USERS TAB === */}
      {activeTab === 'users' && <UsersTab />}

      {activeTab === 'pages' && <PagesTab />}
      {activeTab === 'settings' && <SiteSettingsTab />}

      {/* === PAYMENT SETTINGS TAB === */}
      {activeTab === 'payment' && <PaymentSettingsTab />}
      {activeTab === 'purchase-config' && <PurchaseConfigTab />}

      {/* === FOLLOWS TAB === */}
      {activeTab === 'follows' && <FollowsTab />}

      {/* === PURCHASES TAB === */}
      {activeTab === 'purchases' && <PurchasesTab />}

      {/* === HISTORY TAB === */}
      {activeTab === 'history' && <HistoryTab />}

      {/* === DMCA TAB === */}
      {activeTab === 'dmca' && <DMCATab />}

      {/* Delete single story modal */}
      <ConfirmModal open={showDeleteModal} title="Xóa truyện" message="Bạn có chắc muốn xóa truyện này? Tất cả chương sẽ bị xóa vĩnh viễn!" confirmText="🗑️ Xóa truyện" onConfirm={confirmDeleteStory} onCancel={() => { setShowDeleteModal(false); setDeleteTarget(null); }} />

      {/* Bulk delete modal */}
      <ConfirmModal open={showBulkDeleteModal} title={`Xóa ${selectedIds.size} truyện`}
        message={`Bạn có chắc muốn xóa ${selectedIds.size} truyện đã chọn? Tất cả chương sẽ bị xóa vĩnh viễn! Hành động này không thể hoàn tác.`}
        confirmText={`🗑️ Xóa ${selectedIds.size} truyện`} onConfirm={confirmBulkDelete} onCancel={() => setShowBulkDeleteModal(false)} />
    </div>
  );
}
