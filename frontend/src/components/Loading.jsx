import { FiAlertCircle, FiLoader } from 'react-icons/fi';

export function LoadingSpinner() {
  return (
    <div className="flex items-center justify-center py-12">
      <FiLoader className="animate-spin text-primary-500" size={32} />
    </div>
  );
}

export function ErrorMessage({ message = 'Có lỗi xảy ra, vui lòng thử lại sau' }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-gray-500">
      <FiAlertCircle size={48} className="text-primary-500 mb-4" />
      <p className="text-lg">{message}</p>
    </div>
  );
}

export function EmptyState({ message = 'Không có dữ liệu', icon = '📭' }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-gray-400">
      <span className="text-5xl mb-4">{icon}</span>
      <p className="text-lg">{message}</p>
    </div>
  );
}