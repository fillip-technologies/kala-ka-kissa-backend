import { ADMIN_ENDPOINTS } from '../shared/apiEndpoints.js';
import { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useNavigate, useLocation } from 'react-router-dom';
import { api } from './api.js';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import CatalogList from './pages/CatalogList.jsx';
import { ContentList } from './pages/Content.jsx';
import Users from './pages/Users.jsx';
import { SiteList, SectionEditor, SiteInbox } from './pages/SiteContent.jsx';
import PageContent from './pages/PageContent.jsx';
import MediaLibrary from './pages/MediaLibrary.jsx';
import MyPage from './pages/MyPage.jsx';
import ArtCategoryForm from './pages/ArtCategoryForm.jsx';
import ArtProductForm from './pages/ArtProductForm.jsx';
import CraftCategoryForm from './pages/CraftCategoryForm.jsx';
import CraftProductForm from './pages/CraftProductForm.jsx';
import ArtistProfileForm from './pages/ArtistProfileForm.jsx';
import ArtistStoryForm from './pages/ArtistStoryForm.jsx';
import EventForm from './pages/EventForm.jsx';
import PodcastForm from './pages/PodcastForm.jsx';
import OpportunityForm from './pages/OpportunityForm.jsx';
import NewsForm from './pages/NewsForm.jsx';
import HomeBannerForm from './pages/HomeBannerForm.jsx';
import HomeCraftForm from './pages/HomeCraftForm.jsx';

import CommerceOrders from './pages/CommerceOrders.jsx';
import CommerceInventory from './pages/CommerceInventory.jsx';
import CommerceReports from './pages/CommerceReports.jsx';
import CommerceHistory from './pages/CommerceHistory.jsx';
import CommerceSettings from './pages/CommerceSettings.jsx';
import CommercePricing from './pages/CommercePricing.jsx';
export default function AdminApp() {
  const [account, setAccount] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const location = useLocation();
  useEffect(() => {
    api(ADMIN_ENDPOINTS.ME)
      .then((result) => setAccount(result.account))
      .catch((err) => {
        if (err.status !== 401) setError(err.message);
      })
      .finally(() => setLoading(false));
  }, []);
  function onLogin(value) {
    setAccount(value);
    navigate('/', { replace: true });
  }
  async function onLogout() {
    await api(ADMIN_ENDPOINTS.LOGOUT, 'POST');
    setAccount(null);
    navigate('/login', { replace: true });
  }
  if (loading) return <div className="p-4">Checking login...</div>;
  if (error)
    return (
      <div className="container py-4">
        <div className="alert alert-danger">{error}</div>
        <button className="btn btn-primary" onClick={() => window.location.reload()}>
          Retry
        </button>
      </div>
    );
  if (!account)
    return (
      <Routes>
        <Route path="/login" element={<Login onLogin={onLogin} />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  return (
    <Routes>
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route element={<Layout account={account} onLogout={onLogout} />}>
        <Route
          index
          element={
            <>
              <Dashboard />
              <CommerceOrders />
            </>
          }
        />
        <Route path="commerce/orders" element={<CommerceOrders />} />
        <Route path="commerce/inventory" element={<CommerceInventory />} />
        <Route path="commerce/reports" element={<CommerceReports account={account} />} />
        <Route
          path="commerce/history"
          element={<CommerceHistory key="history" account={account} />}
        />
        <Route
          path="commerce/payments"
          element={<CommerceHistory key="payments" payments account={account} />}
        />
        <Route path="commerce/preview" element={<CommercePricing account={account} />} />
        {account.role === 'superadmin' && (
          <Route path="commerce/settings" element={<CommerceSettings />} />
        )}
        {/* Each module has its own form file and explicit route. */}
        <Route
          path="art_category"
          element={<CatalogList key="art_category" module="art_category" />}
        />
        <Route
          path="art_category/create"
          element={<ArtCategoryForm key={location.pathname} />}
        />
        <Route
          path="art_category/:id/edit"
          element={<ArtCategoryForm key={location.pathname} />}
        />
        <Route
          path="art_products"
          element={<CatalogList key="art_products" module="art_products" />}
        />
        <Route
          path="art_products/create"
          element={<ArtProductForm key={location.pathname} />}
        />
        <Route
          path="art_products/:id/edit"
          element={<ArtProductForm key={location.pathname} />}
        />
        <Route
          path="craft_categories"
          element={<CatalogList key="craft_categories" module="craft_categories" />}
        />
        <Route
          path="craft_categories/create"
          element={<CraftCategoryForm key={location.pathname} />}
        />
        <Route
          path="craft_categories/:id/edit"
          element={<CraftCategoryForm key={location.pathname} />}
        />
        <Route
          path="craft_products"
          element={<CatalogList key="craft_products" module="craft_products" />}
        />
        <Route
          path="craft_products/create"
          element={<CraftProductForm key={location.pathname} />}
        />
        <Route
          path="craft_products/:id/edit"
          element={<CraftProductForm key={location.pathname} />}
        />
        <Route
          path="artist_profiles"
          element={<CatalogList key="artist_profiles" module="artist_profiles" />}
        />
        <Route
          path="artist_profiles/create"
          element={<ArtistProfileForm key={location.pathname} />}
        />
        <Route
          path="artist_profiles/:id/edit"
          element={<ArtistProfileForm key={location.pathname} />}
        />
        <Route
          path="artist_stories"
          element={<CatalogList key="artist_stories" module="artist_stories" />}
        />
        <Route
          path="artist_stories/create"
          element={<ArtistStoryForm key={location.pathname} />}
        />
        <Route
          path="artist_stories/:id/edit"
          element={<ArtistStoryForm key={location.pathname} />}
        />
        <Route path="art_create" element={<Navigate to="/art_products/create" replace />} />
        {account.role === 'superadmin' && (
          <>
            <Route path="pages/:page" element={<PageContent key={location.pathname} />} />
            <Route path="media" element={<MediaLibrary />} />
            <Route path="my-page" element={<MyPage />} />
            <Route path="site/sections" element={<SectionEditor />} />
            <Route path="site/inbox/:kind" element={<SiteInbox key={location.pathname} />} />
            <Route path="site/:section" element={<SiteList key={location.pathname} />} />
            <Route
              path="site/events/edit/:id"
              element={<EventForm key={location.pathname} />}
            />
            <Route
              path="site/podcasts/edit/:id"
              element={<PodcastForm key={location.pathname} />}
            />
            <Route
              path="site/opportunities/edit/:id"
              element={<OpportunityForm key={location.pathname} />}
            />
            <Route path="site/news/edit/:id" element={<NewsForm key={location.pathname} />} />
          </>
        )}
        {account.role === 'superadmin' && (
          <>
            <Route path="content/:section" element={<ContentList key={location.pathname} />} />
            <Route
              path="content/banners/edit/:id"
              element={<HomeBannerForm key={location.pathname} />}
            />
            <Route
              path="content/crafts/edit/:id"
              element={<HomeCraftForm key={location.pathname} />}
            />
            <Route path="users" element={<Users />} />
          </>
        )}
        <Route
          path="*"
          element={
            <div className="alert alert-warning">Page not found or access not permitted.</div>
          }
        />
      </Route>
    </Routes>
  );
}
