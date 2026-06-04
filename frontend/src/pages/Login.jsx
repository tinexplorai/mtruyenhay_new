import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const cardBg = isDark ? 'bg-[#2a2d3a]' : 'bg-white shadow-lg';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-300' : 'text-gray-700';
  const labelClass = isDark ? 'text-gray-300' : 'text-gray-700';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email || !password) {
      setError('Vui lòng nhập đầy đủ thông tin');
      return;
    }
    setLoading(true);
    try {
      const userData = await login(email, password);
      navigate(userData.role === 'admin' ? '/admin' : '/');
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || 'Đăng nhập thất bại. Vui lòng kiểm tra lại email và mật khẩu.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4">
      <Helmet>
        <title>Đăng nhập - mtruyenhay</title>
      </Helmet>

      <div className="w-full max-w-md">
        <div className={`${cardBg} rounded-xl p-8`}>
          <h1 className={`text-2xl font-bold text-center ${textMain} mb-6`}>
            Đăng nhập
          </h1>

          {error && (
            <div className="flex items-center gap-2 bg-red-500/20 border border-red-500/30 text-red-400 text-sm p-3 rounded-lg mb-4">
              <span>⚠️</span>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className={`block text-sm font-medium mb-1 ${labelClass}`}>Email</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                placeholder="your@email.com" className="input-field" required />
            </div>
            <div>
              <label className={`block text-sm font-medium mb-1 ${labelClass}`}>Mật khẩu</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••" className="input-field" required />
            </div>
            <button type="submit" disabled={loading}
              className="btn-primary w-full !py-2.5 disabled:opacity-50">
              {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
            </button>
          </form>

          <p className={`text-center text-sm mt-6 ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
            Chưa có tài khoản?{' '}
            <Link to="/dang-ky" className="text-primary-500 hover:text-primary-400 font-medium">Đăng ký ngay</Link>
          </p>
        </div>
      </div>
    </div>
  );
}