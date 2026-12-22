/* Sho1re1 elastic map carousel cards — touch + pointer support. */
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
  function move(x, y, id, kind, event) {
    if (!active || active.id !== id || active.kind !== kind) return;
    var dx = x - active.x, dy = y - active.y;
    if (!active.dragging) {
      if (Math.abs(dx) > 9 && Math.abs(dx) > Math.abs(dy)) { active = null; return; }
      if (Math.abs(dy) < 5) return;
      active.dragging = true;
    }
    if (event && event.cancelable) event.preventDefault();
    active.dy = dy;
    if (!frame) frame = requestAnimationFrame(paint);
  }
  function paint() {
    frame = 0;
    if (!active || !active.dragging) return;
    var pull = Math.max(-125, Math.min(125, active.dy));
    var amount = Math.min(.16, Math.abs(pull) / 650);
    var y = pull * .72;
    var rotation = Math.max(-4.5, Math.min(4.5, pull * .035));
    active.card.style.transform = 'translate3d(0,' + y + 'px,0) rotate(' +
      rotation + 'deg) scale(' + (1 + amount) + ',' + (1 - amount * .78) + ')';
  }
  function finish(id, kind) {
    if (!active || (id != null && (active.id !== id || active.kind !== kind))) return;
    var card = active.card;
    active = null;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    card.style.transition = 'transform 620ms cubic-bezier(.16,1.65,.32,1)';
    card.style.transform = '';
    var clean = function () {
      card.style.removeProperty('transition');
      card.style.removeProperty('will-change');
      card.removeEventListener('transitionend', clean);
    };
    card.addEventListener('transitionend', clean);
    setTimeout(clean, 700);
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
        move(t.clientX, t.clientY, t.identifier, 'touch', e);
        break;
      }
    }
  }, { passive: false });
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
    move(e.clientX, e.clientY, e.pointerId, 'pointer', e);
  }, { passive: false });
  document.addEventListener('pointerup', function (e) {
    if (e.pointerType !== 'touch') finish(e.pointerId, 'pointer');
  }, { passive: true });
  document.addEventListener('pointercancel', function (e) {
    if (e.pointerType !== 'touch') finish(e.pointerId, 'pointer');
  }, { passive: true });
  window.addEventListener('blur', function () { if (active) finish(active.id, active.kind); });
})();
