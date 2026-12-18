
(function () {
  "use strict";
  const item = document.getElementById("pro-menu-link");
  if (!item) return;
  function paint(active) {
    const pro = (window.parent && window.parent.Sho1re1Pro) || window.Sho1re1Pro;
    const plan = String(pro && pro.getPlanId ? pro.getPlanId() || "" : "").trim().toUpperCase();
    const isMax = active === true && plan.includes("MAX");
    item.classList.toggle("pro-active", active === true && !isMax);
    item.classList.toggle("max-active", isMax);
    const label = item.querySelector(".item-title");
    if (label) label.textContent = isMax ? "MAX" : "PRO";
  }
  function refresh() {
    const pro = (window.parent && window.parent.Sho1re1Pro) || window.Sho1re1Pro;
    if (!pro) { paint(false); return; }
    pro.check().then(paint);
  }
  const pro = (window.parent && window.parent.Sho1re1Pro) || window.Sho1re1Pro;
  if (pro) pro.onChange(paint);
  refresh();
  window.addEventListener("focus", refresh);
  try {
    if (window.parent && window.parent !== window) {
      window.parent.addEventListener("sho1re1:prochange", function (event) {
        paint(event.detail && event.detail.active === true);
      });
      window.parent.addEventListener("sho1re1:authchange", refresh);
      window.parent.addEventListener("sho1re1:credential", refresh);
    }
  } catch (_) {}
})();
