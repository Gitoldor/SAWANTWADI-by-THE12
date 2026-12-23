/* Independent Explore bar for the Inbox page. No shared map DOM or state. */
(function(){
  "use strict";
  if(document.getElementById("inbox-explore-bar"))return;

  const root=document.createElement("div");
  root.id="inbox-explore-bar";
  root.innerHTML=`
    <div class="inbox-explore-shell">
      <button class="inbox-explore-toggle" type="button" aria-label="Open navigation" aria-expanded="false">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
      </button>
      <label class="inbox-explore-search">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/></svg>
        <input id="searchInput" type="search" autocomplete="off" placeholder="Search inbox..." aria-label="Search inbox">
        <button class="inbox-explore-clear" type="button" aria-label="Clear search">×</button>
      </label>
    </div>
    <nav class="inbox-explore-menu" aria-hidden="true">
      <a href="./index.html">Map</a>
      <a href="./nofeature.html">Explore</a>
      <a href="https://gitoldor.github.io/SAWANTWADI-by-THE12/media.html">Media</a>
    </nav>
  `;
  const style=document.createElement("style");
  style.textContent=`
    #inbox-explore-bar{position:fixed;left:50%;bottom:calc(15px + env(safe-area-inset-bottom));transform:translateX(-50%);width:min(210px,calc(100vw - 24px));z-index:2147482500;font-family:Inter,-apple-system,BlinkMacSystemFont,sans-serif}
    #inbox-explore-bar *{box-sizing:border-box}
    #inbox-explore-bar .inbox-explore-shell{height:55px;width:100%;display:flex;align-items:center;gap:7px;padding:5px 8px 5px 5px;border-radius:999px;background:rgba(255,255,255,.94);border:1px solid rgba(0,0,0,.045);box-shadow:0 8px 24px rgba(0,0,0,.12),0 2px 7px rgba(0,0,0,.045);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px)}
    #inbox-explore-bar .inbox-explore-toggle{width:43px;height:43px;flex:0 0 43px;border:0;border-radius:50%;background:transparent;display:grid;place-items:center;color:#171717;padding:0}
    #inbox-explore-bar .inbox-explore-toggle svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:2.3;stroke-linecap:round;stroke-linejoin:round;transition:transform .28s cubic-bezier(.2,.8,.2,1)}
    #inbox-explore-bar.open .inbox-explore-toggle svg{transform:rotate(90deg)}
    #inbox-explore-bar .inbox-explore-search{height:100%;min-width:0;flex:1;display:flex;align-items:center;gap:9px;padding:0 7px;color:#777}
    #inbox-explore-bar .inbox-explore-search>svg{width:18px;height:18px;flex:0 0 18px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round}
    #inbox-explore-bar input{width:100%;min-width:0;border:0;outline:0;background:transparent;color:#151515;font:500 14px Inter, sans-serif;padding:0}
    #inbox-explore-bar input::placeholder{color:#888;opacity:1}
    #inbox-explore-bar .inbox-explore-clear{display:none;border:0;background:transparent;color:#888;font:400 22px/1 Inter;padding:0 2px}
    #inbox-explore-bar.has-query .inbox-explore-clear{display:block}
    #inbox-explore-bar .inbox-explore-menu{position:absolute;left:0;right:0;bottom:64px;padding:7px;border-radius:22px;background:rgba(255,255,255,.97);box-shadow:0 12px 32px rgba(0,0,0,.13);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);display:grid;gap:3px;opacity:0;transform:translateY(8px) scale(.98);pointer-events:none;transition:opacity .2s ease,transform .24s cubic-bezier(.2,.8,.2,1)}
    #inbox-explore-bar.open .inbox-explore-menu{opacity:1;transform:translateY(0) scale(1);pointer-events:auto}
    #inbox-explore-bar .inbox-explore-menu a{padding:13px 15px;border-radius:14px;color:#171717;text-decoration:none;font:600 14px Inter}
    #inbox-explore-bar .inbox-explore-menu a:active{background:#f2f2f2}
    @media(prefers-reduced-motion:reduce){#inbox-explore-bar *{transition-duration:.01ms!important}}
  `;
  document.head.appendChild(style);
  document.body.appendChild(root);

  const input=root.querySelector("input");
  const toggle=root.querySelector(".inbox-explore-toggle");
  const clear=root.querySelector(".inbox-explore-clear");
  const menu=root.querySelector(".inbox-explore-menu");
  function filterPosts(){
    const query=input.value.trim().toLowerCase();
    root.classList.toggle("has-query",!!query);
    document.querySelectorAll(".post").forEach(post=>{
      const haystack=((post.dataset.search||"")+" "+post.textContent).toLowerCase();
      post.hidden=!!query&&!haystack.includes(query);
    });
    const posts=[...document.querySelectorAll(".post")];
    const visible=posts.some(post=>!post.hidden);
    let empty=document.querySelector(".empty");
    if(!visible&&!empty&&posts.length){
      empty=document.createElement("div");
      empty.className="empty";
      empty.textContent="No matching activity.";
      document.getElementById("peopleList")?.appendChild(empty);
    }
    if(empty)empty.style.display=visible?"none":"block";
  }
  input.addEventListener("input",filterPosts);
  clear.addEventListener("click",()=>{input.value="";filterPosts();input.focus()});
  toggle.addEventListener("click",()=>{
    const open=!root.classList.contains("open");
    root.classList.toggle("open",open);
    toggle.setAttribute("aria-expanded",String(open));
    menu.setAttribute("aria-hidden",String(!open));
  });
  document.addEventListener("pointerdown",e=>{
    if(!root.contains(e.target)){
      root.classList.remove("open");
      toggle.setAttribute("aria-expanded","false");
      menu.setAttribute("aria-hidden","true");
    }
  });
})();
