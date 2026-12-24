(()=>{

if(window.__Sho1re1NotificationUIBooted)return;
window.__Sho1re1NotificationUIBooted=true;

const API="https://sawantwadi-read-api.onrender.com/notifications",
      START=5000,
      INTERVAL=1000,
      MAX=3,
      SEEN_KEY="sho1re1_notifications_seen_v1";

function notificationKey(item){
  if(!item)return "";
  const id=item.id==null?"":String(item.id);
  const revision=String(item.updated_at||item.updatedAt||item.created_at||item.createdAt||item.message||"");
  if(id)return "id:"+id+":"+revision;
  return "content:"+[item.title,item.message,item.link,item.image].map(value=>String(value||"").trim()).join("|");
}

function readSeenNotifications(){
  try{
    const saved=JSON.parse(localStorage.getItem(SEEN_KEY)||"[]");
    return new Set(Array.isArray(saved)?saved.map(String):[]);
  }catch(_){return new Set();}
}

function saveSeenNotifications(seen){
  try{localStorage.setItem(SEEN_KEY,JSON.stringify(Array.from(seen).slice(-100)));}catch(_){}
}

/* =========================
   LOAD DATA FROM D1
========================= */

function load(){
  const CACHE_KEY="sho1re1_notifications_cache_v2";
  const CACHE_TIME_KEY="sho1re1_notifications_cache_time_v2";
  const CACHE_TTL=90000;
  let snapshot=null;

  try{
    const cached=JSON.parse(localStorage.getItem(CACHE_KEY)||"null");
    const savedAt=Number(localStorage.getItem(CACHE_TIME_KEY)||0);
    if(Array.isArray(cached)){
      snapshot={
        items:cached,
        fresh:savedAt>0&&Date.now()>=savedAt&&(Date.now()-savedAt)<CACHE_TTL
      };
    }
  }catch(_){}

  if(snapshot&&snapshot.fresh){
    window.Sho1re1Notifications=snapshot.items;
    start();
    return;
  }

  fetch(API,{cache:"no-store"})
    .then(response=>{
      if(!response.ok) throw new Error("Notification API returned "+response.status);
      return response.json();
    })
    .then(payload=>{
      if(!payload || payload.success!==true || !Array.isArray(payload.notifications)){
        throw new Error("Invalid notification response");
      }
      window.Sho1re1Notifications=payload.notifications;
      try{
        localStorage.setItem(CACHE_KEY,JSON.stringify(payload.notifications));
        localStorage.setItem(CACHE_TIME_KEY,String(Date.now()));
      }catch(_){}
      start();
    })
    .catch(error=>{
      console.warn("Sho1re1 notifications could not be refreshed:",error);
      window.Sho1re1Notifications=snapshot?snapshot.items:[];
      start();
    });
}


/* =========================
   STYLE
========================= */

const style=document.createElement("style");

style.textContent=`

.s1n,.s1n *,.s1trigger,.s1hint,.s1back,.s1drawer,.s1drawer *{
  -webkit-tap-highlight-color:transparent;
  box-sizing:border-box;
}


/* =========================
   FLOATING AREA
========================= */

.s1n{
  position:fixed;

  top:20px;
  left:12px;
  right:12px;

  z-index:2147483645;

  pointer-events:none;

  transition:
    .5s cubic-bezier(.2,1.5,.3,1);
}


.s1stack{

  position:relative;

  width:100%;

  aspect-ratio:16/9;

  pointer-events:none;

  /* Keep the browser from converting vertical stack swipes into page gestures. */
  touch-action:none;
}


/* =========================
   CARD
========================= */

.s1card,
.s1item{

  position:relative;

  box-sizing:border-box;

  aspect-ratio:16/9;

  padding:10px;

  overflow:hidden;

  border-radius:24px;

  background:#fff;

  box-shadow:
    0 18px 50px #0002;

  cursor:pointer;

  transform-origin:center;
}


/* =========================
   FLOATING CARD
========================= */

.s1card{

  position:absolute;

  inset:0;

  opacity:0;

  will-change:
    transform,
    opacity;
}


.s1card.enter{

  animation:
    drop .7s
    cubic-bezier(.16,1.65,.3,1)
    both;
}


@keyframes drop{

  0%{

    opacity:0;

    transform:
      translateY(-130px)
      scale(.78)
      rotate(-5deg);
  }

  60%{

    opacity:1;

    transform:
      translateY(8px)
      scale(1.025)
      rotate(1deg);
  }

  80%{

    transform:
      translateY(-3px)
      scale(.995);
  }

  100%{

    opacity:1;

    transform:none;
  }

}


/* =========================
   INNER IMAGE
========================= */

.s1image{

  position:relative;

  width:100%;
  height:100%;

  overflow:hidden;

  border-radius:17px;

  background:#eee;
}


.s1image img{

  width:100%;
  height:100%;

  display:block;

  object-fit:cover;

  transform:scale(1.07);

  transition:
    1s cubic-bezier(.2,1,.3,1);
}


.s1card.enter img,
.s1item.show img{

  transform:scale(1);
}


/* =========================
   OVERLAY
========================= */

.s1text{

  position:absolute;

  inset:0;

  padding:16px;

  box-sizing:border-box;

  display:flex;

  flex-direction:column;

  align-items:flex-start;

  color:#fff;

  background:
    linear-gradient(
      #000a,
      transparent 60%
    );
}


/* =========================
   TITLE
========================= */

.s1title{

  font:
    750 18px system-ui;

  text-decoration:underline;

  text-underline-offset:5px;

  opacity:0;

  transform:
    translateY(-12px);
}


/* =========================
   MESSAGE
========================= */

.s1msg{

  margin-top:7px;

  font:
    14px system-ui;

  opacity:0;

  transform:
    translateY(-10px);
}


/* =========================
   TEXT ARRIVAL
========================= */

.enter .s1title,
.show .s1title{

  animation:
    text .45s
    cubic-bezier(.18,1.5,.3,1)
    .16s forwards;
}


.enter .s1msg,
.show .s1msg{

  animation:
    text .45s
    cubic-bezier(.18,1.5,.3,1)
    .25s forwards;
}


@keyframes text{

  to{

    opacity:1;

    transform:none;
  }

}


/* =========================
   PRESS
========================= */

.s1card:active,
.s1item:active{

  scale:.97;
}


/* ==================================================
   FLOATING ROUNDED BUTTON
   EDIT POSITION HERE
================================================== */

.s1trigger{

  /* ===== POSITION ===== */

  top:50%;
  right:15px;

  /* =================== */

  position:fixed;

  z-index:2147483645;

  width:58px;
  height:58px;

  padding:0;

  border:0;

  border-radius:24px;

  background:#fff;

  box-shadow:
    0 8px 25px #0002;

  display:flex;

  align-items:center;

  justify-content:center;

  cursor:pointer;

  opacity:0;

  pointer-events:none;

  transform:
    translateY(-50%)
    translateX(25px)
    scale(.8);

  transition:
    .55s
    cubic-bezier(.18,1.5,.3,1);
}


.s1trigger.show{

  opacity:1;

  pointer-events:auto;

  transform:
    translateY(-50%)
    translateX(0)
    scale(1);
}


/* =========================
   BUTTON ICON
========================= */

.s1trigger svg{

  width:21px;
  height:21px;

  fill:none;

  stroke:#111;

  stroke-width:1.8;

  stroke-linecap:round;

  stroke-linejoin:round;
}


/* =========================
   NOTIFICATION DOT
========================= */

.s1trigger span{

  position:absolute;

  top:6px;
  right:6px;

  width:7px;
  height:7px;

  border-radius:50%;

  background:#111;

  animation:
    pulse 1.5s infinite;
}


/* =========================
   BUTTON PRESS
========================= */

.s1trigger:active{

  transform:
    translateY(-50%)
    scale(.9);
}


/* =========================
   PULSE
========================= */

@keyframes pulse{

  50%{

    transform:scale(1.5);

    opacity:.45;
  }

}


/* =========================
   SUBTLE HINT
========================= */

.s1hint{

  position:fixed;

  top:50%;
  right:76px;

  z-index:2147483644;

  transform:
    translateY(-50%);

  font:
    12px system-ui;

  color:#777;

  pointer-events:none;

  opacity:0;

  white-space:nowrap;

  transition:.4s;
}


.s1hint.show{

  opacity:.75;

  animation:
    hint 1.8s
    ease-in-out
    infinite;
}


@keyframes hint{

  50%{

    transform:
      translateY(
        calc(-50% + 5px)
      );
  }

}


/* =========================
   BACKDROP
========================= */

.s1back{

  position:fixed;

  inset:0;

  z-index:2147483646 !important;

  background:transparent;

  backdrop-filter:none;

  opacity:0;

  pointer-events:none;

  transition:.3s;
}


/* =========================
   DRAWER
========================= */

.s1drawer{

  position:fixed;

  top:10px;
  left:10px;

  width:95%;
  height:58.5vh;

  padding:
    calc(env(safe-area-inset-top,0px) + 8px)
    12px
    30px;

  box-sizing:border-box;

  overflow-y:auto;

  overscroll-behavior:contain;

  background:#fff;

  border-radius:40px;

  z-index:2147483647 !important;

  transform:
    translateY(-105%)
    scale(.97);

  transform-origin:top;

  transition:
    transform .65s
    cubic-bezier(.16,1.6,.3,1);
}


.s1drawer.open{

  transform:none;
}


.s1drawer.drag{

  transition:none;
}


/* =========================
   DRAWER HANDLE
========================= */

.s1handle{

  width:55px;
  height:32px;

  margin:auto;

  display:grid;

  place-items:center;

  touch-action:none;
}


.s1handle:after{

  content:"";

  width:42px;
  height:5px;

  border-radius:99px;

  background:#ddd;
}


/* =========================
   DRAWER HEADER
========================= */

.s1header{

  position:relative;

  min-height:82px;

  margin:
    5px 4px 18px;

  padding-right:105px;

  box-sizing:border-box;
}


/* =========================
   HEADER TITLE
========================= */

.s1head{

  margin:
    5px 0 4px;

  font:
    750 24px system-ui;

  line-height:1.1;
}


/* =========================
   SUBTITLE
========================= */

.s1sub{

  font:
    14px system-ui;

  color:#777;

  line-height:1.3;
}


/* =========================
   LIVE DATE
========================= */

.s1date{

  position:absolute;

  top:0;
  right:0;

  width:88px;

  display:flex;

  flex-direction:column;

  align-items:flex-end;

  text-align:right;

  color:#111;

  line-height:1;

  pointer-events:none;

  font-family:
    system-ui,
    -apple-system,
    BlinkMacSystemFont,
    "Segoe UI",
    sans-serif;
}


/* =========================
   MONTH
========================= */

.s1month{

  font-size:10px;

  font-weight:750;

  letter-spacing:1.2px;

  text-transform:uppercase;

  margin-bottom:3px;
}


/* =========================
   BIG DATE
========================= */

.s1daynum{

  font-size:42px;

  font-weight:900;

  letter-spacing:-2px;

  line-height:.9;
}


/* =========================
   DAY
========================= */

.s1weekday{

  margin-top:6px;

  font-size:11px;

  font-weight:750;

  letter-spacing:.8px;

  text-transform:uppercase;
}


/* =========================
   DRAWER CARD
========================= */

.s1item{

  width:100%;

  margin-bottom:14px;

  opacity:0;

  transform:
    translateY(-35px)
    scale(.94);

  transition:
    .55s
    cubic-bezier(.18,1.5,.3,1);
}


.s1item.show{

  opacity:1;

  transform:none;
}


/* =========================
   REDUCED MOTION
========================= */

@media(prefers-reduced-motion:reduce){

  *,
  *:before,
  *:after{

    animation-duration:.01ms!important;

    transition-duration:.01ms!important;
  }

}

`;

document.head.append(style);


/* =========================
   CREATE CARD
========================= */

function card(d,cls){

  const el=
    document.createElement("div");

  el.className=cls;

  if(d && d.id != null){
    el.dataset.notificationId=String(d.id);
  }

  el.innerHTML=`

    <div class="s1image">

      <img
        src="${d.image||""}"
        alt=""
      >

      <div class="s1text">

        <div class="s1title">
          ${d.title||""}
        </div>

        <div class="s1msg">
          ${d.message||""}
        </div>

      </div>

    </div>

  `;


  el.onclick=()=>{

    if(el.dataset.dismissed==="1")return;

    if(d.link)
      location.href=d.link;

  };


  return el;

}


/* =========================
   START
========================= */

function start(){

  /* =========================
     NOTIFICATION SOUND
  ========================= */

  const data=
    window.Sho1re1Notifications;


  if(!data?.length)return;

  const seenNotifications=readSeenNotifications();
  const highlights=data.filter(item=>!seenNotifications.has(notificationKey(item))).slice(0,MAX);


  /* =========================
     CREATE ELEMENTS
  ========================= */

  const root=
    document.createElement("div");

  const stack=
    document.createElement("div");

  const trigger=
    document.createElement("button");

  const hint=
    document.createElement("div");

  const back=
    document.createElement("div");

  const drawer=
    document.createElement("div");


  root.className="s1n";

  stack.className="s1stack";

  trigger.className="s1trigger";

  hint.className="s1hint";

  back.className="s1back";

  drawer.className="s1drawer";


  /* =========================
     TRIGGER ICON
  ========================= */

  trigger.setAttribute(
    "aria-label",
    "Open updates"
  );


  trigger.innerHTML=`

    <svg viewBox="0 0 24 24">

      <path d="
        M18 8
        a6 6 0 0 0-12 0
        c0 7-3 7-3 9
        h18
        c0-2-3-2-3-9
        M10 21h4
      ">

      </path>

    </svg>

    <span></span>

  `;


  root.append(stack);

  const unreadDot=trigger.querySelector("span");
  if(unreadDot)unreadDot.hidden=highlights.length===0;


  hint.textContent=
    "Updates";


  document.body.append(
    root,
    trigger,
    hint,
    back,
    drawer
  );


  /* =========================
     STATE
  ========================= */

  const cards=[];

  let paidSwipeAccess=false;

  function canSwipeDismiss(){
    return paidSwipeAccess;
  }

  function refreshPaidSwipeAccess(){
    const pro=window.Sho1re1Pro;
    if(!pro || typeof pro.check!=="function"){
      paidSwipeAccess=false;
      return Promise.resolve(false);
    }
    try{
      return Promise.resolve(pro.check()).then(active=>{
        paidSwipeAccess=active===true;
        return paidSwipeAccess;
      }).catch(()=>{
        paidSwipeAccess=false;
        return false;
      });
    }catch(_){
      paidSwipeAccess=false;
      return Promise.resolve(false);
    }
  }

  if(window.Sho1re1Pro && typeof window.Sho1re1Pro.onChange==="function"){
    window.Sho1re1Pro.onChange(active=>{paidSwipeAccess=active===true;});
  }
  refreshPaidSwipeAccess();


  let opened=false,
      sy=0,
      sx=0,
      pullDistance=0,
      pulling=false,
      dismissed=false,
      notificationSwipeStart=null;

  // Paid account: a native touch gesture dismisses the whole opening stack.
  // Touch events are used here because mobile browsers can cancel pointer events
  // when they interpret a vertical drag as page scrolling.
  function dismissOpeningStack(){
    if(dismissed)return;
    dismissed=true;
    root.style.pointerEvents="none";
    root.animate(
      [
        {opacity:1,transform:"translateY(0) scale(1)"},
        {opacity:0,transform:"translateY(-115%) scale(.94)"}
      ],
      {duration:380,easing:"cubic-bezier(.22,.61,.36,1)",fill:"forwards"}
    );
    setTimeout(()=>{
      root.style.display="none";
      trigger.classList.add("show");
      hint.classList.add("show");
    },390);
  }

  stack.addEventListener("touchstart",e=>{
    if(!canSwipeDismiss()||!e.touches||e.touches.length!==1)return;
    const t=e.touches[0];
    notificationSwipeStart={x:t.clientX,y:t.clientY};
  },{passive:true});

  stack.addEventListener("touchmove",e=>{
    if(!notificationSwipeStart||!canSwipeDismiss()||!e.touches||e.touches.length!==1)return;
    const t=e.touches[0];
    const dx=t.clientX-notificationSwipeStart.x;
    const dy=t.clientY-notificationSwipeStart.y;
    if(dy< -8&&Math.abs(dy)>Math.abs(dx)*1.05)e.preventDefault();
  },{passive:false});

  stack.addEventListener("touchend",e=>{
    if(!notificationSwipeStart)return;
    const start=notificationSwipeStart;
    notificationSwipeStart=null;
    if(!canSwipeDismiss()||!e.changedTouches||!e.changedTouches.length)return;
    const t=e.changedTouches[0];
    const dx=t.clientX-start.x;
    const dy=t.clientY-start.y;
    if(dy<=-55&&Math.abs(dy)>Math.abs(dx)*1.1){
      e.preventDefault();
      e.stopPropagation();
      dismissOpeningStack();
    }
  },{passive:false});

  stack.addEventListener("touchcancel",()=>{notificationSwipeStart=null;},{passive:true});


  /* =========================
     STACK
  ========================= */

  function update(){

    cards.forEach((c,i)=>{

      const n=
        Math.min(
          i,
          MAX-1
        );


      c.style.zIndex=
        20-i;


      c.style.opacity=
        i<MAX?1:0;


      if(
        !c.classList.contains("enter")
      ){

        c.style.transform=`

          translateY(${n*11}px)

          scale(${1-n*.035})

          rotate(${n*.7}deg)

        `;

      }

    });

  }


  /* =========================
     SHOW HIGHLIGHTS
  ========================= */

  if(!highlights.length){
    trigger.classList.add("show");
    hint.classList.add("show");
  }

  if(highlights.length){
    setTimeout(()=>{

    if(opened)return;

    highlights.forEach((d,i)=>{

      setTimeout(()=>{

        if(dismissed||opened)return;

        const c=
          card(
            d,
            "s1card"
          );


        cards.unshift(c);

        stack.style.pointerEvents="auto";
        stack.prepend(c);


        requestAnimationFrame(()=>{

          c.classList.add("enter");

          update();

        });


        setTimeout(()=>{

          c.classList.remove("enter");

          update();

        },750);


        /* REACT STACK */

        cards
          .slice(1,MAX)
          .forEach(x=>{

            x.animate(

              [

                {
                  transform:
                    x.style.transform
                },

                {
                  transform:
                    "translateY(20px) scale(.97)"
                },

                {
                  transform:
                    x.style.transform
                }

              ],

              {

                duration:400,

                easing:
                  "cubic-bezier(.18,1.5,.3,1)"

              }

            );

          });


      },i*INTERVAL);

    });


    /* =========================
       COLLAPSE
    ========================= */

    const end=
      highlights.length*
      INTERVAL+
      700;


    setTimeout(()=>{

      root.animate(

        [

          {
            opacity:1,

            transform:
              "translateY(0) scale(1)"
          },

          {
            opacity:0,

            transform:
              "translateY(-20px) scale(.75)"
          }

        ],

        {

          duration:500,

          easing:
            "cubic-bezier(.2,1.5,.3,1)"

        }

      );


      setTimeout(()=>{

        root.style.display="none";


        /* SHOW BUTTON */

        trigger.classList.add("show");

        hint.classList.add("show");
        if(unreadDot)unreadDot.hidden=true;

      },450);


    },end);


    },START);
  }


  /* =========================
     LIVE DATE
  ========================= */

  function updateDate(){

    const month=
      drawer.querySelector(
        ".s1month"
      );

    const daynum=
      drawer.querySelector(
        ".s1daynum"
      );

    const weekday=
      drawer.querySelector(
        ".s1weekday"
      );


    if(!month)return;


    const today=
      new Date();


    month.textContent=
      today.toLocaleDateString(
        "en-IN",
        {
          month:"long"
        }
      );


    daynum.textContent=
      today.getDate();


    weekday.textContent=
      today.toLocaleDateString(
        "en-IN",
        {
          weekday:"long"
        }
      );

  }


  /* =========================
     BUILD DRAWER
  ========================= */

  function build(){

    drawer.innerHTML=`

      <div class="s1handle"></div>

      <div class="s1header">

        <div>

          <div class="s1head">
            
          </div>

          <div class="s1sub">
            
          </div>

        </div>


        <div class="s1date">

          <div class="s1month"></div>

          <div class="s1daynum"></div>

          <div class="s1weekday"></div>

        </div>

      </div>

    `;


    /* =========================
       DATE
    ========================= */

    updateDate();


    /* =========================
       LIVE DATE TIMER
    ========================= */

    if(!window.Sho1re1DateTimer){

      window.Sho1re1DateTimer=
        setInterval(
          updateDate,
          60000
        );

    }


    /* =========================
       CARDS
    ========================= */

    data.forEach((d,i)=>{

      const item=
        card(
          d,
          "s1item"
        );


      drawer.append(item);


      setTimeout(

        ()=>item.classList.add("show"),

        100+i*80

      );

    });


    /* =========================
       HANDLE
    ========================= */

    const handle=
      drawer.querySelector(
        ".s1handle"
      );


    handle.addEventListener(
      "touchstart",
      closeStart,
      {passive:true}
    );


    handle.addEventListener(
      "touchmove",
      closeMove,
      {passive:true}
    );


    handle.addEventListener(
      "touchend",
      closeEnd,
      {passive:true}
    );

    handle.addEventListener(
      "touchcancel",
      closeCancel,
      {passive:true}
    );

  }


  /* =========================
     OPEN
  ========================= */

  function open(){

    if(opened)return;


    opened=true;
    pulling=false;
    pullDistance=0;
    drawer.classList.remove("drag");
    drawer.style.transform="";
    window.dispatchEvent(new Event("sho1re1:notifications-open"));
    data.forEach(item=>seenNotifications.add(notificationKey(item)));
    saveSeenNotifications(seenNotifications);
    if(unreadDot)unreadDot.hidden=true;

    build();


    trigger.classList.remove(
      "show"
    );

    hint.classList.remove(
      "show"
    );


    back.style.opacity=1;

    back.style.pointerEvents=
      "auto";


    requestAnimationFrame(
      ()=>{
        drawer.classList.add(
          "open"
        );
      }
    );

  }


  // Any tap inside the drawer closes it. Capture phase lets card/share
  // actions still run on their target after the drawer starts closing.
  drawer.addEventListener("click",()=>{
    if(opened)close();
  },true);


  /* =========================
     CLOSE
  ========================= */

  function close(){

    if(!opened)return;


    opened=false;
    pulling=false;
    pullDistance=0;
    cm=0;

    drawer.classList.remove("open","drag");
    drawer.style.transform="";

    back.style.opacity=0;
    back.style.pointerEvents="none";

    trigger.classList.add("show");
    hint.classList.add("show");

  }


  /* =========================
     EXTERNAL SHARED-LINK API
  ========================= */

  window.Sho1re1OpenNotifications = open;


  /* =========================
     TAP BUTTON
  ========================= */

  trigger.onclick=open;


  /* =========================
     PULL DOWN FROM TOP TO OPEN
  ========================= */

  document.addEventListener("touchstart",e=>{
    if(opened || e.touches.length!==1)return;

    const t=e.touches[0];
    if(t.clientY>90)return;

    sy=t.clientY;
    sx=t.clientX;
    pullDistance=0;
    pulling=true;
  },{passive:true});


  document.addEventListener("touchmove",e=>{
    if(!pulling || opened || e.touches.length!==1)return;

    const t=e.touches[0];
    const dy=t.clientY-sy;
    const dx=t.clientX-sx;

    // Cancel horizontal, upward, and multi-finger movements.
    if(dy<0 || Math.abs(dx)>Math.max(24,dy*.55)){
      if(dy<0 || Math.abs(dx)>24){
        pulling=false;
        pullDistance=0;
        drawer.classList.remove("drag");
        drawer.style.transform="";
        back.style.opacity=0;
      }
      return;
    }

    pullDistance=dy;
    if(dy<12)return;

    const h=Math.max(1,drawer.offsetHeight);
    const p=Math.min(dy,h)/h;

    drawer.classList.add("drag");
    drawer.style.transform="translateY("+(-h+h*p)+"px) scale("+(.97+p*.03)+")";
    back.style.opacity=Math.min(.6,p*.6);
  },{passive:true});


  function resetPullGesture(){
    if(!pulling)return;
    pulling=false;
    pullDistance=0;
    drawer.classList.remove("drag");
    drawer.style.transform="";
    back.style.opacity=0;
  }

  document.addEventListener("touchcancel",resetPullGesture,{passive:true});

  document.addEventListener("touchend",()=>{
    if(!pulling)return;

    const shouldOpen=!opened && pullDistance>=130;

    pulling=false;
    drawer.classList.remove("drag");
    drawer.style.transform="";
    back.style.opacity=0;
    pullDistance=0;

    if(shouldOpen)open();
  },{passive:true});


  /* =========================
     CLOSE HANDLE
  ========================= */

  let cy=0,
      cx=0,
      cm=0;


  function closeStart(e){

    if(!e.touches.length)return;
    cy=e.touches[0].clientY;
    cx=e.touches[0].clientX;
    cm=0;


    drawer.classList.add(
      "drag"
    );

  }


  function closeMove(e){

    if(!e.touches.length)return;
    const dx=e.touches[0].clientX-cx;
    cm=e.touches[0].clientY-cy;

    if(Math.abs(dx)>24 || cm>=0){
      cm=0;
      drawer.style.transform="";
      return;
    }


    drawer.style.transform=
      `translateY(${cm}px)`;

  }


  function closeEnd(){

    drawer.classList.remove("drag");

    if(cm<-80){

      drawer.style.transform="";

      close();

    }

    else{
      drawer.style.transform="";
      if(opened)drawer.classList.add("open");
    }

  }

  function closeCancel(){
    cm=0;
    drawer.classList.remove("drag");
    drawer.style.transform="";
    if(opened)drawer.classList.add("open");
  }

  /* =========================
     BACKDROP
  ========================= */

  back.onclick=close;

}


load();

})();