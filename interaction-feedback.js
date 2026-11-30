/* Sho1re1 tactile interaction feedback.
   Uses the individual CSS scale property so existing translate/rotate animations
   and component logic remain untouched. */
(function () {
  "use strict";
  if (window.__sho1re1TactileFeedback) return;
  window.__sho1re1TactileFeedback = true;

  var selector = [
    "button:not(:disabled)",
    "input[type=button]:not(:disabled)",
    "input[type=submit]:not(:disabled)",
    "input[type=reset]:not(:disabled)",
    "a[href]",
    "[role=button]:not([aria-disabled=true])",
    "[onclick]",
    "[tabindex]:not([tabindex='-1'])",
    "summary",
    ".card",
    ".filter-chip"
  ].join(",");

  /* Keep keyboard focus visible without changing the touch-first appearance. */
  if (!document.getElementById("sho1re1-accessibility-focus-style")) {
    var focusStyle = document.createElement("style");
    focusStyle.id = "sho1re1-accessibility-focus-style";
    focusStyle.textContent = `
      :where(button, a[href], input, select, textarea, [role="button"], [tabindex]):focus-visible {
        outline: 2px solid currentColor !important;
        outline-offset: 3px !important;
      }
      @media (prefers-reduced-motion: reduce) {
        :where(button, a[href], input, select, textarea, [role="button"], [tabindex]) {
          scroll-behavior: auto !important;
        }
      }
    `;
    document.head.appendChild(focusStyle);
  }

  var activePointers = new Map();
  var animations = new WeakMap();
  var lastHapticAt = 0;

  function closestControl(target) {
    if (!target || !target.closest) return null;
    var control = target.closest(selector);
    /* Map panning, map surfaces and location markers should never bounce.
       Keep tactile feedback on actual buttons placed over the map. */
    var mapSurface = target.closest("#map, .leaflet-container");
    if (mapSurface && (!control || !control.matches("button, input[type=button], input[type=submit], input[type=reset]"))) return null;
    if (!control || control.hasAttribute("disabled") ||
        control.getAttribute("aria-disabled") === "true") return null;
    if (control.closest("[data-no-tactile-feedback]")) return null;
    if (control.closest("#sho1re1-joy-base, #sho1re1-joy-knob")) return null;
    if (control.matches("input,textarea,select") &&
        !/^(button|submit|reset|checkbox|radio)$/i.test(control.type || control.tagName)) return null;
    return control;
  }

  function currentScale(element) {
    var scale = getComputedStyle(element).scale;
    return !scale || scale === "none" ? "1" : scale;
  }

  function cancelAnimation(element) {
    var previous = animations.get(element);
    if (previous) {
      try { previous.cancel(); } catch (_) {}
      animations.delete(element);
    }
  }

  var reduceMotion = false;
  try { reduceMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (_) {}

  function press(element) {
    if (reduceMotion || !element || typeof element.animate !== "function") return;
    cancelAnimation(element);
    var base = currentScale(element);
    try {
      var animation = element.animate(
        [{ scale: base }, { scale: "0.925", offset: 0.58 }, { scale: "0.965" }],
        { duration: 145, easing: "cubic-bezier(.2,.75,.25,1)", fill: "forwards" }
      );
      animations.set(element, animation);
    } catch (_) {}
  }

  function release(element) {
    if (reduceMotion || !element || typeof element.animate !== "function") return;
    var from = currentScale(element);
    cancelAnimation(element);
    try {
      var animation = element.animate(
        [{ scale: from }, { scale: "1.025", offset: 0.62 }, { scale: "1" }],
        { duration: 185, easing: "cubic-bezier(.16,1.35,.3,1)" }
      );
      animations.set(element, animation);
      animation.onfinish = function () {
        if (animations.get(element) === animation) animations.delete(element);
      };
    } catch (_) {}
  }

  function hapticTick() {
    var now = Date.now();
    if (now - lastHapticAt < 65) return;
    lastHapticAt = now;
    if (navigator.vibrate) {
      try { navigator.vibrate(8); } catch (_) {}
    }
  }

  document.addEventListener("pointerdown", function (event) {
    if (!event.isPrimary || event.button !== 0) return;
    var element = closestControl(event.target);
    if (!element) return;
    activePointers.set(event.pointerId, element);
    press(element);
    if (event.pointerType === "touch") hapticTick();
  }, { capture: true, passive: true });

  function finishPointer(event) {
    var element = activePointers.get(event.pointerId);
    if (!element) return;
    activePointers.delete(event.pointerId);
    release(element);
  }

  document.addEventListener("pointerup", finishPointer, { capture: true, passive: true });
  document.addEventListener("pointercancel", finishPointer, { capture: true, passive: true });

  document.addEventListener("keydown", function (event) {
    if (event.repeat || (event.key !== " " && event.key !== "Enter")) return;
    var element = closestControl(event.target);
    if (element) press(element);
  }, true);

  document.addEventListener("keyup", function (event) {
    if (event.key !== " " && event.key !== "Enter") return;
    var element = closestControl(event.target);
    if (element) release(element);
  }, true);
})();
