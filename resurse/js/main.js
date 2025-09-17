(function() {
  function setHeaderOffset() {
    const el = document.querySelector('header');
    const h = el ? el.offsetHeight : 0;
    document.documentElement.style.setProperty('--header-h', h + 'px');
  }

  // Run as soon as DOM is ready
  document.addEventListener('DOMContentLoaded', setHeaderOffset);

  // Recalculate after full load (images, fonts)
  window.addEventListener('load', setHeaderOffset);

  // Recalculate on resize
  window.addEventListener('resize', setHeaderOffset);
})();


 document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.submenu-toggle').forEach(toggle => {
      toggle.addEventListener('click', e => {
        e.preventDefault();
        const parent = toggle.closest('.has-submenu');
        parent.classList.toggle('open');
      });
    });
  });

  document.addEventListener('DOMContentLoaded', () => {
  const cb   = document.querySelector('.menu-toggle');   // your checkbox
  const menu = document.querySelector('#primary-menu');
  if (!menu) return;

  // close after clicking any real link
  menu.addEventListener('click', (e) => {
    const a = e.target.closest('a');
    if (!a) return;

    const li = a.parentElement;
    const hasSub = li && li.querySelector(':scope > ul');
    const isSmall = matchMedia('(max-width: 768px)').matches;

    if (isSmall && hasSub && (a.getAttribute('href') === '#' || a.classList.contains('submenu-toggle'))) {
      e.preventDefault();
      li.classList.toggle('is-open');
      return;
    }
    if (cb) cb.checked = false; // close the burger
  });
});


(function () {
  const btn = document.getElementById('backToTop');
  const offers = document.getElementById('offers');
  if (!btn || !offers) return;

  const headerH = () => {
    const v = getComputedStyle(document.documentElement)
      .getPropertyValue('--header-h') || '0';
    return parseInt(v) || 0;
  };

  // Observer: triggers when the top of #offers hits the viewport,
  // corrected by the sticky header height
  if ('IntersectionObserver' in window) {
    const obs = new IntersectionObserver((entries) => {
      const e = entries[0];
      if (e.isIntersecting) {
        btn.classList.add('is-visible');
      } else {
        // If the top of #offers is below the header again, hide the button
        const top = offers.getBoundingClientRect().top;
        if (top > headerH()) btn.classList.remove('is-visible');
      }
    }, { root: null, rootMargin: `-${headerH()}px 0px 0px 0px`, threshold: 0 });

    obs.observe(offers);
  } else {
    // Fallback: simple scroll check
    const onScroll = () => {
      const top = offers.getBoundingClientRect().top;
      if (top <= headerH()) btn.classList.add('is-visible');
      else btn.classList.remove('is-visible');
    };
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll, { passive: true });
    onScroll();
  }
})();