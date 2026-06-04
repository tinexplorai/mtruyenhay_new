import { useEffect, useRef } from 'react';
import { useTheme } from '../context/ThemeContext';

export default function ConfirmModal({ open, title, message, confirmText = 'Xóa', cancelText = 'Hủy', onConfirm, onCancel, danger = true }) {
  const confirmRef = useRef(null);
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  useEffect(() => {
    if (open) confirmRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e) => { if (e.key === 'Escape') onCancel?.(); };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onCancel]);

  if (!open) return null;

  const cardBg = isDark ? 'bg-[#2a2d3a]' : 'bg-white';
  const border = isDark ? 'border-gray-700' : 'border-gray-200';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-300' : 'text-gray-600';
  const cancelBg = isDark ? 'bg-[#3a3d4a] text-gray-300 hover:bg-[#4a4d5a]' : 'bg-gray-200 text-gray-700 hover:bg-gray-300';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onCancel}>
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" />
      <div className={`relative ${cardBg} rounded-xl shadow-2xl p-6 max-w-md w-full border ${border} animate-in`}
        onClick={e => e.stopPropagation()}>
        <h3 className={`text-lg font-bold ${textMain} mb-2`}>{title || 'Xác nhận'}</h3>
        <p className={`${textMuted} text-sm mb-6`}>{message}</p>
        <div className="flex gap-3 justify-end">
          <button onClick={onCancel} className={`px-4 py-2 rounded-lg text-sm ${cancelBg} transition-colors`}>{cancelText}</button>
          <button ref={confirmRef} onClick={onConfirm}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              danger ? 'bg-red-500 text-white hover:bg-red-600' : 'bg-primary-500 text-white hover:bg-primary-600'
            }`}>
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}