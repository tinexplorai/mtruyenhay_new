import { useState, useRef, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { FiSearch, FiMenu, FiX, FiSun, FiMoon, FiUser, FiLogOut, FiBookmark, FiChevronDown, FiSliders, FiChevronRight } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { useDebounce } from '../hooks/useCustom';
import { searchAPI, categoriesAPI } from '../services/api';

const STATUS_OPTIONS = [
  { label: 'Tất cả', value: '' },
  { label: 'Đang ra', value: 'ongoing' },
  { label: 'Hoàn thành', value: 'completed' },
];

const CHAPTER_RANGES = [
  { label: 'Tất cả', value: '' },
  { label: 'Dưới 500 chương', value: '0-499' },
  { label: '500 - 1000 chương', value: '500-999' },
  { label: 'Trên 1000 chương', value: '1000+' },
];

const SORT_OPTIONS = [
  { label: 'Mặc định', value: '' },
  { label: 'Mới cập nhật', value: 'updated' },
  { label: 'Xem nhiều', value: 'views' },
  { label: 'Theo dõi nhiều', value: 'follows' },
];

export default function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [categories, setCategories] = useState([]);

  // Filter states
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [selectedChapterRange, setSelectedChapterRange] = useState('');
  const [selectedSort, setSelectedSort] = useState('');
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);

  const { siteName, logoUrl } = useSiteSettings();
  const { user, logout, isAdmin } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const searchRef = useRef(null);
  const userMenuRef = useRef(null);
  const categoryRef = useRef(null);
  const debouncedSearch = useDebounce(searchQuery, 400);

  // Load categories
  useEffect(() => {
    categoriesAPI.getAll().then(res => setCategories(res.data.data || [])).catch(() => {});
  }, []);

  // Live search
  useEffect(() => {
    if (debouncedSearch.trim().length >= 2) {
      searchAPI.search({ q: debouncedSearch, limit: 6 })
        .then(res => {
          setSearchResults(res.data.data || []);
          setShowDropdown(true);
        })
        .catch(() => {});
    } else {
      setSearchResults([]);
      if (!showFilters) setShowDropdown(false);
    }
  }, [debouncedSearch]);

  // Close dropdowns on click outside
  useEffect(() => {
    const handler = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setShowDropdown(false);
        setShowFilters(false);
        setShowCategoryDropdown(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (selectedCategory) params.set('category', selectedCategory);
    if (selectedStatus) params.set('status', selectedStatus);
    if (selectedSort) params.set('sort', selectedSort);
    if (selectedChapterRange) {
      const range = CHAPTER_RANGES.find(r => r.value === selectedChapterRange);
      if (range) {
        if (range.value === '0-499') { params.set('minChapters', '0'); params.set('maxChapters', '499'); }
        else if (range.value === '500-999') { params.set('minChapters', '500'); params.set('maxChapters', '999'); }
        else if (range.value === '1000+') { params.set('minChapters', '1000'); }
      }
    }
    navigate(`/tim-kiem?${params.toString()}`);
    setShowDropdown(false);
    setShowFilters(false);
    setMenuOpen(false);
  };

  const goToStory = (slug) => {
    setSearchQuery('');
    setShowDropdown(false);
    navigate(`/truyen/${slug}`);
  };

  const clearFilters = () => {
    setSelectedCategory('');
    setSelectedStatus('');
    setSelectedChapterRange('');
    setSelectedSort('');
    setShowCategoryDropdown(false);
  };

  const hasActiveFilter = selectedCategory || selectedStatus || selectedChapterRange || selectedSort;

  const isDark = theme === 'dark';
  const bg = isDark ? 'bg-[#1a1d29]' : 'bg-white';
  const border = isDark ? 'border-gray-800' : 'border-gray-200';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textSub = isDark ? 'text-gray-300' : 'text-gray-600';
  const searchBg = isDark ? 'bg-[#2a2d3a]' : 'bg-gray-100';
  const searchBorder = isDark ? 'border-gray-700' : 'border-gray-300';
  const searchPlaceholder = isDark ? 'placeholder-gray-500' : 'placeholder-gray-400';
  const dropdownBg = isDark ? 'bg-[#2a2d3a]' : 'bg-white';
  const hoverBg = isDark ? 'hover:bg-[#3a3d4a]' : 'hover:bg-gray-100';
  const filterPanelBg = isDark ? 'bg-[#1e2030]' : 'bg-gray-50';
  const chipInactiveBg = isDark ? 'bg-[#1a1d29] border-gray-600 text-gray-300' : 'bg-gray-100 border-gray-200 text-gray-700';
  const chipActiveBg = 'bg-primary-500 border-primary-500 text-white';

  const navLinks = [
    { to: '/', label: 'Trang chủ' },
    { to: '/danh-sach', label: 'Tìm truyện' },
  ];
  if (isAdmin) {
    navLinks.push({ to: '/admin', label: '⚙️ Quản lý' });
  }

  const displayName = user?.displayName || user?.username || '';
  const avatarLetter = displayName.charAt(0).toUpperCase();

  const selectedCatName = categories.find(c => c.slug === selectedCategory)?.name || '';

  return (
    <header className={`${bg} ${textMain} sticky top-0 z-50 border-b ${border} transition-colors duration-300`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2 shrink-0">
            {logoUrl ? (
              <img src={logoUrl} alt={siteName} className="h-8 w-auto object-contain" />
            ) : (
              <>
                <span className="text-2xl font-bold text-primary-500">{siteName.charAt(0)}</span>
                <span className={`text-lg font-semibold ${textMain}`}>{siteName.slice(1)}</span>
              </>
            )}
          </Link>

          {/* Search bar - desktop */}
          <div ref={searchRef} className="hidden md:flex flex-1 max-w-lg mx-6 relative">
            <form onSubmit={handleSearch} className="w-full">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onFocus={() => searchResults.length > 0 && setShowDropdown(true)}
                    placeholder="Tìm truyện theo tên, tác giả..."
                    className={`w-full pl-4 pr-10 py-2 rounded-full ${searchBg} ${isDark ? 'text-gray-200' : 'text-gray-800'} ${searchPlaceholder} border ${searchBorder} focus:border-primary-500 focus:outline-none transition-colors text-sm`}
                  />
                  <button type="submit" className={`absolute right-3 top-1/2 -translate-y-1/2 ${isDark ? 'text-gray-400' : 'text-gray-500'} hover:text-primary-400`}>
                    <FiSearch size={18} />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => { setShowFilters(!showFilters); setShowDropdown(false); }}
                  className={`px-3 py-2 rounded-full border ${isDark ? 'border-gray-600' : 'border-gray-300'} ${isDark ? 'text-gray-400' : 'text-gray-500'} hover:text-primary-400 hover:border-primary-500 transition-colors relative`}
                  title="Bộ lọc"
                >
                  <FiSliders size={18} />
                  {hasActiveFilter && (
                    <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-primary-500 rounded-full" />
                  )}
                </button>
              </div>
            </form>

            {/* Live search dropdown */}
            {showDropdown && searchResults.length > 0 && !showFilters && (
              <div className={`absolute top-full left-0 right-0 mt-1 ${dropdownBg} border ${border} rounded-xl shadow-2xl overflow-hidden z-50`}>
                {searchResults.map(story => (
                  <button
                    key={story._id}
                    onClick={() => goToStory(story.slug)}
                    className={`flex items-center gap-3 w-full px-4 py-3 ${hoverBg} transition-colors text-left`}
                  >
                    {story.coverImage ? (
                      <img src={story.coverImage} alt={story.title} className="w-10 h-14 object-cover rounded shrink-0" />
                    ) : (
                      <div className={`w-10 h-14 ${searchBg} rounded shrink-0`} />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className={`text-sm font-medium truncate ${textMain}`}>{story.title}</p>
                      <p className={`text-xs truncate ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>{story.author}</p>
                    </div>
                    {story.status === 'completed' && (
                      <span className="text-xs px-2 py-0.5 bg-green-500/20 text-green-500 rounded-full shrink-0">Full</span>
                    )}
                  </button>
                ))}
                <button
                  onClick={handleSearch}
                  className={`w-full py-2.5 text-center text-sm text-primary-400 hover:text-primary-300 border-t ${border} ${hoverBg} transition-colors`}
                >
                  Xem tất cả kết quả cho "{debouncedSearch}"
                </button>
              </div>
            )}

            {/* Filter dropdown */}
            {showFilters && (
              <div className={`absolute top-full left-0 right-0 mt-1 ${dropdownBg} border ${border} rounded-xl shadow-2xl overflow-hidden z-50 p-4`}>
                {/* Category filter */}
                <div className="mb-3">
                  <label className={`text-xs font-medium mb-1.5 block ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                    📚 Thể loại
                  </label>
                  <div ref={categoryRef} className="relative">
                    <button
                      onClick={() => setShowCategoryDropdown(!showCategoryDropdown)}
                      className={`w-full text-left px-3 py-2 rounded-lg border text-sm flex items-center justify-between transition-colors ${
                        selectedCategory ? chipActiveBg : chipInactiveBg
                      }`}
                    >
                      <span className="truncate">{selectedCategory ? selectedCatName : 'Tất cả thể loại'}</span>
                      <FiChevronDown size={14} className={`shrink-0 ml-2 transition-transform ${showCategoryDropdown ? 'rotate-180' : ''}`} />
                    </button>
                    {showCategoryDropdown && (
                      <div className={`absolute z-50 top-full left-0 right-0 mt-1 ${isDark ? 'bg-[#2a2d3a]' : 'bg-white'} border ${border} rounded-lg shadow-xl max-h-48 overflow-y-auto`}>
                        <button
                          onClick={() => { setSelectedCategory(''); setShowCategoryDropdown(false); }}
                          className={`w-full text-left px-3 py-2 text-sm ${!selectedCategory ? 'bg-primary-500 text-white' : isDark ? 'text-gray-300' : 'text-gray-700'} hover:bg-primary-500 hover:text-white transition-colors`}
                        >
                          Tất cả thể loại
                        </button>
                        {categories.map((cat) => (
                          <button
                            key={cat._id}
                            onClick={() => { setSelectedCategory(cat.slug); setShowCategoryDropdown(false); }}
                            className={`w-full text-left px-3 py-2 text-sm ${selectedCategory === cat.slug ? 'bg-primary-500 text-white' : isDark ? 'text-gray-300' : 'text-gray-700'} hover:bg-primary-500 hover:text-white transition-colors`}
                          >
                            {cat.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Status filter */}
                <div className="mb-3">
                  <label className={`text-xs font-medium mb-1.5 block ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                    📋 Trạng thái
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {STATUS_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        onClick={() => setSelectedStatus(opt.value)}
                        className={`px-3 py-1.5 rounded-lg border text-xs transition-colors ${
                          selectedStatus === opt.value ? chipActiveBg : chipInactiveBg
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Chapter count filter */}
                <div className="mb-3">
                  <label className={`text-xs font-medium mb-1.5 block ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                    📖 Số chương
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {CHAPTER_RANGES.map((opt) => (
                      <button
                        key={opt.value}
                        onClick={() => setSelectedChapterRange(opt.value)}
                        className={`px-3 py-1.5 rounded-lg border text-xs transition-colors ${
                          selectedChapterRange === opt.value ? chipActiveBg : chipInactiveBg
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Sort */}
                <div className="mb-3">
                  <label className={`text-xs font-medium mb-1.5 block ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                    🔀 Sắp xếp
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {SORT_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        onClick={() => setSelectedSort(opt.value)}
                        className={`px-3 py-1.5 rounded-lg border text-xs transition-colors ${
                          selectedSort === opt.value ? chipActiveBg : chipInactiveBg
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex gap-2 pt-1">
                  {hasActiveFilter && (
                    <button
                      onClick={clearFilters}
                      className={`text-xs ${isDark ? 'text-gray-400' : 'text-gray-500'} hover:text-primary-400 transition-colors`}
                    >
                      ✕ Xóa lọc
                    </button>
                  )}
                  <button
                    onClick={handleSearch}
                    className="btn-primary px-4 py-1.5 rounded-lg text-sm flex-1"
                  >
                    Tìm kiếm
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Desktop nav */}
          <nav className="hidden md:flex items-center gap-3">
            {navLinks.map((link) => (
              <Link key={link.to} to={link.to} className={`${textSub} hover:text-primary-400 transition-colors text-sm font-medium`}>
                {link.label}
              </Link>
            ))}
            {/* Theme toggle */}
            <button
              onClick={toggleTheme}
              className={`p-2 rounded-lg ${hoverBg} ${isDark ? 'text-yellow-400' : 'text-gray-600'} transition-colors`}
              title={isDark ? 'Chuyển sáng' : 'Chuyển tối'}
            >
              {isDark ? <FiSun size={18} /> : <FiMoon size={18} />}
            </button>
            {user ? (
              /* ─── Avatar with Dropdown ─── */
              <div ref={userMenuRef} className="relative">
                <button
                  onClick={() => setUserMenuOpen(!userMenuOpen)}
                  className="flex items-center gap-2 focus:outline-none group"
                >
                  <div className={`w-9 h-9 rounded-full bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center text-white text-sm font-bold shadow-md shadow-primary-500/20 group-hover:shadow-primary-500/40 transition-shadow ${userMenuOpen ? 'ring-2 ring-primary-400' : ''}`}>
                    {user.avatar ? (
                      <img src={user.avatar} alt={displayName} className="w-full h-full rounded-full object-cover" />
                    ) : (
                      avatarLetter
                    )}
                  </div>
                </button>

                {userMenuOpen && (
                  <div className={`absolute right-0 mt-2 w-56 ${dropdownBg} rounded-xl shadow-2xl border ${border} py-1 z-50 overflow-hidden`}>
                    {/* User info header */}
                    <div className={`px-4 py-3 border-b ${border}`}>
                      <p className={`text-sm font-semibold ${textMain} truncate`}>{displayName}</p>
                      <p className={`text-xs ${isDark ? 'text-gray-500' : 'text-gray-400'} truncate`}>@{user.username}</p>
                    </div>
                    {/* Menu items */}
                    <Link to="/ho-so" onClick={() => setUserMenuOpen(false)}
                      className={`flex items-center justify-between px-4 py-2.5 text-sm ${textSub} ${hoverBg} transition-colors`}>
                      <span className="flex items-center gap-2"><FiUser size={16} /> Hồ sơ</span>
                      <FiChevronRight size={14} className={isDark ? 'text-gray-600' : 'text-gray-400'} />
                    </Link>
                    <Link to="/ho-so" onClick={() => setUserMenuOpen(false)}
                      className={`flex items-center justify-between px-4 py-2.5 text-sm ${textSub} ${hoverBg} transition-colors`}>
                      <span className="flex items-center gap-2"><FiBookmark size={16} /> Truyện theo dõi</span>
                      <FiChevronRight size={14} className={isDark ? 'text-gray-600' : 'text-gray-400'} />
                    </Link>
                    {isAdmin && (
                      <Link to="/admin" onClick={() => setUserMenuOpen(false)}
                        className={`flex items-center justify-between px-4 py-2.5 text-sm text-yellow-400 ${hoverBg} transition-colors`}>
                        <span className="flex items-center gap-2">⚙️ Quản lý</span>
                        <FiChevronRight size={14} className={isDark ? 'text-gray-600' : 'text-gray-400'} />
                      </Link>
                    )}
                    <div className={`border-t ${border}`}>
                      <button onClick={() => { logout(); setUserMenuOpen(false); }}
                        className={`flex items-center gap-2 px-4 py-2.5 text-sm ${isDark ? 'text-red-400' : 'text-red-500'} ${hoverBg} w-full text-left transition-colors`}>
                        <FiLogOut size={16} /> Đăng xuất
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link to="/dang-nhap" className={`text-sm ${textSub} hover:text-primary-400 transition-colors`}>Đăng nhập</Link>
                <Link to="/dang-ky" className="inline-flex items-center justify-center px-4 py-1.5 bg-primary-500 text-white text-sm font-medium rounded-lg hover:bg-primary-600 transition-colors">Đăng ký</Link>
              </div>
            )}
          </nav>

          {/* Mobile menu button */}
          <div className="flex items-center gap-1 md:hidden">
            {user && (
              <Link to="/ho-so" className="shrink-0">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center text-white text-xs font-bold">
                  {user.avatar ? (
                    <img src={user.avatar} alt={displayName} className="w-full h-full rounded-full object-cover" />
                  ) : (
                    avatarLetter
                  )}
                </div>
              </Link>
            )}
            <button onClick={toggleTheme} className={`p-2 rounded-lg ${isDark ? 'text-yellow-400' : 'text-gray-600'}`}>
              {isDark ? <FiSun size={18} /> : <FiMoon size={18} />}
            </button>
            <button onClick={() => setMenuOpen(!menuOpen)} className={`p-2 rounded-lg ${hoverBg} transition-colors`}>
              {menuOpen ? <FiX size={24} /> : <FiMenu size={24} />}
            </button>
          </div>
        </div>

        {/* Mobile menu */}
        {menuOpen && (
          <div className="md:hidden pb-4">
            <form onSubmit={handleSearch} className="mb-3">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm truyện..."
                    className={`w-full pl-4 pr-10 py-2 rounded-full ${searchBg} ${isDark ? 'text-gray-200' : 'text-gray-800'} ${searchPlaceholder} border ${searchBorder} focus:border-primary-500 focus:outline-none text-sm`}
                  />
                  <button type="submit" className={`absolute right-3 top-1/2 -translate-y-1/2 ${isDark ? 'text-gray-400' : 'text-gray-500'} hover:text-primary-400`}>
                    <FiSearch size={18} />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowFilters(!showFilters)}
                  className={`px-3 py-2 rounded-full border ${isDark ? 'border-gray-600' : 'border-gray-300'} ${isDark ? 'text-gray-400' : 'text-gray-500'} hover:text-primary-400 relative`}
                >
                  <FiSliders size={18} />
                  {hasActiveFilter && <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-primary-500 rounded-full" />}
                </button>
              </div>
            </form>

            {/* Mobile filter panel */}
            {showFilters && (
              <div className={`mb-3 p-3 rounded-xl ${filterPanelBg} border ${border}`}>
                <div className="mb-2">
                  <label className={`text-xs font-medium mb-1 block ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>📚 Thể loại</label>
                  <select
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    className={`w-full px-3 py-2 rounded-lg border text-sm ${isDark ? 'bg-[#1a1d29] border-gray-600 text-gray-200' : 'bg-white border-gray-200 text-gray-800'}`}
                  >
                    <option value="">Tất cả thể loại</option>
                    {categories.map((cat) => (
                      <option key={cat._id} value={cat.slug}>{cat.name}</option>
                    ))}
                  </select>
                </div>
                <div className="mb-2">
                  <label className={`text-xs font-medium mb-1 block ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>📋 Trạng thái</label>
                  <div className="flex flex-wrap gap-1.5">
                    {STATUS_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        onClick={() => setSelectedStatus(opt.value)}
                        className={`px-3 py-1.5 rounded-lg border text-xs transition-colors ${selectedStatus === opt.value ? chipActiveBg : chipInactiveBg}`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mb-2">
                  <label className={`text-xs font-medium mb-1 block ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>📖 Số chương</label>
                  <div className="flex flex-wrap gap-1.5">
                    {CHAPTER_RANGES.map((opt) => (
                      <button
                        key={opt.value}
                        onClick={() => setSelectedChapterRange(opt.value)}
                        className={`px-3 py-1.5 rounded-lg border text-xs transition-colors ${selectedChapterRange === opt.value ? chipActiveBg : chipInactiveBg}`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mb-2">
                  <label className={`text-xs font-medium mb-1 block ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>🔀 Sắp xếp</label>
                  <div className="flex flex-wrap gap-1.5">
                    {SORT_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        onClick={() => setSelectedSort(opt.value)}
                        className={`px-3 py-1.5 rounded-lg border text-xs transition-colors ${selectedSort === opt.value ? chipActiveBg : chipInactiveBg}`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex gap-2 mt-2">
                  {hasActiveFilter && (
                    <button onClick={clearFilters} className={`text-xs ${isDark ? 'text-gray-400' : 'text-gray-500'} hover:text-primary-400`}>✕ Xóa lọc</button>
                  )}
                  <button onClick={handleSearch} className="btn-primary px-4 py-1.5 rounded-lg text-sm flex-1">Tìm kiếm</button>
                </div>
              </div>
            )}

            {navLinks.map((link) => (
              <Link key={link.to} to={link.to} onClick={() => setMenuOpen(false)} className={`block py-2 px-3 ${textSub} hover:text-primary-400 ${hoverBg} rounded-lg transition-colors`}>
                {link.label}
              </Link>
            ))}
            {user && (
              <Link to="/ho-so" onClick={() => setMenuOpen(false)} className={`block py-2 px-3 ${textSub} hover:text-primary-400 ${hoverBg} rounded-lg transition-colors`}>
                👤 Hồ sơ
              </Link>
            )}
            <div className="flex items-center gap-3 px-3 mt-2">
              {user ? (
                <>
                  {isAdmin && <Link to="/admin" onClick={() => setMenuOpen(false)} className="text-sm text-yellow-400 hover:text-yellow-300">⚙️ Quản lý</Link>}
                  <button onClick={() => { logout(); setMenuOpen(false); }} className={`text-sm ${textSub} hover:text-primary-400`}>Đăng xuất</button>
                </>
              ) : (
                <>
                  <Link to="/dang-nhap" onClick={() => setMenuOpen(false)} className={`text-sm ${textSub} hover:text-primary-400`}>Đăng nhập</Link>
                  <Link to="/dang-ky" onClick={() => setMenuOpen(false)} className="text-sm text-primary-400 font-medium">Đăng ký</Link>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}