import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiSearch, FiX, FiChevronDown } from 'react-icons/fi';
import { categoriesAPI } from '../services/api';
import { useTheme } from '../context/ThemeContext';

const CHAPTER_RANGES = [
  { label: 'Tất cả', value: '' },
  { label: 'Dưới 500 chương', min: 0, max: 499 },
  { label: '500 - 1000 chương', min: 500, max: 999 },
  { label: 'Trên 1000 chương', min: 1000, max: null },
];

const STATUS_OPTIONS = [
  { label: 'Tất cả', value: '' },
  { label: 'Đang ra', value: 'ongoing' },
  { label: 'Hoàn thành', value: 'completed' },
];

const SORT_OPTIONS = [
  { label: 'Mặc định', value: '' },
  { label: 'Mới cập nhật', value: 'updated' },
  { label: 'Xem nhiều', value: 'views' },
  { label: 'Theo dõi nhiều', value: 'follows' },
];

export default function HomeSearchFilter() {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [selectedChapterRange, setSelectedChapterRange] = useState('');
  const [selectedSort, setSelectedSort] = useState('');
  const [categories, setCategories] = useState([]);
  const [showFilters, setShowFilters] = useState(false);
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);
  const navigate = useNavigate();
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const categoryRef = useRef(null);

  useEffect(() => {
    categoriesAPI.getAll().then((res) => setCategories(res.data.data || [])).catch(() => {});
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (categoryRef.current && !categoryRef.current.contains(e.target)) {
        setShowCategoryDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSearch = () => {
    const params = new URLSearchParams();
    if (query) params.set('q', query);
    if (selectedCategory) params.set('category', selectedCategory);
    if (selectedStatus) params.set('status', selectedStatus);
    if (selectedSort) params.set('sort', selectedSort);
    if (selectedChapterRange) {
      const range = CHAPTER_RANGES.find(r => r.value === selectedChapterRange);
      if (range) {
        if (range.min !== undefined && range.min !== null) params.set('minChapters', range.min);
        if (range.max !== undefined && range.max !== null) params.set('maxChapters', range.max);
      }
    }
    navigate(`/tim-kiem?${params.toString()}`);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') handleSearch();
  };

  const clearFilters = () => {
    setQuery('');
    setSelectedCategory('');
    setSelectedStatus('');
    setSelectedChapterRange('');
    setSelectedSort('');
  };

  const hasActiveFilter = selectedCategory || selectedStatus || selectedChapterRange || selectedSort;

  const selectedCatName = categories.find(c => c.slug === selectedCategory)?.name || '';

  // Color classes
  const containerBg = isDark ? 'bg-[#2a2d3a]' : 'bg-white shadow-md';
  const inputBg = isDark ? 'bg-[#1a1d29] border-gray-600 text-white placeholder-gray-400' : 'bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-400';
  const chipBg = isDark ? 'bg-[#1a1d29] border-gray-600 text-gray-300' : 'bg-gray-50 border-gray-200 text-gray-700';
  const chipActiveBg = 'bg-primary-500 border-primary-500 text-white';
  const filterBtnBg = isDark ? 'bg-[#1a1d29] text-gray-300 hover:bg-[#3a3d4a]' : 'bg-gray-50 text-gray-600 hover:bg-gray-100';
  const filterPanelBg = isDark ? 'bg-[#1e2030]' : 'bg-gray-50';

  return (
    <div className={`${containerBg} rounded-xl p-4 sm:p-5 mb-8 transition-all`}>
      {/* Search bar */}
      <div className="flex gap-2">
        <div className="flex-1 relative">
          <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Tìm truyện theo tên, tác giả..."
            className={`w-full pl-10 pr-4 py-3 rounded-lg border ${inputBg} focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-colors text-sm sm:text-base`}
          />
        </div>
        <button
          onClick={handleSearch}
          className="btn-primary px-5 py-3 rounded-lg text-sm sm:text-base font-medium shrink-0"
        >
          Tìm kiếm
        </button>
        <button
          onClick={() => setShowFilters(!showFilters)}
          className={`${filterBtnBg} px-3 py-3 rounded-lg border ${isDark ? 'border-gray-600' : 'border-gray-200'} flex items-center gap-1 shrink-0 transition-colors relative`}
        >
          <FiChevronDown size={18} className={`transition-transform ${showFilters ? 'rotate-180' : ''}`} />
          {hasActiveFilter && (
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-primary-500 rounded-full" />
          )}
        </button>
      </div>

      {/* Filter panel */}
      {showFilters && (
        <div className={`mt-4 pt-4 border-t ${isDark ? 'border-gray-600' : 'border-gray-200'} ${filterPanelBg} rounded-lg p-4 -mx-1 sm:mx-0`}>
          {/* Category filter */}
          <div className="mb-4">
            <label className={`text-sm font-medium mb-2 block ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>
              📚 Thể loại
            </label>
            <div ref={categoryRef} className="relative">
              <button
                onClick={() => setShowCategoryDropdown(!showCategoryDropdown)}
                className={`w-full text-left px-4 py-2.5 rounded-lg border ${selectedCategory ? chipActiveBg : chipBg} transition-colors text-sm flex items-center justify-between`}
              >
                <span className="truncate">
                  {selectedCategory ? selectedCatName : 'Tất cả thể loại'}
                </span>
                <FiChevronDown size={16} className={`shrink-0 ml-2 transition-transform ${showCategoryDropdown ? 'rotate-180' : ''}`} />
              </button>
              {showCategoryDropdown && (
                <div className={`absolute z-50 top-full left-0 right-0 mt-1 ${isDark ? 'bg-[#2a2d3a]' : 'bg-white'} border ${isDark ? 'border-gray-600' : 'border-gray-200'} rounded-lg shadow-xl max-h-60 overflow-y-auto`}>
                  <button
                    onClick={() => { setSelectedCategory(''); setShowCategoryDropdown(false); }}
                    className={`w-full text-left px-4 py-2 text-sm hover:bg-primary-500 hover:text-white transition-colors ${!selectedCategory ? 'bg-primary-500 text-white' : isDark ? 'text-gray-300' : 'text-gray-700'}`}
                  >
                    Tất cả thể loại
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat._id}
                      onClick={() => { setSelectedCategory(cat.slug); setShowCategoryDropdown(false); }}
                      className={`w-full text-left px-4 py-2 text-sm hover:bg-primary-500 hover:text-white transition-colors ${selectedCategory === cat.slug ? 'bg-primary-500 text-white' : isDark ? 'text-gray-300' : 'text-gray-700'}`}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Status filter */}
          <div className="mb-4">
            <label className={`text-sm font-medium mb-2 block ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>
              📋 Trạng thái
            </label>
            <div className="flex flex-wrap gap-2">
              {STATUS_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setSelectedStatus(opt.value)}
                  className={`px-4 py-2 rounded-lg border text-sm transition-colors ${
                    selectedStatus === opt.value ? chipActiveBg : chipBg
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Chapter count filter */}
          <div className="mb-4">
            <label className={`text-sm font-medium mb-2 block ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>
              📖 Số chương
            </label>
            <div className="flex flex-wrap gap-2">
              {CHAPTER_RANGES.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setSelectedChapterRange(opt.value)}
                  className={`px-4 py-2 rounded-lg border text-sm transition-colors ${
                    selectedChapterRange === opt.value ? chipActiveBg : chipBg
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Sort */}
          <div className="mb-3">
            <label className={`text-sm font-medium mb-2 block ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>
              🔀 Sắp xếp
            </label>
            <div className="flex flex-wrap gap-2">
              {SORT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setSelectedSort(opt.value)}
                  className={`px-4 py-2 rounded-lg border text-sm transition-colors ${
                    selectedSort === opt.value ? chipActiveBg : chipBg
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Clear filters */}
          {hasActiveFilter && (
            <button
              onClick={clearFilters}
              className="flex items-center gap-1 text-sm text-primary-400 hover:text-primary-300 transition-colors mt-1"
            >
              <FiX size={14} /> Xóa bộ lọc
            </button>
          )}
        </div>
      )}
    </div>
  );
}