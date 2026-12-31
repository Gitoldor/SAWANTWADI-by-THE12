/* 
 * THE12 / Sawantwadi — central client feature switchboard.
 *
 * Keep feature source files intact. Change enabled to false to hide a feature's
 * registered UI elements. All features start enabled so adding this file alone
 * does not change the existing app.
 *
 * To connect an element to a feature, add: data-feature="feature-id"
 * Example: <button data-feature="studio">Open Studio</button>
 *
 * This controls client UI only. It does not remove source files or secure APIs.
 */
(function (window, document) {
  "use strict";

  if (window.Sho1re1Bin) return;

  // Edit this list to stage features. Use stable IDs, not filenames.
  // Add source filenames in "files" as a reference for maintenance.
  var FEATURES = {
    // Example:
    // studio: { enabled: false, files: ["studio.js", "studio.html"] }
  };

  var runtimeOverrides = Object.create(null);

  function isEnabled(featureId) {
    if (Object.prototype.hasOwnProperty.call(runtimeOverrides, featureId)) {
      return runtimeOverrides[featureId];
    }

    var feature = FEATURES[featureId];
    return !feature || feature.enabled !== false;
  }

  function apply(root) {
    root = root || document;
    var nodes = root.querySelectorAll("[data-feature], [data-feature-id]");

    nodes.forEach(function (node) {
      var id = node.getAttribute("data-feature") ||
               node.getAttribute("data-feature-id");
      if (!id) return;

      var enabled = isEnabled(id);
      node.hidden = !enabled;
      node.setAttribute("aria-hidden", enabled ? "false" : "true");
      if ("inert" in node) node.inert = !enabled;
    });
  }

  function setEnabled(featureId, enabled) {
    if (!featureId || typeof enabled !== "boolean") return false;
    runtimeOverrides[featureId] = enabled;
    apply();
    return true;
  }

  function getFeatures() {
    return JSON.parse(JSON.stringify(FEATURES));
  }

  var api = {
    features: FEATURES,
    isEnabled: isEnabled,
    apply: apply,
    setEnabled: setEnabled,
    getFeatures: getFeatures
  };

  window.Sho1re1Bin = Object.freeze(api);

  function start() {
    apply(document);

    // Also handle feature UI added later by the app.
    if (typeof MutationObserver !== "undefined" && document.documentElement) {
      var observer = new MutationObserver(function (records) {
        records.forEach(function (record) {
          record.addedNodes.forEach(function (node) {
            if (node.nodeType !== 1) return;
            if (node.matches && node.matches("[data-feature], [data-feature-id]")) {
              apply(node.parentNode || document);
            } else if (node.querySelector) {
              apply(node);
            }
          });
        });
      });
      observer.observe(document.documentElement, { childList: true, subtree: true });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})(window, document);
