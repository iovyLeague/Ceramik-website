(function () {
  var root = document.documentElement;
  var btn  = document.getElementById('themeToggle');

  function getTheme() {
    var t = localStorage.getItem('theme');
    if (t === 'light' || t === 'dark') return t;
    return 'dark';
  }

  function applyTheme(t) {
    root.setAttribute('data-theme', t);
    if (btn) btn.setAttribute('aria-pressed', t === 'dark' ? 'true' : 'false');
  }

  function toggleTheme() {
    var current = root.getAttribute('data-theme') || getTheme();
    var next = current === 'dark' ? 'light' : 'dark';
    localStorage.setItem('theme', next);
    applyTheme(next);
  }

  applyTheme(getTheme());

  if (btn) btn.addEventListener('click', toggleTheme);

  try {
    var media = window.matchMedia('(prefers-color-scheme: dark)');
    media.addEventListener('change', function (e) {
      if (!localStorage.getItem('theme')) {
        applyTheme(e.matches ? 'dark' : 'light');
      }
    });
  } catch(e){}
})();
