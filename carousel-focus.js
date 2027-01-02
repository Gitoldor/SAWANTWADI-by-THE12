/* Sho1re1 map-card carousel focus and native swipe snapping.
 * Scoped to #carousel so feed/inbox/other carousels are never affected.
 */
(function () {
  'use strict';

  if (window.__sho1re1CarouselFocusInstalled) return;
  window.__sho1re1CarouselFocusInstalled = true;

  var teleportTimer = null;

  function getCarousel() {
    return document.getElementById('carousel');
  }

  function getCards(carousel) {
    return carousel ? carousel.querySelectorAll('.card') : [];
  }

  // Measure the card and rail in the same viewport coordinate space. This
  // remains correct when card transforms, gaps, or responsive sizing change.
  function getCenteredLeft(carousel, card) {
    var rail = carousel.getBoundingClientRect();
    var rect = card.getBoundingClientRect();
    return Math.max(0, Math.min(
      carousel.scrollWidth - carousel.clientWidth,
      carousel.scrollLeft + rect.left + rect.width / 2 -
        (rail.left + carousel.clientWidth / 2)
    ));
  }

  function centerCard(card, behavior) {
    var carousel = getCarousel();
    if (!carousel || !card || !carousel.contains(card)) return;
    carousel.scrollTo({
      left: getCenteredLeft(carousel, card),
      behavior: behavior || 'smooth'
    });
  }

  function syncCenteredCard() {
    var carousel = getCarousel();
    if (!carousel) return;
    var cards = getCards(carousel);
    if (!cards.length) return;

    var rail = carousel.getBoundingClientRect();
    var centerX = rail.left + carousel.clientWidth / 2;
    var nearest = null;

    // Hit-test the rail centre first. This avoids measuring every card on
    // every scroll frame, which is especially important on low-end phones.
    var hit = document.elementFromPoint(centerX, rail.top + rail.height / 2);
    nearest = hit && hit.closest ? hit.closest('#carousel .card') : null;
    if (nearest && !carousel.contains(nearest)) nearest = null;

    // Fallback for gaps or overlays that cover the centre point.
    if (!nearest) {
      var nearestDistance = Infinity;
      cards.forEach(function (card) {
        var rect = card.getBoundingClientRect();
        if (!rect.width || rect.right <= rail.left || rect.left >= rail.right) return;
        var distance = Math.abs(rect.left + rect.width / 2 - centerX);
        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearest = card;
        }
      });
    }

    if (nearest && typeof cardRefs !== 'undefined' &&
        Array.isArray(cardRefs) && typeof window.setActive === 'function') {
      var index = cardRefs.indexOf(nearest);
      // Do not repeatedly update Leaflet and media state while the same card
      // remains centred during a swipe.
      if (index >= 0 && index !== activeIndex) window.setActive(index);
    }
  }

  function focusNearestCard() {
    var carousel = getCarousel();
    if (!carousel || typeof activePlaces === 'undefined' ||
        !Array.isArray(activePlaces) || !activePlaces.length ||
        typeof cardRefs === 'undefined' || !Array.isArray(cardRefs) ||
        !cardRefs.length) return;

    var index = -1;
    for (var i = 0; i < activePlaces.length; i++) {
      var place = activePlaces[i];
      if (!place || place.lat == null || place.lng == null ||
          place.lat === '' || place.lng === '') continue;
      var lat = Number(place.lat);
      var lng = Number(place.lng);
      if (Number.isFinite(lat) && Number.isFinite(lng) &&
          Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
        index = i;
        break;
      }
    }
    var card = index >= 0 ? cardRefs[index] : null;
    if (!card) return;

    if (typeof window.setActive === 'function') window.setActive(index);

    var targetLeft = getCenteredLeft(carousel, card);
    var distance = Math.abs(targetLeft - carousel.scrollLeft);
    if (teleportTimer) {
      clearTimeout(teleportTimer);
      teleportTimer = null;
    }
    carousel.classList.remove('sho1re1-nearest-teleport');
    card.classList.remove('sho1re1-nearest-pop');

    if (distance <= carousel.clientWidth * 1.35) {
      centerCard(card, 'smooth');
      return;
    }

    // A far-away origin change should not animate through hundreds of cards.
    carousel.scrollTo({ left: targetLeft, behavior: 'auto' });
    requestAnimationFrame(function () {
      card.classList.add('sho1re1-nearest-pop');
      carousel.classList.add('sho1re1-nearest-teleport');
      teleportTimer = setTimeout(function () {
        card.classList.remove('sho1re1-nearest-pop');
        carousel.classList.remove('sho1re1-nearest-teleport');
        teleportTimer = null;
      }, 360);
    });
  }

  function install() {
    var carousel = getCarousel();
    if (!carousel || carousel.__sho1re1FocusBound) return;
    carousel.__sho1re1FocusBound = true;

    // Native horizontal momentum + CSS scroll snapping handle finger swipes.
    // JS only synchronizes the selected map card; it never fights the gesture.
    carousel.addEventListener('click', function (event) {
      if (event.target.closest('.card-save-btn,.card-like-btn,.card-author-avatar-button,.sho1re1-product-button')) return;
      var card = event.target.closest('.card');
      if (!card) return;
      requestAnimationFrame(function () { centerCard(card, 'smooth'); });
    });

    var syncFrame = 0;
    function queueSync() {
      if (syncFrame) return;
      syncFrame = requestAnimationFrame(function () {
        syncFrame = 0;
        syncCenteredCard();
      });
    }
    carousel.addEventListener('scroll', queueSync, { passive: true });
    carousel.addEventListener('scrollend', queueSync);

    // Fallback for browsers without scrollend: synchronize once momentum ends.
    var settleTimer = null;
    carousel.addEventListener('scroll', function () {
      clearTimeout(settleTimer);
      settleTimer = setTimeout(queueSync, 140);
    }, { passive: true });

    // Keep centering valid after rotation/resizing without resetting scroll.
    if ('ResizeObserver' in window) {
      var resizeObserver = new ResizeObserver(function () {
        queueSync();
      });
      resizeObserver.observe(carousel);
    }
  }

  window.addEventListener('sho1re1:originchange', function () {
    requestAnimationFrame(focusNearestCard);
  });

  if (!document.getElementById('sho1re1-nearest-card-style')) {
    var style = document.createElement('style');
    style.id = 'sho1re1-nearest-card-style';
    style.textContent = `
      /* Map carousel only: cards settle in the exact horizontal centre. */
      #carousel {
        scroll-snap-type: x mandatory;
        scroll-snap-stop: normal;
        scroll-behavior: auto;
        scroll-padding-inline: 1px;
        scrollbar-width: none;
        -webkit-overflow-scrolling: touch;
        overscroll-behavior-x: contain;
        touch-action: pan-x;
        contain: layout paint;
      }
      #carousel > .card,
      #carousel > .sho-post-skeleton {
        scroll-snap-align: center;
        scroll-snap-stop: normal;
      }
      @keyframes sho1re1NearestCardPop {
        0% { opacity: .72; transform: scale(.965); }
        65% { opacity: 1; transform: scale(1.025); }
        100% { opacity: 1; transform: scale(1); }
      }
      #carousel .card.sho1re1-nearest-pop {
        animation: sho1re1NearestCardPop 320ms cubic-bezier(.2,.75,.25,1) both;
      }
      @media (prefers-reduced-motion: reduce) {
        #carousel .card.sho1re1-nearest-pop { animation: none !important; }
      }
    `;
    document.head.appendChild(style);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', install, { once: true });
  } else {
    install();
  }
})();
