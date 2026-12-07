import { APP_CONFIG } from '../../shared/apiEndpoints.js';
import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { websitePages } from '../../config/pageRegistry.js';

const catalogLinks = [
  ['Art Categories', '/art_category'],
  ['Art Products / Paintings', '/art_products'],
  ['Craft Categories', '/craft_categories'],
  ['Craft Products', '/craft_products'],
  ['Artist Profiles', '/artist_profiles'],
  ['Stories of Artists', '/artist_stories'],
];

export default function Layout({ account, onLogout }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [error, setError] = useState('');
  function links(items) {
    return items.map(([label, url]) => (
      <li className="nav-item" key={url}>
        <NavLink
          end={url === '/'}
          className="nav-link text-white fw-medium fs-7 text-bold "
          to={url}
          onClick={() => setMenuOpen(false)}
        >
          {label}
        </NavLink>
      </li>
    ));
  }
  async function logout() {
    try {
      await onLogout();
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <div
      className={
        'app-wrapper layout-fixed sidebar-expand-lg' + (menuOpen ? ' admin-menu-open' : '')
      }
    >
      <nav className="app-header navbar navbar-expand bg-body">
        <div className="container-fluid">
          <button
            className="btn btn-outline-secondary d-lg-none"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Toggle menu"
          >
            ☰
          </button>
          <a href={APP_CONFIG.websiteOrigin} className="navbar-brand ms-2">
            View website
          </a>
          <div className="ms-auto d-flex align-items-center gap-2">
            <span>
              {account.username} · {account.role}
            </span>
            <button className="btn btn-outline-danger btn-sm" onClick={logout}>
              Logout
            </button>
          </div>
        </div>
      </nav>
      <aside className="app-sidebar shadow" data-bs-theme="dark">
        <div className="sidebar-brand">
          <NavLink to="/" className="brand-link">
            Kala Ka Kissa
          </NavLink>
        </div>
        <div className="sidebar-wrapper">
          <nav className="mt-2">
            <ul className="nav sidebar-menu flex-column" role="list">
              <li className="nav-header text-warning fw-medium fs-7 text-bold">MAIN</li>
              {links([['Dashboard', '/']])}
              <li className="nav-header">COMMERCE</li>
              {links([
                ['Orders & history', '/commerce/orders'],
                ['Inventory', '/commerce/inventory'],
                ['Reports & accounting', '/commerce/reports'],
                ['Payment history', '/commerce/payments'],
                ['Audit history', '/commerce/history'],
                ['GST & commission preview', '/commerce/preview'],
              ])}
              {account.role === 'superadmin' &&
                links([['Commerce settings', '/commerce/settings']])}

              <li className="nav-header text-warning fw-medium fs-7 text-bold">
                CATALOG MANAGEMENT
              </li>
              {links(catalogLinks)}
              {account.role === 'superadmin' && (
                <>
                  <li className="nav-header text-warning fw-medium fs-7 text-bold">
                    WEBSITE PAGES
                  </li>
                  {links(websitePages.map((page) => [page.label, `/pages/${page.key}`]))}
                  {links([['Media Library', '/media']])}
                  <li className="nav-header text-warning fw-medium fs-7 text-bold">
                    HOMEPAGE MANAGEMENT
                  </li>
                  {links([
                    ['Homepage Banners', '/content/banners'],
                    ['Homepage Crafts', '/content/crafts'],
                    ['Website Sections & Navbar', '/site/sections'],
                    ['Exhibitions & Events', '/site/events'],
                    ['Street Podcasts', '/site/podcasts'],
                    ['Artist Opportunities', '/site/opportunities'],
                    ['Art News', '/site/news'],
                    ['Opportunity Submissions', '/site/inbox/submissions'],
                    ['Opportunity Applications', '/site/inbox/applications'],
                    ['Enquiries', '/site/inbox/enquiries'],
                  ])}
                  <li className="nav-header text-warning fw-medium fs-7 text-bold">
                    USER MANAGEMENT
                  </li>
                  {links([
                    ['User Approval', '/users'],
                    ['My Page (code example)', '/my-page'],
                  ])}
                </>
              )}
            </ul>
          </nav>
        </div>
      </aside>
      {menuOpen && (
        <button
          className="admin-menu-backdrop d-lg-none"
          aria-label="Close menu"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <main className="app-main">
        <div className="app-content py-4">
          <div className="container-fluid">
            {error && <div className="alert alert-danger">{error}</div>}
            <Outlet />
          </div>
        </div>
      </main>
      <footer className="app-footer">
        <strong>Kala Ka Kissa</strong> · Administration
      </footer>
    </div>
  );
}
