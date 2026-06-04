import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

export default function Register() {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { register } = useAuth();
  const navigate = useNavigate();
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const cardBg = isDark ? 'bg-[#2a2d3a]' : 'bg-white shadow-lg';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const labelClass = isDark ? 'text-gray-300' : 'text-gray-700';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!username || !email || !password) {
      setError('Vui lòng nhập đầy đủ thông tin');
      return;
    }
    if (password.length < 6) {
      setError('Mật khẩu phải có ít nhất 6 ký tự');
      return;
    }
    if (password !== confirmPassword) {
      setError('Mật khẩu không khớp');
      return;
    }
    setLoading(true);
    try {
      await register(username, email, password);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.message || 'Đăng ký thất bại');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4">
      <Helmet>
        <title>Đăng ký - mtruyenhay</title>
      </Helmet>

      <div className="w-full max-w-md">
        <div className={`${cardBg} rounded-xl p-8`}>
          <h1 className={`text-2xl font-bold text-center ${textMain} mb-6`}>Đăng ký</h1>

          {error && (
            <div className="bg-red-500/20 text-red-400 text-sm p-3 rounded-lg mb-4">{error}</div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className={`block text-sm font-medium mb-1 ${labelClass}`}>Tên người dùng</label>
              <input type="text" value={username} onChange={(e) => setUsername(e.target.value)}
                placeholder="username" className="input-field" required />
            </div>
            <div>
              <label className={`block text-sm font-medium mb-1 ${labelClass}`}>Email</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                placeholder="your@email.com" className="input-field" required />
            </div>
            <div>
              <label className={`block text-sm font-medium mb-1 ${labelClass}`}>Mật khẩu</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
                placeholder="Ít nhất 6 ký tự" className="input-field" required minLength={6} />
            </div>
            <div>
              <label className={`block text-sm font-medium mb-1 ${labelClass}`}>Xác nhận mật khẩu</label>
              <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Nhập lại mật khẩu" className="input-field" required />
            </div>
            <button type="submit" disabled={loading}
              className="btn-primary w-full !py-2.5 disabled:opacity-50">
              {loading ? 'Đang đăng ký...' : 'Đăng ký'}
            </button>
          </form>

          <p className={`text-center text-sm mt-6 ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
            Đã có tài khoản?{' '}
            <Link to="/dang-nhap" className="text-primary-500 hover:text-primary-400 font-medium">Đăng nhập</Link>
          </p>
        </div>
      </div>
    </div>
  );
}