import { useState, useEffect, useCallback } from 'react';
import { useTheme } from '../context/ThemeContext';
import { purchasesAPI, storiesAPI, userAPI } from '../services/api';
import { showToast } from './Toast';
import { FiUnlock, FiDollarSign, FiUsers, FiBook, FiSearch, FiX } from 'react-icons/fi';

export default function AdminUnlocksTab() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const cardBg = isDark ? 'bg-[#2a2d3a]' : 'bg-white shadow';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';
  const inputBg = isDark ? 'bg-[#1e2130] border-gray-600 text-white' : 'bg-white border-gray-300 text-gray-900';

  const [unlocks, setUnlocks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [showModal, setShowModal] = useState(false);
  const [searchUser, setSearchUser] = useState('');
  const [searchStory, setSearchStory] = useState('');
  const [users, setUsers] = useState([]);
  const [stories, setStories] = useState([]);

  const [formData, setFormData] = useState({
    userId: '',
    storyId: '',
    unlockType: 'free',
    price: 0,
    note: '',
    permanent: true,
    days: 30,
  });

  const loadUnlocks = useCallback(async () => {
    try {
      const res = await purchasesAPI.adminUnlocks({ page, limit: 20 });
      setUnlocks(res.data.data || []);
      setTotalPages(res.data.totalPages || 1);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => { loadUnlocks(); }, [loadUnlocks]);

  const searchUsers = useCallback(async (query) => {
    if (query.length < 2) { setUsers([]); return; }
    try {
      const res = await userAPI.search({ q: query, limit: 10 });
      setUsers(res.data.data || []);
    } catch (err) {}
  }, []);

  const searchStories = useCallback(async (query) => {
    if (query.length < 2) { setStories([]); return; }
    try {
      const res = await storiesAPI.search({ q: query, limit: 10 });
      setStories(res.data.data || []);
    } catch (err) {}
  }, []);

  const handleUnlock = async () => {
    if (!formData.userId || !formData.storyId) {
      showToast('Vui lòng chọn user và truyện', 'error');
      return;
    }

    try {
      await purchasesAPI.adminUnlock(formData);
      showToast('Đã mở khóa thành công!');
      setShowModal(false);
      loadUnlocks();
      setFormData({ userId: '', storyId: '', unlockType: 'free', price: 0, note: '', permanent: true, days: 30 });
    } catch (err) {
      showToast(err.response?.data?.message || 'Lỗi khi mở khóa', 'error');
    }
  };

  const handleRemove = async (id) => {
    if (!confirm('Xác nhận xóa quyền truy cập này?')) return;
    try {
      await purchasesAPI.adminRemoveUnlock(id);
      showToast('Đã xóa quyền truy cập');
      loadUnlocks();
    } catch (err) {
      showToast('Lỗi khi xóa', 'error');
    }
  };

  const unlockTypeBadge = (type) => {
    const map = {
      free: { text: 'Miễn phí', cls: 'bg-emerald-500/20 text-emerald-400' },
      paid: { text: 'Trả phí', cls: 'bg-cyan-500/20 text-cyan-400' },
      compensation: { text: 'Bồi thường', cls: 'bg-yellow-500/20 text-yellow-400' },
      vip: { text: 'VIP', cls: 'bg-purple-500/20 text-purple-400' },
    };
    const s = map[type] || { text: type, cls: 'bg-gray-500/20 text-gray-400' };
    return <span className={`text-xs px-2 py-0.5 rounded font-medium ${s.cls}`}>{s.text}</span>;
  };

  if (loading) return <div className="text-center py-8"><LoadingSpinner /></div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className={`text-xl font-bold ${textMain}`}>🔓 Mở khóa thủ công</h2>
        <button onClick={() => setShowModal(true)} className="flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-cyan-500 to-emerald-400 text-gray-900 font-semibold hover:opacity-90">
          <FiUnlock size={16} /> Mở khóa cho user
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3 mb-4">
        <div className={`${cardBg} rounded-lg p-4 text-center`}>
          <p className="text-2xl font-bold text-cyan-400">{unlocks.length}</p>
          <p className={`text-xs ${textMuted}`}>Tổng lượt mở khóa</p>
        </div>
        <div className={`${cardBg} rounded-lg p-4 text-center`}>
          <p className="text-2xl font-bold text-emerald-400">{unlocks.filter(u => u.unlockType === 'free').length}</p>
          <p className={`text-xs ${textMuted}`}>Miễn phí</p>
        </div>
        <div className={`${cardBg} rounded-lg p-4 text-center`}>
          <p className="text-2xl font-bold text-purple-400">{unlocks.filter(u => u.permanent).length}</p>
          <p className={`text-xs ${textMuted}`}>Vĩnh viễn</p>
        </div>
      </div>

      {/* Unlocks table */}
      <div className={`${cardBg} rounded-lg overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className={isDark ? 'bg-[#1a1d29]' : 'bg-gray-50'}>
              <tr>
                <th className={`px-4 py-3 text-left text-xs font-medium uppercase ${textMuted}`}>User</th>
                <th className={`px-4 py-3 text-left text-xs font-medium uppercase ${textMuted}`}>Truyện</th>
                <th className={`px-4 py-3 text-center text-xs font-medium uppercase ${textMuted}`}>Loại</th>
                <th className={`px-4 py-3 text-center text-xs font-medium uppercase ${textMuted}`}>Giá</th>
                <th className={`px-4 py-3 text-left text-xs font-medium uppercase ${textMuted}`}>Admin</th>
                <th className={`px-4 py-3 text-left text-xs font-medium uppercase ${textMuted}`}>Ghi chú</th>
                <th className={`px-4 py-3 text-right text-xs font-medium uppercase ${textMuted}`}>Thao tác</th>
              </tr>
            </thead>
            <tbody className={isDark ? 'divide-y divide-gray-800' : 'divide-y divide-gray-200'}>
              {unlocks.map(u => (
                <tr key={u._id} className={isDark ? 'hover:bg-[#1a1d29]' : 'hover:bg-gray-50'}>
                  <td className={`px-4 py-3 text-sm ${textMain}`}>
                    <div>{u.user?.username || 'N/A'}</div>
                    <div className={`text-xs ${textMuted}`}>{u.user?.email}</div>
                  </td>
                  <td className={`px-4 py-3 text-sm ${textMain}`}>
                    <div className="font-medium">{u.story?.title || 'N/A'}</div>
                  </td>
                  <td className="px-4 py-3 text-center">{unlockTypeBadge(u.unlockType)}</td>
                  <td className="px-4 py-3 text-center text-sm text-cyan-400">
                    {u.price > 0 ? new Intl.NumberFormat('vi-VN').format(u.price) + 'đ' : '-'}
                  </td>
                  <td className={`px-4 py-3 text-xs ${textMuted}`}>{u.unlockedBy?.username || 'N/A'}</td>
                  <td className={`px-4 py-3 text-xs ${textMuted} max-w-xs truncate`}>{u.note || '-'}</td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => handleRemove(u._id)} className="text-xs px-2.5 py-1.5 rounded bg-red-500/20 text-red-400 hover:bg-red-500 hover:text-white transition-colors">
                      ❌ Xóa
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {unlocks.length === 0 && <p className={`text-center ${textMuted} py-8`}>Chưa có lượt mở khóa nào</p>}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 mt-4">
          <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className={`px-3 py-1.5 rounded-lg text-sm ${isDark ? 'bg-[#3a3d4a]' : 'bg-gray-200'} disabled:opacity-50`}>← Trước</button>
          <span className={`text-sm ${textMuted}`}>Trang {page}/{totalPages}</span>
          <button onClick={() => setPage(p => p + 1)} disabled={page === totalPages} className={`px-3 py-1.5 rounded-lg text-sm ${isDark ? 'bg-[#3a3d4a]' : 'bg-gray-200'} disabled:opacity-50`}>Sau →</button>
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setShowModal(false)}>
          <div className={`w-full max-w-2xl rounded-2xl p-6 border ${isDark ? 'bg-[#1e293b] border-white/10' : 'bg-white border-gray-200 shadow-xl'}`} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className={`text-lg font-bold ${textMain}`}>🔓 Mở khóa truyện cho user</h3>
              <button onClick={() => setShowModal(false)} className="p-2 rounded-lg hover:bg-gray-500/20"><FiX size={18} /></button>
            </div>

            <div className="space-y-4">
              {/* User search */}
              <div>
                <label className={`block text-sm font-medium ${textMuted} mb-1`}>Tìm user</label>
                <input
                  type="text"
                  value={searchUser}
                  onChange={e => { setSearchUser(e.target.value); searchUsers(e.target.value); }}
                  placeholder="Nhập username/email..."
                  className={`w-full px-3 py-2 rounded-lg border ${inputBg}`}
                />
                {users.length > 0 && (
                  <div className={`mt-1 max-h-40 overflow-y-auto rounded-lg border ${isDark ? 'bg-[#1a1d29] border-gray-700' : 'bg-white border-gray-200'}`}>
                    {users.map(u => (
                      <button
                        key={u._id}
                        onClick={() => { setFormData({ ...formData, userId: u._id }); setSearchUser(u.username); setUsers([]); }}
                        className={`w-full text-left px-3 py-2 text-sm hover:bg-primary-500/20 ${textMain}`}
                      >
                        {u.username} ({u.email})
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Story search */}
              <div>
                <label className={`block text-sm font-medium ${textMuted} mb-1`}>Tìm truyện</label>
                <input
                  type="text"
                  value={searchStory}
                  onChange={e => { setSearchStory(e.target.value); searchStories(e.target.value); }}
                  placeholder="Nhập tên truyện..."
                  className={`w-full px-3 py-2 rounded-lg border ${inputBg}`}
                />
                {stories.length > 0 && (
                  <div className={`mt-1 max-h-40 overflow-y-auto rounded-lg border ${isDark ? 'bg-[#1a1d29] border-gray-700' : 'bg-white border-gray-200'}`}>
                    {stories.map(s => (
                      <button
                        key={s._id}
                        onClick={() => { setFormData({ ...formData, storyId: s._id }); setSearchStory(s.title); setStories([]); }}
                        className={`w-full text-left px-3 py-2 text-sm hover:bg-primary-500/20 ${textMain}`}
                      >
                        {s.title} ({s.chapterCount} chương)
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Unlock type */}
              <div>
                <label className={`block text-sm font-medium ${textMuted} mb-1`}>Loại mở khóa</label>
                <select
                  value={formData.unlockType}
                  onChange={e => setFormData({ ...formData, unlockType: e.target.value })}
                  className={`w-full px-3 py-2 rounded-lg border ${inputBg}`}
                >
                  <option value="free">🆓 Miễn phí</option>
                  <option value="paid">💰 Trả phí</option>
                  <option value="compensation">⚠️ Bồi thường</option>
                  <option value="vip">👑 VIP</option>
                </select>
              </div>

              {/* Price (if paid) */}
              {formData.unlockType === 'paid' && (
                <div>
                  <label className={`block text-sm font-medium ${textMuted} mb-1`}>Số tiền (đ)</label>
                  <input
                    type="number"
                    value={formData.price}
                    onChange={e => setFormData({ ...formData, price: parseInt(e.target.value) || 0 })}
                    className={`w-full px-3 py-2 rounded-lg border ${inputBg}`}
                  />
                </div>
              )}

              {/* Permanent */}
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={formData.permanent}
                  onChange={e => setFormData({ ...formData, permanent: e.target.checked })}
                  className="w-4 h-4 rounded border-gray-700 text-primary-500"
                />
                <label className={`text-sm ${textMain}`}>Vĩnh viễn (không hết hạn)</label>
              </div>

              {/* Days (if not permanent) */}
              {!formData.permanent && (
                <div>
                  <label className={`block text-sm font-medium ${textMuted} mb-1`}>Số ngày hiệu lực</label>
                  <input
                    type="number"
                    value={formData.days}
                    onChange={e => setFormData({ ...formData, days: parseInt(e.target.value) || 30 })}
                    className={`w-full px-3 py-2 rounded-lg border ${inputBg}`}
                  />
                </div>
              )}

              {/* Note */}
              <div>
                <label className={`block text-sm font-medium ${textMuted} mb-1`}>Ghi chú</label>
                <textarea
                  value={formData.note}
                  onChange={e => setFormData({ ...formData, note: e.target.value })}
                  rows={2}
                  placeholder="Lý do mở khóa..."
                  className={`w-full px-3 py-2 rounded-lg border ${inputBg}`}
                />
              </div>

              {/* Actions */}
              <div className="flex gap-3 pt-4">
                <button onClick={() => setShowModal(false)} className={`flex-1 py-2.5 rounded-lg border font-medium ${isDark ? 'border-gray-600 text-gray-300 hover:bg-white/5' : 'border-gray-300 text-gray-700 hover:bg-gray-50'}`}>Hủy</button>
                <button onClick={handleUnlock} className="flex-1 py-2.5 rounded-lg bg-gradient-to-r from-cyan-500 to-emerald-400 text-gray-900 font-bold hover:opacity-90">🔓 Mở khóa</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
