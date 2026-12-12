// Aplica el tema guardado antes del primer pintado (archivo externo para cumplir la CSP sin 'unsafe-inline')
(function () {
  try {
    var savedTheme = localStorage.getItem('cuentalo_theme');
    if (savedTheme === 'light') {
      document.documentElement.classList.remove('dark');
    } else {
      document.documentElement.classList.add('dark');
      if (!savedTheme) localStorage.setItem('cuentalo_theme', 'dark');
    }
  } catch (e) {
    document.documentElement.classList.add('dark');
  }
})();
