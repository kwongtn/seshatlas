// Applies the saved theme before first paint (an external file: the CSP allows no inline script).
try {
  const theme = localStorage.getItem('seshatlas:theme');
  if (theme === '"light"' || theme === '"dark"') {
    document.documentElement.dataset.theme = JSON.parse(theme);
  }
} catch {
  // storage blocked: follow the system
}
