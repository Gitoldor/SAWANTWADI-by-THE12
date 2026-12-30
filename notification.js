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

.s1n,.s1n *{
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
  let announcementEnabled=true;
  try {
    const preferences=JSON.parse(localStorage.getItem("sho1re1_notification_preferences_v1")||"{}");
    announcementEnabled=preferences.announcements!==false;
  } catch (_) {}
  const highlights=announcementEnabled?data.filter(item=>!seenNotifications.has(notificationKey(item))).slice(0,MAX):[];
  if(!highlights.length)return;


  /* =========================
     CREATE ELEMENTS
  ========================= */

  const root=
    document.createElement("div");

  const stack=
    document.createElement("div");



  root.className="s1n";

  stack.className="s1stack";



  root.append(stack);
  document.body.append(root);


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


  let dismissed=false,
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




}


load();

})();