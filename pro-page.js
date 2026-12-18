
  (function () {
    "use strict";
    const API = "https://sho1re1-payments.onrender.com";
    const PROFILE_KEY = "sho1re1_google_profile_v1";
    const PENDING_KEY = "sho1re1_payment_pending_v1";
    const account = document.getElementById("pro-account");
    const message = document.getElementById("pro-message");
    const membershipStatus = document.getElementById("membership-status");
    const membershipHeading = document.getElementById("membership-heading");
    const membershipDetail = document.getElementById("membership-detail");
    const currentPlans = document.getElementById("membership-current-plans");
    const accountExit = document.getElementById("pro-account-exit");
    if(accountExit){
      accountExit.addEventListener("click",()=>{
        if(accountExit.disabled)return;
        accountExit.disabled=true;
        try{
          if(window.Sho1re1Auth&&typeof window.Sho1re1Auth.signOut==="function"){
            window.Sho1re1Auth.signOut();
            const strip=document.getElementById("pro-account-strip");
            if(strip)strip.hidden=true;
            window.location.reload();
          }else{
            accountExit.disabled=false;
          }
        }catch(_){accountExit.disabled=false;}
      });
    }
    const membershipRetry = document.getElementById("membership-retry");
    const googleRecovery = document.getElementById("membership-google-recovery");
    const googleButton = document.getElementById("membership-google-button");
    const planSection = document.getElementById("membership-plans");
    const plans = { PRO_7D:{name:"PRO"}, MAX_30D:{name:"MAX"}, BUSINESS_PRO:{name:"BUSINESS PRO"}, BUSINESS_MAX:{name:"BUSINESS MAX"} };
    let busy = false, verifying = false, verifyTimer = null, authVersion = 0, expiryTimer = null, renderingGoogle = false;
    function readUser(){try{return JSON.parse(localStorage.getItem(PROFILE_KEY)||"null");}catch(_){return null;}}
    function token(){try{return window.Sho1re1Auth&&window.Sho1re1Auth.getCredential();}catch(_){return "";}}
    function readPending(){try{const p=JSON.parse(localStorage.getItem(PENDING_KEY)||"null");return p&&p.orderId?p:null;}catch(_){return null;}}
    function show(value){message.textContent=value;message.classList.add("show");}
    function renderAccount(){
      const u=readUser();
      const strip=document.getElementById("pro-account-strip");
      const avatar=document.getElementById("pro-account-avatar");
      const email=document.getElementById("pro-account-email");
      if(!strip||!avatar||!email)return;
      const signedIn=!!(u&&u.email);
      strip.hidden=!signedIn;
      if(!signedIn){avatar.removeAttribute("src");email.textContent="";return;}
      email.textContent=u.email;
      if(u.picture){avatar.src=u.picture;avatar.hidden=false;}
      else{avatar.removeAttribute("src");avatar.hidden=true;}
      avatar.alt="";
    }
    function membershipView(title,detail,showPlans,retry){
      membershipHeading.textContent=title;
      membershipDetail.textContent=detail;
      membershipDetail.hidden=false;
      membershipStatus.classList.remove("has-current-plan");
      currentPlans.hidden=true;
      currentPlans.replaceChildren();
      membershipStatus.classList.add("show");
      membershipRetry.hidden=!retry;
      planSection.hidden=!showPlans;
    }
    function setBusy(value){busy=value;document.querySelectorAll("[data-plan]").forEach(b=>b.disabled=value);}
    function stopPolling(){if(verifyTimer){clearInterval(verifyTimer);verifyTimer=null;}}
    function beginPolling(){if(!verifyTimer)verifyTimer=setInterval(()=>{if(!document.hidden)verifyPendingOnce();},5000);verifyPendingOnce();}
    async function loadSubscription(){
      const version=++authVersion;
      if(expiryTimer){clearInterval(expiryTimer);expiryTimer=null;}
      const u=readUser(),credential=token();
      membershipView("Checking your membership…","Looking up your saved Google account in the subscription database.",false,false);
      googleRecovery.hidden=true;
      if(!u||!u.email||!u.sub){
        membershipView(u&&u.email?"Refresh Google sign-in":"Google sign-in required",u&&u.email?"Your saved profile is recognised. Refresh your secure Google sign-in to check your membership.":"Sign in with Google to securely check your membership.",false,false);
        googleRecovery.hidden=false;
        if(!renderingGoogle&&window.Sho1re1Auth&&typeof window.Sho1re1Auth.renderButton==="function"){
          renderingGoogle=true;
          window.Sho1re1Auth.renderButton(googleButton);
        }
        return;
      }
      try{
        const r=await fetch(API+"/api/subscription",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({email:u.email,logger:u.sub,credential:credential||undefined}),cache:"no-store"});
        const d=await r.json();
        if(version!==authVersion)return;
        if(!r.ok&&(r.status===401||r.status===403)){
          membershipView("Google sign-in needs refreshing","Your saved profile is still here, but Google needs to issue a fresh secure credential. Tap the button below once.",false,false);
          googleRecovery.hidden=false;
          if(!renderingGoogle&&window.Sho1re1Auth&&typeof window.Sho1re1Auth.renderButton==="function"){
            renderingGoogle=true;
            window.Sho1re1Auth.renderButton(googleButton);
          }
          return;
        }
        if(!r.ok||!d.success||!Array.isArray(d.subscriptions))throw new Error(d.error||"Could not read your membership from the database.");
        const live=d.subscriptions;
        if(live.length){
          const labels={PRO_7D:"PRO",MAX_30D:"MAX",BUSINESS_PRO:"BUSINESS PRO",BUSINESS_MAX:"BUSINESS MAX"};
          const makeInfo=(label,value,emphasis)=>{
            const wrap=document.createElement("div");
            wrap.className="current-plan-info";
            const heading=document.createElement("span");
            heading.className="current-plan-label";
            heading.textContent=label;
            const detail=document.createElement("span");
            detail.className="current-plan-value"+(emphasis?" emphasis":"");
            detail.textContent=value;
            wrap.append(heading,detail);
            return wrap;
          };
          const renderActivePlans=()=>{
            const now=Date.now();
            let hasExpired=false;
            currentPlans.replaceChildren();
            live.forEach(s=>{
              const planId=String(s.planId||"").trim().toUpperCase();
              const name=labels[planId]||String(s.planId||"ACTIVE MEMBERSHIP");
              const isMax=planId.includes("MAX")||name.includes("MAX");
              const card=document.createElement("article");
              card.className="current-plan-card "+(isMax?"tier-max":"tier-pro");
              const top=document.createElement("div");
              top.className="current-plan-top";
              const title=document.createElement("div");
              title.className="current-plan-name";
              title.textContent=name;
              const state=document.createElement("span");
              state.className="current-plan-state";
              state.textContent="ACTIVE";
              top.append(title,state);
              card.append(top);

              const expiry=s.expiresAt?new Date(s.expiresAt):null;
              if(expiry&&!Number.isNaN(expiry.getTime())){
                const remaining=expiry.getTime()-now;
                const expiryText=expiry.toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"});
                const totalMinutes=Math.max(0,Math.floor(remaining/60000));
                const days=Math.floor(totalMinutes/1440);
                const hours=Math.floor((totalMinutes%1440)/60);
                const minutes=totalMinutes%60;
                const countdown=remaining<=0?"Expired":days>0?days+"d "+hours+"h left":hours>0?hours+"h "+minutes+"m left":minutes>0?minutes+"m left":"Less than 1m left";
                const grid=document.createElement("div");
                grid.className="current-plan-grid";
                grid.append(makeInfo("EXPIRES ON",expiryText,false),makeInfo("TIME LEFT",countdown,true));
                card.append(grid);
                if(remaining<=0){
                  hasExpired=true;
                  card.classList.add("is-expired");
                  state.textContent="EXPIRED";
                }
              }else{
                const grid=document.createElement("div");
                grid.className="current-plan-grid";
                grid.append(makeInfo("PLAN STATUS",s.expiresAt?"Expiry date unavailable":"Active · no expiry recorded",false));
                card.append(grid);
              }
              const cancelButton=document.createElement("button");
              cancelButton.type="button";
              cancelButton.className="current-plan-cancel";
              cancelButton.textContent="Cancel plan";
              cancelButton.addEventListener("click",()=>cancelCurrentPlan(cancelButton));
              card.append(cancelButton);
              currentPlans.append(card);
            });
            if(hasExpired){
              if(expiryTimer){clearInterval(expiryTimer);expiryTimer=null;}
              loadSubscription();
            }
          };
          membershipView("CURRENT PLAN","",false,false);
          membershipStatus.classList.add("has-current-plan");
          currentPlans.hidden=false;
          renderActivePlans();
          if(!live.some(s=>s.expiresAt&&new Date(s.expiresAt).getTime()<=Date.now()))expiryTimer=setInterval(renderActivePlans,30000);
          document.getElementById("pro-page").classList.add("pro-active");
        }else if(d.cancelledSubscription){
          document.getElementById("pro-page").classList.remove("pro-active");
          const s=d.cancelledSubscription;
          const labels={PRO_7D:"PRO",MAX_30D:"MAX",BUSINESS_PRO:"BUSINESS PRO",BUSINESS_MAX:"BUSINESS MAX"};
          const planId=String(s.planId||"").toUpperCase();
          const name=labels[planId]||String(s.planId||"MEMBERSHIP");
          const card=document.createElement("article");
          card.className="current-plan-card is-cancelled "+(planId.includes("MAX")?"tier-max":"tier-pro");
          const top=document.createElement("div");
          top.className="current-plan-top";
          const title=document.createElement("div");
          title.className="current-plan-name";
          title.textContent=name;
          const state=document.createElement("span");
          state.className="current-plan-state";
          state.textContent="CANCELLED";
          top.append(title,state);
          card.append(top);
          const grid=document.createElement("div");
          grid.className="current-plan-grid";
          const expiry=s.expiresAt?new Date(s.expiresAt):null;
          grid.append(makeInfo("PLAN STATUS","Access ended when cancelled",false));
          if(expiry&&!Number.isNaN(expiry.getTime()))grid.append(makeInfo("ORIGINAL EXPIRY",expiry.toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"}),false));
          card.append(grid);
          membershipView("PLAN CANCELLED","",true,false);
          membershipStatus.classList.add("has-current-plan");
          currentPlans.hidden=false;
          currentPlans.append(card);
        }else{
          document.getElementById("pro-page").classList.remove("pro-active");
          membershipView("No active membership","No active plan is currently recorded for "+d.email+". Choose a plan below if you'd like to subscribe.",true,false);
        }
      }catch(e){
        if(version!==authVersion)return;
        membershipView("Couldn't check your membership",e.message||"Database check failed. Your membership status is unknown, so purchase options are hidden to prevent duplicate purchases.",false,true);
      }
    }
    membershipRetry.addEventListener("click",loadSubscription);
    window.addEventListener("sho1re1:credential",()=>{googleRecovery.hidden=true;renderingGoogle=false;});
    window.addEventListener("sho1re1:authchange",()=>{googleRecovery.hidden=true;renderingGoogle=false;});
    async function cancelCurrentPlan(button){
      if(busy||button.disabled)return;
      const credential=token();
      if(!credential){
        show("Refreshing your secure Google sign-in…");
        if(window.Sho1re1Auth&&typeof window.Sho1re1Auth.requestCredential==="function"){
          window.Sho1re1Auth.requestCredential(()=>cancelCurrentPlan(button));
        }else show("Google sign-in needs refreshing. Please try again.");
        return;
      }
      const confirmed=window.confirm("Cancel this plan now? Your paid access will end immediately. Any unused time will be lost, and no refund is issued.");
      if(!confirmed)return;
      button.disabled=true;
      button.textContent="Cancelling…";
      try{
        const r=await fetch(API+"/api/subscription/cancel",{
          method:"POST",
          headers:{"Content-Type":"application/json","Accept":"application/json"},
          body:JSON.stringify({credential}),
          cache:"no-store"
        });
        const d=await r.json();
        if(!r.ok||!d.success)throw new Error(d.error||"Could not cancel this plan.");
        show("Your plan has been cancelled. You can choose a new plan below.");
        await loadSubscription();
      }catch(e){
        show(e.message||"Could not cancel this plan. Please try again.");
        button.disabled=false;
        button.textContent="Cancel plan";
      }
    }

    async function startCheckout(planId){
      if(busy)return;
      const existing=readPending();
      if(existing && existing.planId===planId){
        const resumeUrl=existing.upiIntent||existing.checkoutUrl;
        if(resumeUrl){
          show("Your previous payment is still available. Opening it again…");
          beginPolling();
          location.href=resumeUrl;
          return;
        }
      }
      const u=readUser(),credential=token();
      if(!u||!u.email||!u.sub){show("Your saved Google profile is unavailable. Sign in to continue.");return;}
      if(!credential){
        show("Refreshing your saved Google sign-in…");
        if(window.Sho1re1Auth&&typeof window.Sho1re1Auth.requestCredential==="function"){
          window.Sho1re1Auth.requestCredential(()=>startCheckout(planId));
        }else show("Google sign-in needs refreshing. Please try again.");
        return;
      }
      setBusy(true);show("Creating a secure payment order…");
      try{
        const r=await fetch(API+"/api/orders",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({planId,credential})});
        const d=await r.json();
        if(!r.ok||!d.success||!d.order||!d.order.orderId)throw new Error(d.error||"Could not create the payment order.");
        const upiIntent=typeof d.order.upiIntent==="string"?d.order.upiIntent.trim():"";
        const checkoutUrl=typeof d.order.checkoutUrl==="string"?d.order.checkoutUrl.trim():"";
        if(!upiIntent&&!checkoutUrl)throw new Error("FamGateway did not return a UPI intent or checkout link. No payment was started.");
        localStorage.setItem(PENDING_KEY,JSON.stringify({orderId:d.order.orderId,planId,createdAt:Date.now(),continuationToken:d.order.continuationToken||"",upiIntent:upiIntent||"",checkoutUrl:checkoutUrl||""}));
        setBusy(false);
        if(upiIntent){
          show("UPI app opened. Complete or cancel the payment there, then return here — Sho1re1 will check automatically.");
          location.href=upiIntent;
        }else{
          show("Opening secure FamGateway checkout. Return here after payment and Sho1re1 will check automatically.");
          location.href=checkoutUrl;
        }
      }catch(e){show(e.message||"Payment service is unavailable. Please try again.");setBusy(false);}
    }
    async function verifyPendingOnce(){
      if(verifying||document.hidden)return;
      const p=readPending();if(!p)return;
      verifying=true;
      try{
        const credential=token();
        const body={orderId:p.orderId};
        if(p.continuationToken)body.continuationToken=p.continuationToken;
        else if(credential)body.credential=credential;
        else {show("Your payment order is saved. Return in this same browser session to continue checking.");return;}
        const r=await fetch(API+"/api/verify",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify(body),cache:"no-store"});
        const d=await r.json();
        if(r.ok&&d.status==="paid"){
          localStorage.removeItem(PENDING_KEY);stopPolling();setBusy(false);
          show("Payment verified successfully. "+(plans[p.planId]?.name||"Your plan")+" is now active.");
        }else if(r.ok&&d.status==="expired"){
          localStorage.removeItem(PENDING_KEY);stopPolling();setBusy(false);
          show("This payment link is no longer active. Choose a plan to create a fresh payment link.");
        }else if(r.ok&&d.status==="pending"){
          // Pending is neutral: the user may leave and resume payment later.
          // Do not pressure the user or display a failure-like message.
        }else if(!r.ok){
          if(r.status===401||r.status===404){
            localStorage.removeItem(PENDING_KEY);stopPolling();setBusy(false);
            show("This older payment session can't be resumed. Choose your plan again to create a fresh payment link.");
          }else{
            show(d.error||"We couldn't check the payment just now. Your order is saved; we'll retry automatically.");
          }
        }
      }catch(_){show("Connection interrupted. Your order is saved; Sho1re1 will retry when you return or reconnect.");}
      finally{verifying=false;}
    }
    document.querySelectorAll("[data-plan]").forEach(b=>b.addEventListener("click",()=>startCheckout(b.dataset.plan)));
    renderAccount();loadSubscription();
    window.addEventListener("storage",()=>{renderAccount();loadSubscription();});
    window.addEventListener("sho1re1:authchange",()=>{renderAccount();loadSubscription();});
    window.addEventListener("focus",()=>{renderAccount();beginPolling();});
    window.addEventListener("pageshow",()=>{if(readPending())beginPolling();});
    document.addEventListener("visibilitychange",()=>{if(!document.hidden&&readPending())beginPolling();});
    if(readPending()||new URLSearchParams(location.search).get("payment")==="return")setTimeout(beginPolling,700);
  })();
  