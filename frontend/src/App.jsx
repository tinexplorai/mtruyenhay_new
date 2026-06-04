import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import Home from './pages/Home';
import StoryList from './pages/StoryList';
import StoryDetail from './pages/StoryDetail';
import ChapterRead from './pages/ChapterRead';
import CategoryPage from './pages/CategoryPage';
import SearchPage from './pages/SearchPage';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Profile from './pages/Profile';
import AdminPage from './pages/AdminPage';
import Terms from './pages/Terms';
import Privacy from './pages/Privacy';
import DMCA from './pages/DMCA';
import NotFound from './pages/NotFound';
import ScrollToTop from './components/ScrollToTop';
import ToastContainer from './components/Toast';
import { SiteSettingsProvider } from './context/SiteSettingsContext';

function App() {
  return (
    <SiteSettingsProvider>
      <ScrollToTop />
      <ToastContainer />
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="danh-sach" element={<StoryList />} />
          <Route path="truyen/:slug" element={<StoryDetail />} />
          <Route path="truyen/:slug/:chapterSlug" element={<ChapterRead />} />
          <Route path="the-loai/:slug" element={<CategoryPage />} />
          <Route path="tim-kiem" element={<SearchPage />} />
          <Route path="dang-nhap" element={<Login />} />
          <Route path="dang-ky" element={<Register />} />
          <Route path="ho-so" element={<Profile />} />
          <Route path="quan-ly" element={<Dashboard />} />
          <Route path="dieu-khoan" element={<Terms />} />
          <Route path="chinh-sach-bao-mat" element={<Privacy />} />
          <Route path="bao-cao-ban-quyen" element={<DMCA />} />
          <Route path="admin" element={<AdminPage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </SiteSettingsProvider>
  );
}

export default App;