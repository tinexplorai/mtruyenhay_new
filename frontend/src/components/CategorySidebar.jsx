import { Link } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { categoriesAPI } from '../services/api';
import { useTheme } from '../context/ThemeContext';

export default function CategorySidebar() {
  const [categories, setCategories] = useState([]);
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  useEffect(() => {
    categoriesAPI.getAll()
      .then((res) => setCategories(res.data.data || []))
      .catch(() => {});
  }, []);

  if (categories.length === 0) return null;

  const cardBg = isDark ? 'bg-[#2a2d3a]' : 'bg-white shadow';
  const tagBg = isDark ? 'bg-[#1a1d29]' : 'bg-gray-100';
  const tagText = isDark ? 'text-gray-400' : 'text-gray-600';

  return (
    <aside className="w-full">
      <h3 className="section-title text-base">📚 Thể loại</h3>
      <div className={`${cardBg} rounded-lg p-4`}>
        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <Link key={cat._id} to={`/the-loai/${cat.slug}`}
              className={`text-sm px-3 py-1.5 rounded-full ${tagBg} ${tagText} hover:bg-primary-500 hover:text-white transition-colors`}>
              {cat.name}
            </Link>
          ))}
        </div>
      </div>
    </aside>
  );
}