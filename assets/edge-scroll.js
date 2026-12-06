/* 首页保留原生滚动，触及文档边缘后才给正文增加随距离递减的位移。 */
(function () {
  'use strict';

  const shell = document.querySelector('main.shell');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let pull = 0;
  let touchY = null;
  let touchX = 0;
  let releaseTimer;
  let cleanupTimer;

  function clear() {
    clearTimeout(releaseTimer);
    clearTimeout(cleanupTimer);
    pull = 0;
    delete shell.dataset.edge;
    shell.style.removeProperty('--edge-offset');
  }

  function release() {
    if (!pull) return;
    clearTimeout(releaseTimer);
    shell.dataset.edge = 'release';
    shell.style.setProperty('--edge-offset', '0px');
    pull = 0;
    cleanupTimer = setTimeout(clear, 330);
  }

  function atEdge(direction) {
    const doc = document.scrollingElement;
    return direction > 0 ? doc.scrollTop <= 1 :
      doc.scrollTop + doc.clientHeight >= doc.scrollHeight - 1;
  }

  function scrollsInside(target, delta) {
    for (let el = target; el && el !== shell; el = el.parentElement) {
      if (!(el instanceof HTMLElement)) continue;
      if (el.matches('select,textarea,[contenteditable="true"]')) return true;
      if (el.scrollHeight <= el.clientHeight ||
          !['auto', 'scroll'].includes(getComputedStyle(el).overflowY)) continue;
      if (delta > 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true;
    }
    return false;
  }

  function drag(event, delta) {
    if (!delta || reduced.matches || !event.cancelable || scrollsInside(event.target, delta)) return;
    if (!atEdge(delta)) { release(); return; }
    event.preventDefault();
    clearTimeout(cleanupTimer);
    clearTimeout(releaseTimer);
    if (Math.sign(delta) !== Math.sign(pull)) pull = 0;
    pull += delta;
    const distance = Math.abs(pull);
    const offset = Math.sign(pull) * 80 * distance / (160 + distance);
    shell.dataset.edge = 'drag';
    shell.style.setProperty('--edge-offset', offset.toFixed(2) + 'px');
  }

  shell.addEventListener('wheel', function (event) {
    if (event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1;
    drag(event, -event.deltaY * unit);
    if (pull) releaseTimer = setTimeout(release, 100);
  }, { passive: false });

  shell.addEventListener('touchstart', function (event) {
    clear();
    touchY = event.touches.length === 1 ? event.touches[0].clientY : null;
    if (touchY !== null) touchX = event.touches[0].clientX;
  }, { passive: true });
  shell.addEventListener('touchmove', function (event) {
    if (touchY === null || event.touches.length !== 1) return;
    const point = event.touches[0];
    const delta = point.clientY - touchY;
    const horizontal = point.clientX - touchX;
    touchY = point.clientY;
    touchX = point.clientX;
    if (Math.abs(delta) > Math.abs(horizontal)) drag(event, delta);
  }, { passive: false });
  function endTouch() { touchY = null; release(); }
  shell.addEventListener('touchend', endTouch, { passive: true });
  shell.addEventListener('touchcancel', endTouch, { passive: true });
  reduced.addEventListener('change', clear);
})();
