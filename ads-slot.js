(function () {
  "use strict";
  const API = "https://sawantwadi-ads.onrender.com";
  const slot = document.getElementById("sawantwadiAdSlot");
  if (!slot) return;
  const image = document.getElementById("sawantwadiAdImage");
  const link = document.getElementById("sawantwadiAdLink");
  const title = document.getElementById("sawantwadiAdTitle");
  const description = document.getElementById("sawantwadiAdDescription");
  const cta = document.getElementById("sawantwadiAdCta");

  function validUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === "https:" || url.protocol === "http:";
    } catch (_) { return false; }
  }

  fetch(API + "/api/ads/serve?placement=menu_top&city=Sawantwadi", {
    method: "GET", headers: { "Accept": "application/json" }, cache: "no-store"
  }).then(function (response) {
    if (!response.ok) throw new Error("Ad service unavailable");
    return response.json();
  }).then(function (data) {
    const ad = data && data.ad;
    if (!ad || !ad.title || !validUrl(ad.destination_url) || !validUrl(ad.image_url)) return;
    title.textContent = ad.title;
    description.textContent = ad.description || "";
    cta.textContent = ad.cta || "Learn more";
    image.src = ad.image_url;
    image.alt = ad.title;
    link.href = ad.destination_url;
    slot.hidden = false;
    link.addEventListener("click", function () {
      fetch(API + "/api/ads/" + encodeURIComponent(ad.id) + "/click", {
        method: "POST", keepalive: true
      }).catch(function () {});
    }, { once: true });
  }).catch(function () {
    slot.hidden = true;
  });
})();