// File: public/js/flash.js
// Purpose: Browser-side behavior for admin pages.

// Shared flash notification: remove after 15 seconds, without blocking the UI.
(() => {
  const clearLater = (node) => setTimeout(() => node.remove(), 15000);
  document.querySelectorAll('[data-admin-flash]').forEach(clearLater);
  window.adminFlash = (message, type = 'success') => {
    const node = document.createElement('div');
    node.className = 'alert alert-' + (type === 'danger' ? 'danger' : 'success');
    node.setAttribute('role', 'alert');
    node.textContent = message;
    (document.querySelector('.app-content .container-fluid') || document.body).prepend(node);
    clearLater(node);
  };
  // Remove one-time notification parameters so refresh does not replay the alert.
  const url = new URL(location.href);
  if (url.searchParams.has('message') || url.searchParams.has('error')) {
    url.searchParams.delete('message'); url.searchParams.delete('error');
    history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  }
})();
