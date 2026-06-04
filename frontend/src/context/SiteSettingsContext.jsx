import { createContext, useContext, useState, useEffect } from 'react';
import { siteSettingsAPI } from '../services/api';

const SiteSettingsContext = createContext({
  siteName: 'mtruyenhay',
  logoUrl: '',
  faviconUrl: '/favicon.svg',
  contactEmail: 'contact@mtruyenhay.com',
  loading: true,
});

export function SiteSettingsProvider({ children }) {
  const [settings, setSettings] = useState({
    siteName: 'mtruyenhay',
    logoUrl: '',
    faviconUrl: '/favicon.svg',
    contactEmail: 'contact@mtruyenhay.com',
    loading: true,
  });

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      const res = await siteSettingsAPI.get();
      const data = res.data.data;
      const newSettings = {
        siteName: data.siteName || 'mtruyenhay',
        logoUrl: data.logoUrl || '',
        faviconUrl: data.faviconUrl || '/favicon.svg',
        contactEmail: data.contactEmail || 'contact@mtruyenhay.com',
        loading: false,
      };
      setSettings(newSettings);

      // Update document title
      if (data.siteName && data.siteName !== 'mtruyenhay') {
        document.title = document.title.replace(/mtruyenhay/g, data.siteName);
      }

      // Update favicon
      if (data.faviconUrl) {
        const link = document.querySelector("link[rel*='icon']") || document.createElement('link');
        link.type = data.faviconUrl.endsWith('.ico') ? 'image/x-icon' : 'image/svg+xml';
        link.rel = 'icon';
        link.href = data.faviconUrl;
        document.head.appendChild(link);
      }
    } catch (e) {
      setSettings(prev => ({ ...prev, loading: false }));
    }
  };

  return (
    <SiteSettingsContext.Provider value={settings}>
      {children}
    </SiteSettingsContext.Provider>
  );
}

export function useSiteSettings() {
  return useContext(SiteSettingsContext);
}

export default SiteSettingsContext;