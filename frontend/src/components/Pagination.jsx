import { Link } from 'react-router-dom';

export default function Pagination({ pagination, baseUrl }) {
  if (!pagination || pagination.totalPages <= 1) return null;

  const { page, totalPages, hasNext, hasPrev } = pagination;

  const getPageUrl = (pageNum) => {
    const separator = baseUrl.includes('?') ? '&' : '?';
    return `${baseUrl}${separator}page=${pageNum}`;
  };

  const pages = [];
  const delta = 2;
  const start = Math.max(1, page - delta);
  const end = Math.min(totalPages, page + delta);

  for (let i = start; i <= end; i++) {
    pages.push(i);
  }

  return (
    <div className="flex items-center justify-center gap-1 mt-8">
      {hasPrev && (
        <Link
          to={getPageUrl(page - 1)}
          className="px-3 py-2 rounded-lg text-sm font-medium text-gray-400 hover:bg-[#3a3d4a] transition-colors"
        >
          ← Trước
        </Link>
      )}

      {start > 1 && (
        <>
          <Link to={getPageUrl(1)} className="px-3 py-2 rounded-lg text-sm font-medium text-gray-400 hover:bg-[#3a3d4a]">
            1
          </Link>
          {start > 2 && <span className="px-2 text-gray-500">...</span>}
        </>
      )}

      {pages.map((p) => (
        <Link
          key={p}
          to={getPageUrl(p)}
          className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
            p === page
              ? 'bg-primary-500 text-white'
              : 'text-gray-400 hover:bg-[#3a3d4a]'
          }`}
        >
          {p}
        </Link>
      ))}

      {end < totalPages && (
        <>
          {end < totalPages - 1 && <span className="px-2 text-gray-500">...</span>}
          <Link to={getPageUrl(totalPages)} className="px-3 py-2 rounded-lg text-sm font-medium text-gray-400 hover:bg-[#3a3d4a]">
            {totalPages}
          </Link>
        </>
      )}

      {hasNext && (
        <Link
          to={getPageUrl(page + 1)}
          className="px-3 py-2 rounded-lg text-sm font-medium text-gray-400 hover:bg-[#3a3d4a] transition-colors"
        >
          Sau →
        </Link>
      )}
    </div>
  );
}