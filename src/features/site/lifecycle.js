import { initCore } from '../site/context.js';
import { initTripState } from '../trip/controller.js';
import { initDialogs } from '../site/dialogs.js';
import { initSearch } from '../search/controller.js';
import { initAtlas } from '../search/atlas.js';
import { initTripExports } from '../trip/exports.js';
import { initGeologicalStory } from '../motion/geologicalStory.js';
import { initMap } from '../map/controller.js';
import { initGallery } from '../gallery/controller.js';
import { initEducation } from '../education/controller.js';
import { initActions } from '../site/actions.js';
import { initPreferences } from '../motion/preferences.js';
import { initHero } from '../motion/hero.js';
import { initMotion } from '../motion/controller.js';
import { initPhotoResolution } from './photo-resolution.js';
import { initAccessibility } from './accessibility.js';
import { initSerrana } from '../serrana/controller';
let cleanupPage;
function reset() {
  cleanupPage?.();
  cleanupPage = undefined;
  document.body.style.overflow = '';
}
function init() {
  reset();
  const controller = new AbortController();
  const observers = [],
    frames = new Set(),
    timers = new Set(),
    intervals = new Set();
  const c = {
    cleanups: [],
    configureGeoMotion: () => {},
    updateGeoMotion: () => {},
    measureGeo: () => {},
    scheduleHero: () => {},
    filterPlaces: () => {},
    selectMap: () => {},
    updateMapZoom: () => {},
    focusTrigger(trigger) {
      if (!trigger?.isConnected) return;
      const target =
        trigger.closest('#mobile-menu') && !trigger.getClientRects().length
          ? document.getElementById('mobile-toggle')
          : trigger;
      target?.focus({ preventScroll: true });
    },
    listen(target, type, listener, options = {}) {
      target?.addEventListener(type, listener, {
        ...(typeof options === 'boolean' ? { capture: options } : options),
        signal: controller.signal,
      });
    },
    observer(callback, options) {
      const observer = new IntersectionObserver(callback, options);
      observers.push(observer);
      return {
        observe: (target) => target && observer.observe(target),
        unobserve: (target) => observer.unobserve(target),
        disconnect: () => observer.disconnect(),
      };
    },
    raf(callback) {
      const id = requestAnimationFrame((time) => {
        frames.delete(id);
        if (!controller.signal.aborted) callback(time);
      });
      frames.add(id);
      return id;
    },
    timeout(callback, delay) {
      const id = setTimeout(() => {
        timers.delete(id);
        if (!controller.signal.aborted) callback();
      }, delay);
      timers.add(id);
      return id;
    },
    interval(callback, delay) {
      const id = setInterval(() => {
        if (!controller.signal.aborted) callback();
      }, delay);
      intervals.add(id);
      return id;
    },
  };
  cleanupPage = () => {
    controller.abort();
    observers.forEach((observer) => observer.disconnect());
    frames.forEach(cancelAnimationFrame);
    timers.forEach(clearTimeout);
    intervals.forEach(clearInterval);
    c.cleanups.forEach((fn) => fn());
    document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close());
  };
  initAccessibility(c);
  initSerrana(c);
  initPhotoResolution(c);
  if (document.querySelector('[data-experience]')) {
    import('../experience/controller')
      .then(({ initExperience }) => {
        if (!controller.signal.aborted) return initExperience(c);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        console.warn('[Geoparque/experiencia] No se pudo iniciar el controlador', error);
        const fallback = document.getElementById('experience-fallback');
        const directory = document.getElementById('experience-directory');
        document.querySelector('[data-experience]').dataset.state = 'fallback';
        document.getElementById('experience-loading').hidden = true;
        document.getElementById('experience-canvas').tabIndex = -1;
        document.querySelector('.exp-tools').hidden = true;
        fallback.hidden = false;
        directory.prepend(fallback);
        directory.hidden = false;
        document.getElementById('experience-place-search').disabled = true;
        directory.querySelectorAll('button').forEach((button) => (button.hidden = true));
      });
    return;
  }
  // Only editorial pages include the place data needed by these controllers.
  if (!document.getElementById('page-data')) return;
  initCore(c);
  initTripState(c);
  initDialogs(c);
  initSearch(c);
  initAtlas(c);
  initTripExports(c);
  initGeologicalStory(c);
  initMap(c);
  initGallery(c);
  initEducation(c);
  initActions(c);
  initPreferences(c);
  initHero(c);
  initMotion(c);
  c.listen(window, 'geopark:toast', (event) => c.toast(event.detail));
  c.listen(window, 'geopark:open-trip', () => {
    c.renderTrip();
    c.openDialog('trip-dialog');
  });
  c.filterPlaces();
  c.updateSaveControls();
  c.selectMap(1);
  c.updateMapZoom();
  c.applyMotion();
  c.updateScroll();
  document.fonts?.ready.then(() => {
    if (!controller.signal.aborted) {
      c.measureGeo();
      c.updateScroll();
    }
  });
  if (c.routePattern.test(location.hash)) c.handleHash();
}
document.addEventListener('astro:before-swap', reset);
document.addEventListener('astro:page-load', init);
function restorePage(event) {
  if (!event.persisted) return;
  const canvas = document.getElementById('experience-canvas');
  // A disposed WebGL context belongs to its canvas; a restored scene needs a fresh surface.
  if (canvas) {
    canvas.closest('[data-experience]')?.setAttribute('data-state', 'loading');
    canvas.replaceWith(canvas.cloneNode(false));
  }
  document.dispatchEvent(new Event('astro:page-load'));
}
function startNativePage() {
  if (
    !cleanupPage &&
    document.getElementById('accessibility-dialog') &&
    !document.querySelector('[name="astro-view-transitions-enabled"]')
  ) {
    document.dispatchEvent(new Event('astro:page-load'));
  }
}
// The WebGL document uses native navigation and starts through the same page lifecycle.
if (document.readyState === 'complete') startNativePage();
else window.addEventListener('load', startNativePage, { once: true });
// Native navigation may retain this document in the browser's back/forward cache.
window.addEventListener('pagehide', reset);
window.addEventListener('pageshow', restorePage);
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    reset();
    document.removeEventListener('astro:before-swap', reset);
    document.removeEventListener('astro:page-load', init);
    window.removeEventListener('pagehide', reset);
    window.removeEventListener('pageshow', restorePage);
    window.removeEventListener('load', startNativePage);
  });
}
