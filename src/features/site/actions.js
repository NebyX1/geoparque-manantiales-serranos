export function initActions(c) {
  const menu = c.$('#mobile-menu');
  const menuToggle = c.$('#mobile-toggle');
  const menuOpen = () => menuToggle.getAttribute('aria-expanded') === 'true';
  c.listen(document, 'click', (event) => {
    const trigger = event.target instanceof Element ? event.target.closest('button,a') : null;
    if (!trigger) return;
    if (
      !c.currentDialog &&
      (trigger.hasAttribute('data-action') ||
        trigger.hasAttribute('data-gallery') ||
        trigger.hasAttribute('data-add-route'))
    )
      c.lastTrigger = trigger;
    if (trigger.matches('[data-close]')) {
      c.closeDialog();
      return;
    }
    if (trigger.dataset.save) {
      c.toggleSaved(trigger.dataset.save);
      return;
    }
    if (trigger.dataset.remove) {
      c.trip.items = c.trip.items.filter((i) => i.id !== Number(trigger.dataset.remove));
      c.persistTrip();
      c.renderTrip();
      return;
    }
    if (trigger.dataset.move) {
      const i = c.trip.items.findIndex((item) => item.id === Number(trigger.dataset.move));
      const j = i + Number(trigger.dataset.direction);
      if (j >= 0 && j < c.trip.items.length) {
        [c.trip.items[i], c.trip.items[j]] = [c.trip.items[j], c.trip.items[i]];
        c.persistTrip();
        c.renderTrip();
      }
      return;
    }
    if (trigger.dataset.addRoute) {
      const route = c.DATA.routes.find((r) => r.id === trigger.dataset.addRoute);
      const n = c.addItems(route.blocks.flatMap((b) => b.ids.map((id) => ({ id, day: b.day }))));
      c.renderTrip();
      c.openDialog('trip-dialog');
      c.toast(`${n} fichas nuevas guardadas. Tus selecciones anteriores se conservan.`);
      return;
    }
    if (trigger.hasAttribute('data-gallery')) {
      c.showGallery(Number(trigger.dataset.gallery));
      return;
    }
    if (trigger.hasAttribute('data-answer')) {
      c.answerQuiz(Number(trigger.dataset.answer));
      return;
    }
    const action = trigger.dataset.action;
    if (action === 'search') {
      c.renderSearch();
      c.openDialog('search-dialog', '#global-search');
    } else if (action === 'trip') {
      c.renderTrip();
      c.openDialog('trip-dialog');
    } else if (action === 'privacy') c.privacy();
    else if (action === 'guide') c.downloadGuide();
    else if (action === 'gallery') c.showGallery(0);
    else if (action === 'original-map') c.showGallery(0, true);
    else if (action === 'calendar') c.exportCalendar();
    else if (action === 'trip-download') {
      c.downloadBlob(
        c.tripMarkdown(),
        'mi-cuaderno-manantiales-serranos.md',
        'text/markdown;charset=utf-8',
      );
      c.toast('Tu cuaderno se descargó.');
    } else if (action === 'trip-print') c.printTrip();
    else if (action === 'trip-copy') void c.copyTrip();
    else if (action === 'trip-clear') {
      if (confirm('¿Quitar todas las fichas de tu cuaderno?')) {
        c.trip = c.emptyTrip();
        c.persistTrip();
        c.renderTrip();
        c.toast('Tu cuaderno quedó vacío.');
      }
    } else if (action === 'quiz' || action === 'quiz-restart') {
      c.quizIndex = 0;
      c.quizScore = 0;
      c.renderQuiz();
      c.openDialog('quiz-dialog');
    } else if (action === 'quiz-next') {
      c.quizIndex++;
      c.renderQuiz();
    }
    if (trigger.tagName === 'A' && trigger.getAttribute('href')?.startsWith('#')) {
      const href = trigger.getAttribute('href');
      if (menuOpen()) toggleMenu(false);
      if (href === location.hash) {
        event.preventDefault();
        c.handleHash();
      }
    }
  });
  c.listen(document, 'change', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    if (target.matches('[data-day]')) {
      const item = c.trip.items.find((i) => i.id === Number(target.dataset.day));
      if (item) {
        item.day = Number(target.value);
        c.persistTrip();
      }
    }
    if (target.id === 'trip-start-date') {
      c.trip.startDate = target.value;
      c.persistTrip();
    }
  });
  c.listen(
    document,
    'keydown',
    (event) => {
      if (event.key === 'Escape' && c.currentDialog) {
        event.preventDefault();
        event.stopPropagation();
        c.closeDialog();
      }
    },
    true,
  );
  c.listen(document, 'keydown', (event) => {
    if (document.querySelector('dialog[open]')) return;
    if (
      event.key === '/' &&
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      !event.repeat &&
      !menuOpen()
    ) {
      event.preventDefault();
      c.lastTrigger = c.$('[data-action="search"]');
      c.renderSearch();
      c.openDialog('search-dialog', '#global-search');
    }
    if (!menuOpen()) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      toggleMenu(false);
      menuToggle.focus({ preventScroll: true });
    }
    if (event.key === 'Tab') {
      const last = c.$$('a[href]', menu).at(-1);
      if (event.shiftKey && document.activeElement === menuToggle) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        menuToggle.focus();
      }
    }
  });
  function toggleMenu(open) {
    document.querySelector('main').inert = open;
    document.querySelector('footer').inert = open;
    c.$('.skip').inert = open;
    c.$('.site-header .brand').inert = open;
    menuToggle.setAttribute('aria-expanded', String(open));
    menuToggle.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
    menuToggle.innerHTML = c.icon(open ? 'close' : 'menu');
    c.syncScrollLock();
    if (open) {
      menu.scrollTop = 0;
      c.$('button:not([hidden])', menu)?.focus({ preventScroll: true });
    }
  }
  c.listen(menu, 'click', (event) => {
    if (menuOpen() && event.target instanceof Element && event.target.closest('a'))
      toggleMenu(false);
  });
  c.listen(menuToggle, 'click', () => toggleMenu(!menuOpen()));
  c.cleanups.push(() => {
    if (menuOpen()) toggleMenu(false);
  });

  Object.defineProperties(c, {
    menuOpen: { configurable: true, get: menuOpen },
    toggleMenu: { configurable: true, get: () => toggleMenu },
  });
}
