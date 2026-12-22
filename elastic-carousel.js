/* Sho1re1 elastic map carousel cards
 * Vertical pull adds a soft, damped jelly stretch; release springs the card home.
 * Horizontal movement is left to the native carousel scroll.
 */
(function () {
  'use strict';
  if (window.__shoElasticCarouselInstalled) return;
  window.__shoElasticCarouselInstalled = true;

  var carousel = document.getElementById('carousel');
  if (!carousel) return;

  var active = null;
  var frame = 0;
  var latestY = 0;
  var reduceMotion = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function cardFrom(target) {
    return target && target.closest ? target.closest('.card') : null;
  }

  function paint() {
    frame = 0;
    if (!active) return;
    var dy = latestY - active.startY;
    var pull = Math.max(-105, Math.min(105, dy));
    var damped = pull * 0.58;
    var squash = Math.min(0.105, Math.abs(pull) / 900);
    var tilt = Math.max(-3.5, Math.min(3.5, pull * 0.027));
    var scaleX = 1 + squash;
    var scaleY = 1 - squash * 0.72;
    active.card.style.transform =
      'translate3d(0,' + damped.toFixed(2) + 'px,0) rotate(' +
      tilt.toFixed(2) + 'deg) scale(' + scaleX.toFixed(3) + ',' +
      scaleY.toFixed(3) + ')';
  }

  function springHome(card) {
    if (!card) return;
    card.style.transition = reduceMotion
      ? 'none'
      : 'transform 560ms cubic-bezier(.18,1.55,.32,1)';
    card.style.transform = '';
    var clear = function () {
      card.style.removeProperty('transition');
      card.style.removeProperty('will-change');
      card.removeEventListener('transitionend', clear);
    };
    card.addEventListener('transitionend', clear);
    window.setTimeout(clear, reduceMotion ? 0 : 620);
  }

  carousel.addEventListener('pointerdown', function (event) {
    if (reduceMotion || (event.pointerType === 'mouse' && event.button !== 0)) return;
    var card = cardFrom(event.target);
    if (!card || !carousel.contains(card)) return;
    active = {
      card: card,
      pointerId: event.pointerId,
      startY: event.clientY
    };
    latestY = event.clientY;
    card.style.willChange = 'transform';
  }, { passive: true });

  document.addEventListener('pointermove', function (event) {
    if (!active || event.pointerId !== active.pointerId) return;
    latestY = event.clientY;
    if (!frame) frame = window.requestAnimationFrame(paint);
  }, { passive: true });

  function finish(event) {
    if (!active || (event && event.pointerId !== active.pointerId)) return;
    var card = active.card;
    active = null;
    if (frame) {
      window.cancelAnimationFrame(frame);
      frame = 0;
    }
    springHome(card);
  }

  document.addEventListener('pointerup', finish, { passive: true });
  document.addEventListener('pointercancel', finish, { passive: true });
  window.addEventListener('blur', function () { finish(); });
})();
