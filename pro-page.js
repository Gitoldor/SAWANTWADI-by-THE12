
  (function () {
    "use strict";
    const API = "https://sho1re1-payments.onrender.com";
    const PROFILE_KEY = "sho1re1_google_profile_v1";
    
    const account = document.getElementById("pro-account");
    const message = document.getElementById("pro-message");
    const membershipStatus = document.getElementById("membership-status");
    const membershipHeading = document.getElementById("membership-heading");
    const membershipDetail = document.getElementById("membership-detail");
    const currentPlans = document.getElementById("membership-current-plans");
    function returnToRefreshedHome(){
      let target=new URL("index.html",window.location.href);
      try{
        if(document.referrer){
          const ref=new URL(document.referrer,window.location.href);
          if(ref.origin===window.location.origin){
            target=new URL("index.html",ref);
            target.search=ref.search;
            target.hash=ref.hash;
          }
        }
      }catch(_){}
      window.location.assign(target.href);
    }
    const pageBack=document.getElementById("pro-page-back");
    if(pageBack)pageBack.addEventListener("click",returnToRefreshedHome);
    const accountExit=document.getElementById("pro-account-exit");
    if(accountExit)accountExit.addEventListener("click",returnToRefreshedHome);
    const membershipRetry = document.getElementById("membership-retry");
    const googleRecovery = document.getElementById("membership-google-recovery");
    const googleButton = document.getElementById("membership-google-button");
    const planSection = document.getElementById("membership-plans");
    const planCarousel = document.querySelector(".all-plans-carousel");
    function renderFreePlan(showFree){
      if(!planCarousel)return;
      const existing=planCarousel.querySelector(".plan-free");
      if(existing)existing.remove();
      if(!showFree)return;
      const card=document.createElement("article");
      card.className="plan plan-free";
      const heading=document.createElement("h3");
      heading.textContent="FREE";
      const description=document.createElement("span");
      description.className="plan-description";
      description.textContent="Your base Sawantwadi access";
      const priceLine=document.createElement("div");
      priceLine.className="price-line";
      const price=document.createElement("span");
      price.className="price";
      price.textContent="0";
      const duration=document.createElement("span");
      duration.className="duration";
      duration.textContent="Dots · Always free";
      priceLine.append(price,duration);
      const current=document.createElement("button");
      current.className="choose";
      current.type="button";
      current.disabled=true;
      current.textContent="Your current plan";
      card.append(heading,description,priceLine,current);
      planCarousel.prepend(card);
    }

    const plans = { PRO_7D:{name:"PRO"}, MAX_30D:{name:"MAX"}, BUSINESS_30D:{name:"BUSINESS"} };
    let busy = false, authVersion = 0, expiryTimer = null, renderingGoogle = false;
    function readUser(){
      // Use the shared auth layer first. It can restore a complete Google
      // profile from the backup cookie when localStorage contains an older,
      // incomplete profile with an email but no Google account ID.
      try{
        const authUser=window.Sho1re1Auth&&typeof window.Sho1re1Auth.getUser==="function"
          ?window.Sho1re1Auth.getUser():null;
        if(authUser&&authUser.email&&authUser.sub)return authUser;
      }catch(_){}
      try{
        const saved=JSON.parse(localStorage.getItem(PROFILE_KEY)||"null");
        return saved&&saved.email&&saved.sub?saved:null;
      }catch(_){return null;}
    }
    function token(){try{return window.Sho1re1Auth&&window.Sho1re1Auth.getCredential();}catch(_){return "";}}
    function show(value){message.textContent=value;message.classList.add("show");}
    function renderAccount(){
      const u=readUser();
      const strip=document.getElementById("pro-account-strip");
      const avatar=document.getElementById("pro-account-avatar");
      const name=document.getElementById("pro-account-name");
      const email=document.getElementById("pro-account-email");
      if(!strip||!avatar||!name||!email)return;
      const signedIn=!!(u&&u.email);
      strip.hidden=!signedIn;
      if(!signedIn){avatar.removeAttribute("src");name.textContent="";email.textContent="";return;}
      let cached=null;
      try{cached=window.Sho1re1Profiles&&window.Sho1re1Profiles.read?window.Sho1re1Profiles.read(u.email):null;}catch(_){}
      name.textContent=String(cached&&cached.name||u.displayName||u.googleName||u.name||u.email.split("@")[0]).trim();
      email.textContent=u.email;
      const picture=String(cached&&cached.pfp||u.picture||"").trim();
      if(picture){if(avatar.src!==picture)avatar.src=picture;avatar.hidden=false;}
      else{avatar.removeAttribute("src");avatar.hidden=false;}
      avatar.alt="";
    }
    function membershipView(title,detail,showPlans,retry){
      const isLoading=title==="Checking your membership…";
      membershipStatus.classList.toggle("pro-skeleton",isLoading);
      const planLoading=document.getElementById("membership-plans-loading");
      if(planLoading)planLoading.hidden=!isLoading;
      membershipStatus.hidden=false;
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
    function setBusy(value){busy=value;document.querySelectorAll("[data-plan],.cancel-plan-button").forEach(b=>b.disabled=value);}
    async function loadSubscription(){
      const version=++authVersion;
      if(expiryTimer){clearInterval(expiryTimer);expiryTimer=null;}
      const u=readUser();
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
        let sessionToken="";
        try{
          sessionToken=window.Sho1re1Auth&&window.Sho1re1Auth.getSessionToken?window.Sho1re1Auth.getSessionToken():"";
          if(!sessionToken&&window.Sho1re1Auth&&typeof window.Sho1re1Auth.ensureSessionToken==="function"){
            sessionToken=await window.Sho1re1Auth.ensureSessionToken();
          }
        }catch(sessionError){
          const fallbackCredential=token();
          if(!fallbackCredential)throw sessionError;
        }
        const credential=token();
        const requestBody={email:u.email,logger:u.sub,sub:u.sub,sessionToken:sessionToken||undefined,credential:credential||undefined};
        let r=await fetch(API+"/api/subscription",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify(requestBody),cache:"no-store"});
        let d=await r.json().catch(()=>({}));
        if(version!==authVersion)return;

        // The payment service may still be rolling out the users-table update.
        // Read the same membership directly from the main app API as a safe fallback.
        if(!r.ok||!d.success||!Array.isArray(d.subscriptions)){
          const fallback=await fetch("https://sawantwadi-read-api.onrender.com/pro-status",{
            method:"POST",
            headers:{"Content-Type":"application/json","Accept":"application/json"},
            body:JSON.stringify(requestBody),
            cache:"no-store"
          });
          const status=await fallback.json().catch(()=>({}));
          if(fallback.ok&&status.success===true){
            d={
              success:true,
              email:status.email||u.email,
              subscriptions:status.active?[{
                family:status.businessActive?"BUSINESS":"PERSONAL",
                planId:status.planId||"PRO_7D",
                expiresAt:status.expiresAt||null
              }]:[]
            };
            r=fallback;
          }else if((r.status===401||r.status===403||fallback.status===401||fallback.status===403)){
            membershipView("Google sign-in needs refreshing","Your saved profile is still here, but Google needs to issue a fresh secure credential. Tap the button below once.",false,false);
            googleRecovery.hidden=false;
            if(!renderingGoogle&&window.Sho1re1Auth&&typeof window.Sho1re1Auth.renderButton==="function"){
              renderingGoogle=true;
              window.Sho1re1Auth.renderButton(googleButton);
            }
            return;
          }else{
            throw new Error(status.error||d.error||"Could not read your membership from the database.");
          }
        }
        const live=d.subscriptions;
        if(live.length){
          const labels={PRO_7D:"PRO",MAX_30D:"MAX",BUSINESS_30D:"BUSINESS",BUSINESS_PRO:"BUSINESS",BUSINESS_MAX:"BUSINESS",DOTS_109_PRO:"DOTS STARTER",DOTS_124_PRO:"DOTS PLUS",DOTS_159_CREATOR:"DOTS CREATOR",DOTS_199_MAX:"DOTS ULTRA"};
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
              const isDots=planId.startsWith("DOTS_");
              if(isDots){
                const refillGrid=document.createElement("div");
                refillGrid.className="current-plan-grid";
                refillGrid.append(
                  makeInfo("WEEKLY DOT CREDIT",Number(s.dotsPerWeek||0).toLocaleString()+" Dots",true),
                  makeInfo("AUTO RENEWAL",s.autoRenew?(s.cancelAtCycleEnd?"Cancelling at period end":"On"):"Off",false)
                );
                card.append(refillGrid);
              }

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
                if(!hasExpired&&(!expiry||expiry.getTime()>now)&&(!isDots||s.autoRenew===true)&&!s.cancelAtCycleEnd){
                const cancelButton=document.createElement("button");
                cancelButton.type="button";
                cancelButton.className="cancel-plan-button";
                cancelButton.textContent=isDots?"Cancel monthly package":"Cancel plan · Return to base";
                cancelButton.addEventListener("click",()=>cancelPlan(planId));
                card.append(cancelButton);
              }
              currentPlans.append(card);
            });
            if(hasExpired){
              if(expiryTimer){clearInterval(expiryTimer);expiryTimer=null;}
              loadSubscription();
            }
          };
          membershipView("CURRENT PLAN","",false,false);
          membershipStatus.hidden=false;
          membershipStatus.classList.add("has-current-plan");
          planSection.hidden=false;
          renderFreePlan(false);
          currentPlans.hidden=false;
          renderActivePlans();
          if(!live.some(s=>s.expiresAt&&new Date(s.expiresAt).getTime()<=Date.now()))expiryTimer=setInterval(renderActivePlans,30000);
          document.getElementById("pro-page").classList.add("pro-active");
        }else{
          document.getElementById("pro-page").classList.remove("pro-active");
          membershipStatus.hidden=true;
          membershipStatus.classList.remove("show","has-current-plan");
          currentPlans.hidden=true;
          planSection.hidden=false;
          renderFreePlan(true);
        }
      }catch(e){
        if(version!==authVersion)return;
        renderFreePlan(false);
        membershipView("Couldn't check your membership",e.message||"Database check failed. Your membership status is unknown, so purchase options are hidden to prevent duplicate purchases.",false,true);
      }
    }
    membershipRetry.addEventListener("click",loadSubscription);
    window.addEventListener("sho1re1:credential",()=>{googleRecovery.hidden=true;renderingGoogle=false;});
    window.addEventListener("sho1re1:authchange",()=>{googleRecovery.hidden=true;renderingGoogle=false;});
    async function cancelPlan(planId){
      if(busy)return;
      const u=readUser();
      if(!u||!u.email||!u.sub){show("Sign in with Google to manage your membership.");return;}
      const isDots=String(planId||"").startsWith("DOTS_");
      const confirmation=isDots
        ?"Cancel this monthly Dots package? Your package will remain active until its expiry. No further payment is scheduled."
        :"Cancel your current membership? Your account will return to the base plan immediately.";
      if(!window.confirm(confirmation))return;
      setBusy(true);
      show(isDots?"Cancelling monthly Dots package…":"Returning your account to the base plan…");
      try{
        let sessionToken="";
        if(window.Sho1re1Auth&&typeof window.Sho1re1Auth.ensureSessionToken==="function")sessionToken=await window.Sho1re1Auth.ensureSessionToken();
        else if(window.Sho1re1Auth&&window.Sho1re1Auth.getSessionToken)sessionToken=window.Sho1re1Auth.getSessionToken();
        if(!sessionToken)throw new Error("Your saved account session is unavailable. Open the app again and retry.");
        const endpoint=isDots?"/api/dots/packages/cancel":"/api/plans/cancel";
        const r=await fetch(API+endpoint,{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({email:u.email,sub:u.sub,name:u.googleName||u.displayName||u.email.split("@")[0],sessionToken}),cache:"no-store"});
        const d=await r.json().catch(()=>({}));
        if(!r.ok||!d.success)throw new Error(d.error||"Could not cancel your membership.");
        show(isDots
          ?"Monthly Dots package cancelled. Your current package stays active until expiry."
          :"Membership cancelled. Your account is now on the base plan.");
        await loadSubscription();
        await loadCoinBalance();
      }catch(e){show(e.message||"Could not cancel your membership. Please try again.");}
      finally{setBusy(false);}
    }
    async function loadCoinBalance(selectedWalletId=""){
      const u=readUser();
      const balanceNode=document.getElementById("pro-coin-balance");
      if(!balanceNode)return;
      balanceNode.classList.add("pro-skeleton");
      if(!u||!u.email){balanceNode.textContent="Sign in to view";balanceNode.classList.remove("pro-skeleton");return;}
      try{
        const savedWalletId=selectedWalletId||localStorage.getItem("sho1re1_wallet_active_card_v1:"+String(u.email).toLowerCase())||"";
        let sessionToken=window.Sho1re1Auth&&window.Sho1re1Auth.getSessionToken?window.Sho1re1Auth.getSessionToken():"";
        if(!sessionToken&&window.Sho1re1Auth&&typeof window.Sho1re1Auth.ensureSessionToken==="function")sessionToken=await window.Sho1re1Auth.ensureSessionToken();
        if(!sessionToken)throw new Error("Session unavailable");
        const r=await fetch(API+"/api/coins",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({email:u.email,sub:u.sub||"",name:u.googleName||u.displayName||"",sessionToken,walletId:savedWalletId||undefined,credential:(window.Sho1re1Auth&&window.Sho1re1Auth.getCredential?window.Sho1re1Auth.getCredential():"")||undefined}),cache:"no-store"});
        const d=await r.json();
        if(!r.ok||!d.success)throw new Error(d.error||"Wallet unavailable");
        balanceNode.textContent=Number(d.balance||0).toLocaleString()+" Dots";
        balanceNode.classList.remove("pro-skeleton");
      }catch(_){balanceNode.textContent="Unavailable";balanceNode.classList.remove("pro-skeleton"); }
    }
    const PENDING_PURCHASE_KEY="sho1re1_plan_purchase_pending_v1";
    let memoryPendingPurchase=null;
    function readPendingPurchase(){
      try{
        const saved=JSON.parse(localStorage.getItem(PENDING_PURCHASE_KEY)||"null");
        if(saved&&saved.planId&&saved.purchaseId)return saved;
      }catch(_){}
      return memoryPendingPurchase;
    }
    function savePendingPurchase(value){
      memoryPendingPurchase=value;
      // Storage is only a convenience for recovering an interrupted checkout.
      // A full browser storage quota must never prevent a server-side purchase.
      try{localStorage.setItem(PENDING_PURCHASE_KEY,JSON.stringify(value));}catch(_){}
    }
    function clearPendingPurchase(){
      memoryPendingPurchase=null;
      try{localStorage.removeItem(PENDING_PURCHASE_KEY);}catch(_){}
    }
    async function startCheckout(planId){
      if(busy)return;
      const u=readUser();
      if(!u||!u.email||!u.sub){show("Sign in with Google to purchase a plan using Dots.");return;}
      const costs={PRO_7D:50,MAX_30D:200,BUSINESS_30D:300};
      const cost=costs[planId];
      if(!cost){show("This membership plan is unavailable.");return;}
      setBusy(true);
      show("Checking your Dot balance…");
      try{
        let sessionToken=window.Sho1re1Auth&&window.Sho1re1Auth.getSessionToken?window.Sho1re1Auth.getSessionToken():"";
        if(!sessionToken&&window.Sho1re1Auth&&typeof window.Sho1re1Auth.ensureSessionToken==="function")sessionToken=await window.Sho1re1Auth.ensureSessionToken();
        if(!sessionToken)throw new Error("Your saved account session is unavailable. Open the app again and retry.");
        const pendingPurchase=readPendingPurchase();
        if(!window.Sho1re1WalletPicker)throw new Error("Wallet selector is unavailable. Refresh and try again.");
        const walletChoice=await window.Sho1re1WalletPicker.choose({amount:cost,reason:plans[planId]?.name||"Membership plan",walletId:pendingPurchase&&pendingPurchase.planId===planId?pendingPurchase.walletId:undefined});
        if(!walletChoice){show("Purchase cancelled.");return;}
        const samePending=pendingPurchase&&pendingPurchase.planId===planId&&pendingPurchase.walletId===walletChoice.walletId;
        const purchaseId=samePending?pendingPurchase.purchaseId:(window.crypto&&crypto.randomUUID?crypto.randomUUID():("sc"+Date.now().toString(36)+Math.random().toString(36).slice(2,18)));
        savePendingPurchase({planId,purchaseId,walletId:walletChoice.walletId});
        show("Purchasing with "+cost.toLocaleString()+" Dots…");
        const r=await fetch(API+"/api/plans/purchase",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({planId,purchaseId,walletId:walletChoice.walletId,email:u.email,sub:u.sub,name:u.googleName||u.displayName||u.email.split("@")[0],sessionToken}),cache:"no-store"});
        const d=await r.json();
        if(!r.ok||!d.success)throw new Error(d.error||"Plan purchase could not be completed.");
        clearPendingPurchase();
        show("Success. "+(plans[planId]?.name||"Your plan")+" is active. "+Number(d.coinsSpent||cost).toLocaleString()+" Dots used.");
        const balanceNode=document.getElementById("pro-coin-balance");
        if(balanceNode)balanceNode.textContent=Number(d.balance||0).toLocaleString()+" Dots";
        await loadSubscription();
        await loadCoinBalance(walletChoice.walletId);
      }catch(e){show(e.message||"Dot purchase failed. Please try again.");}
      finally{setBusy(false);}
    }
    document.querySelectorAll("[data-plan]").forEach(b=>b.addEventListener("click",()=>startCheckout(b.dataset.plan)));
    renderAccount();loadSubscription();
    window.addEventListener("storage",()=>{renderAccount();loadSubscription();});
    window.addEventListener("sho1re1:authchange",()=>{renderAccount();loadSubscription();loadCoinBalance();});
    window.addEventListener("focus",()=>{renderAccount();loadCoinBalance();});
    window.addEventListener("pageshow",loadCoinBalance);
    loadCoinBalance();
  })();
  