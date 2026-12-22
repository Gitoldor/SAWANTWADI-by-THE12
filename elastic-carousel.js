/* Sho1re1 elastic map carousel cards — all-direction jelly drag. */
(function () {
  'use strict';
  if (window.__shoElasticCarouselInstalled) return;
  window.__shoElasticCarouselInstalled = true;
  var carousel = document.getElementById('carousel');
  if (!carousel) return;

  var active = null, frame = 0, reduceMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function findCard(target) {
    var card = target && target.closest ? target.closest('.card') : null;
    return card && carousel.contains(card) ? card : null;
  }
  function start(card, x, y, id, kind) {
    if (!card || reduceMotion) return;
    active = { card: card, x: x, y: y, id: id, kind: kind, dragging: false };
    card.style.willChange = 'transform';
  }
  function move(x, y, id, kind) {
    if (!active || active.id !== id || active.kind !== kind) return;
    var dx = x - active.x, dy = y - active.y;
    if (!active.dragging) {
      if (Math.hypot(dx, dy) < 5) return;
      active.dragging = true;
    }
    active.dx = dx;
    active.dy = dy;
    if (!frame) frame = requestAnimationFrame(paint);
  }
  function paint() {
    frame = 0;
    if (!active || !active.dragging) return;
    var dx = Math.max(-115, Math.min(115, active.dx));
    var dy = Math.max(-115, Math.min(115, active.dy));
    var distance = Math.hypot(dx, dy);
    var amount = Math.min(.19, distance / 620);
    var angle = Math.atan2(dy, dx);
    var sx = 1 + amount * Math.cos(angle) * Math.cos(angle) -
      amount * .72 * Math.sin(angle) * Math.sin(angle);
    var sy = 1 + amount * Math.sin(angle) * Math.sin(angle) -
      amount * .72 * Math.cos(angle) * Math.cos(angle);
    var rotation = Math.max(-5, Math.min(5, (dx - dy) * .022));
    active.card.style.transform = 'translate3d(' + dx * .62 + 'px,' +
      dy * .62 + 'px,0) rotate(' + rotation + 'deg) scale(' + sx + ',' + sy + ')';
  }
  function finish(id, kind) {
    if (!active || (id != null && (active.id !== id || active.kind !== kind))) return;
    var card = active.card;
    active = null;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    card.style.transition = 'transform 650ms cubic-bezier(.16,1.65,.32,1)';
    card.style.transform = '';
    var clean = function () {
      card.style.removeProperty('transition');
      card.style.removeProperty('will-change');
      card.removeEventListener('transitionend', clean);
    };
    card.addEventListener('transitionend', clean);
    setTimeout(clean, 720);
  }

  carousel.addEventListener('touchstart', function (e) {
    if (e.touches.length !== 1) return;
    var t = e.touches[0];
    start(findCard(e.target), t.clientX, t.clientY, t.identifier, 'touch');
  }, { passive: true });
  document.addEventListener('touchmove', function (e) {
    if (!active || active.kind !== 'touch') return;
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      if (t.identifier === active.id) {
        move(t.clientX, t.clientY, t.identifier, 'touch');
        break;
      }
    }
  }, { passive: true });
  document.addEventListener('touchend', function (e) {
    if (!active || active.kind !== 'touch') return;
    for (var i = 0; i < e.changedTouches.length; i++)
      if (e.changedTouches[i].identifier === active.id) { finish(active.id, 'touch'); break; }
  }, { passive: true });
  document.addEventListener('touchcancel', function () {
    if (active && active.kind === 'touch') finish(active.id, 'touch');
  }, { passive: true });

  carousel.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'touch' || (e.pointerType === 'mouse' && e.button !== 0)) return;
    start(findCard(e.target), e.clientX, e.clientY, e.pointerId, 'pointer');
  }, { passive: true });
  document.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') return;
    move(e.clientX, e.clientY, e.pointerId, 'pointer');
  }, { passive: true });
  document.addEventListener('pointerup', function (e) {
    if (e.pointerType !== 'touch') finish(e.pointerId, 'pointer');
  }, { passive: true });
  document.addEventListener('pointercancel', function (e) {
    if (e.pointerType !== 'touch') finish(e.pointerId, 'pointer');
  }, { passive: true });
  window.addEventListener('blur', function () { if (active) finish(active.id, active.kind); });
})();
