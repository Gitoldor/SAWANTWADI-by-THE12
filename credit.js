(function(){
"use strict";
const API="https://sho1re1-payments.onrender.com";
const $=id=>document.getElementById(id);
const state={data:null,loading:false};
const esc=value=>String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
function auth(){return window.Sho1re1Auth||null}
function user(){try{return auth()&&auth().getUser?auth().getUser():JSON.parse(localStorage.getItem("sho1re1_google_profile_v1")||"null")}catch(_){return null}}
async function request(action,payload={}){
 const u=user();if(!u||!u.email)throw new Error("Sign in with Google to use Dots Credit.");
 const a=auth();if(!a)throw new Error("Sign-in is still loading.");
 const sessionToken=a.ensureSessionToken?await a.ensureSessionToken():(a.getSessionToken?a.getSessionToken():"");
 if(!sessionToken)throw new Error("Please confirm your Google sign-in and try again.");
 let credential="";try{credential=a.getCredential?a.getCredential():""}catch(_){}
 let walletId="";try{walletId=localStorage.getItem("sho1re1_wallet_active_card_v1:"+String(u.email).toLowerCase())||""}catch(_){}
 const body={email:u.email,sub:u.sub||"",name:u.displayName||u.googleName||"",sessionToken,credential:credential||undefined,walletId:walletId||undefined,action,...payload};
 const r=await fetch(API+"/api/credit",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify(body),cache:"no-store"});
 const d=await r.json().catch(()=>({}));
 if(!r.ok||!d.success)throw new Error(d.error||"Dots Credit couldn't complete this request.");
 return d;
}
function setStatus(message,error=false){
 const el=$("credit-status");if(!el)return;el.textContent=message||"";el.classList.toggle("is-visible",!!message);el.style.color=error?"#9a3434":"#777";
}
function fmt(n){return (Number(n)||0).toLocaleString("en-IN")}
function date(ts){return ts?new Date(Number(ts)*1000).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"}):"—"}
function mountModal(title,html){
 const modal=$("credit-modal"),content=$("credit-modal-content");if(!modal||!content)return;
 content.innerHTML='<div class="credit-modal-head"><h2>'+esc(title)+'</h2><button type="button" class="credit-modal-close" id="credit-modal-close" aria-label="Close">×</button></div>'+html;
 modal.hidden=false;
 $("credit-modal-close").addEventListener("click",closeModal);
 modal.addEventListener("click",e=>{if(e.target===modal)closeModal()},{once:true});
}
function closeModal(){const m=$("credit-modal");if(m)m.hidden=true}
function empty(text){return '<div class="credit-empty">'+esc(text)+'</div>'}
function planMarkup(plan,own){
 const due=Number(plan.totalDue)||Number(plan.principal)+Math.ceil(Number(plan.principal)*Number(plan.interestBps)/10000);
 return '<div class="credit-plan"><div class="credit-plan-top"><strong>'+fmt(plan.principal)+' Dots</strong><small>'+((Number(plan.interestBps)||0)/100).toFixed(2).replace(/\.00$/,"")+'% · '+fmt(plan.durationDays)+' days</small></div><p class="credit-modal-copy">Repayment: <strong>'+fmt(due)+' Dots</strong>. '+fmt(due-Number(plan.principal))+' Dots interest.</p>'+(own?'<small>Only your bank owner can change this plan.</small>':'<button type="button" data-borrow-plan="'+esc(plan.planId)+'">Borrow '+fmt(plan.principal)+' Dots</button>')+'</div>';
}
function renderWalletMarket(data){
 const root=$("credit-wallet-carousel");if(!root)return;
 root.replaceChildren();
 const banks=(data&&data.banks)||[];
 if(!banks.length){root.innerHTML=empty("No community banks are offering loans yet.");return}
 banks.slice(0,10).forEach(bank=>{
  const card=document.createElement("article");card.className="credit-bank-tile";
  const top=document.createElement("div"),name=document.createElement("strong"),desc=document.createElement("small");
  name.textContent=bank.name;desc.textContent=(Number(bank.planCount)||0)+" loan plans";
  top.append(name,desc);
  const foot=document.createElement("div");foot.className="credit-bank-tile-foot";
  const reserve=document.createElement("span");reserve.textContent=fmt(bank.reserve)+" Dots available";
  const btn=document.createElement("button");btn.type="button";btn.className="credit-bank-open";btn.textContent="View";btn.addEventListener("click",()=>location.assign("./credit.html?bank="+encodeURIComponent(bank.bankId)));
  foot.append(reserve,btn);card.append(top,foot);root.appendChild(card);
 });
}
function renderCreditPage(data){
 const market=$("credit-market"),mine=$("credit-my-banks"),loans=$("credit-my-loans"),bankLoans=$("credit-bank-loans");
 if(market){
  market.replaceChildren();
  (data.banks||[]).forEach(bank=>{
   const plans=(data.plans||[]).filter(p=>p.bankId===bank.bankId);
   const card=document.createElement("article");card.className="credit-card";
   card.innerHTML='<h3>'+esc(bank.name)+'</h3><p>'+esc(bank.description||"Independent Dots bank")+'</p><div style="display:flex;justify-content:space-between;gap:8px;margin-top:11px"><div><strong>'+fmt(bank.reserve)+'</strong><small style="display:block">Available Dots</small></div><div style="text-align:right"><strong>'+plans.length+'</strong><small style="display:block">Loan plans</small></div></div><div class="credit-card-actions"><button type="button" data-open-bank="'+esc(bank.bankId)+'">View plans</button></div>';
   market.appendChild(card);
  });
  if(!market.children.length)market.innerHTML=empty("No banks have published a loan plan yet. Be the first to open one.");
 }
 if(mine){
  mine.replaceChildren();
  (data.myBanks||[]).forEach(bank=>{
   const card=document.createElement("article");card.className="credit-card";
   card.innerHTML='<h3>'+esc(bank.name)+'</h3><p>'+esc(bank.description||"Your private Dots bank")+'</p><div style="margin-top:10px"><strong>'+fmt(bank.reserve)+'</strong><small style="display:block;color:#888;font:600 10px Inter">Available reserve · '+fmt(bank.outstanding)+' Dots outstanding</small></div><div class="credit-card-actions"><button type="button" data-manage-bank="'+esc(bank.bankId)+'">Manage bank</button></div>';
   mine.appendChild(card);
  });
  if(!mine.children.length)mine.innerHTML=empty("You haven't created a bank yet. Opening one requires a 500-Dot starting reserve.");
 }
 if(loans){
  loans.replaceChildren();
  (data.myLoans||[]).forEach(loan=>{
   const row=document.createElement("div");row.className="credit-row";
   const copy=document.createElement("div");copy.className="credit-row-copy";
   const title=document.createElement("strong");title.textContent=loan.bankName+" · "+fmt(loan.principal)+" Dots";
   const details=document.createElement("small");details.textContent="Repay "+fmt(loan.totalDue)+" Dots · Due "+date(loan.dueAt);
   const pill=document.createElement("span");pill.className="credit-status-pill";pill.textContent=loan.status;
   copy.append(title,details,pill);row.appendChild(copy);
   if(["active","overdue"].includes(loan.status)){
    const btn=document.createElement("button");btn.type="button";btn.textContent="Repay";
    btn.addEventListener("click",async()=>{if(!confirm("Repay "+fmt(loan.totalDue)+" Dots in full from this wallet card?"))return;btn.disabled=true;try{await request("repay",{loanId:loan.loanId});setStatus("Loan repaid.");await refresh()}catch(e){setStatus(e.message,true);btn.disabled=false}});row.appendChild(btn)
   }else if(loan.status==="defaulted"){const label=document.createElement("small");label.textContent="Defaulted · lender may lose the funds";row.appendChild(label)}
   loans.appendChild(row);
  });
  if(!loans.children.length)loans.innerHTML=empty("You have no Dots loans yet.");
 }
 if(bankLoans){
  bankLoans.replaceChildren();
  (data.bankLoans||[]).slice(0,30).forEach(loan=>{
   const row=document.createElement("div");row.className="credit-row";
   const copy=document.createElement("div");copy.className="credit-row-copy";
   const title=document.createElement("strong");title.textContent=loan.bankName+" · "+fmt(loan.principal)+" Dots";
   const details=document.createElement("small");details.textContent="Due "+date(loan.dueAt)+" · Expected repayment "+fmt(loan.totalDue)+" Dots";
   const pill=document.createElement("span");pill.className="credit-status-pill";pill.textContent=loan.status;
   copy.append(title,details,pill);row.appendChild(copy);bankLoans.appendChild(row);
  });
  if(!bankLoans.children.length)bankLoans.innerHTML=empty("Your banks haven't issued any loans yet.");
 }
}
async function refresh(){
 if(state.loading)return;state.loading=true;
 try{
  const data=await request("market");state.data=data;
  renderWalletMarket(data);renderCreditPage(data);
  const sign=$("credit-signin");if(sign)sign.hidden=true;
  const queryBank=new URLSearchParams(location.search).get("bank");if(queryBank&&!state.openedQuery){state.openedQuery=true;openBank(queryBank)}
 }catch(e){
  renderWalletMarket({banks:[]});setStatus(e.message,true);
  const sign=$("credit-signin");if(sign){sign.hidden=false;const a=auth();if(a&&a.renderButton)a.renderButton(sign.querySelector("[data-sho-google-button]"))}
 }finally{state.loading=false}
}
function openCreateBank(){
 mountModal("Open a Dots bank",'<p class="credit-modal-copy">Create your own bank by locking at least 500 Dots in its reserve. This is a virtual Dots feature, not a real bank.</p><form class="credit-form" id="credit-create-bank-form"><label for="credit-bank-name">Bank name</label><input id="credit-bank-name" maxlength="40" minlength="2" required placeholder="e.g. Sawantwadi National Bank"><label for="credit-bank-description">Description</label><textarea id="credit-bank-description" maxlength="140" placeholder="A short description"></textarea><label for="credit-bank-deposit">Starting reserve (minimum 500 Dots)</label><input id="credit-bank-deposit" type="number" min="500" max="1000000" step="1" value="500" required><button type="submit">Create bank and deposit</button></form>');
 $("credit-create-bank-form").addEventListener("submit",async e=>{e.preventDefault();const button=e.currentTarget.querySelector("button");button.disabled=true;try{await request("create-bank",{name:$("credit-bank-name").value,description:$("credit-bank-description").value,initialDeposit:Number($("credit-bank-deposit").value)});closeModal();setStatus("Your bank is open.");await refresh()}catch(err){setStatus(err.message,true);button.disabled=false}});
}
function openBank(bankId){
 const data=state.data;if(!data)return;
 const bank=(data.banks||[]).concat(data.myBanks||[]).find(item=>item.bankId===bankId);
 if(!bank){setStatus("This bank is no longer available.",true);return}
 const own=(data.myBanks||[]).some(item=>item.bankId===bankId);
 const plans=(own?data.myPlans||[]:data.plans||[]).filter(p=>p.bankId===bankId);
 mountModal(bank.name,'<p class="credit-modal-copy">'+esc(bank.description||"Independent user-created Dots bank")+' · '+fmt(bank.reserve)+' Dots available · '+fmt(bank.outstanding)+' outstanding.</p><div class="credit-modal-list">'+(plans.length?plans.map(p=>planMarkup({...p,totalDue:Number(p.principal)+Math.ceil(Number(p.principal)*Number(p.interestBps)/10000)},own)).join(""):empty("This bank has no active loan plans."))+'</div>'+(own?'<div style="margin-top:14px"><button type="button" class="credit-secondary" id="credit-manage-from-view">Manage this bank</button></div>':'<p class="credit-modal-copy" style="margin-top:13px">Loans are issued from the bank owner’s reserve. Repayment is due on the date shown before you confirm.</p>'));
 if(own)$("credit-manage-from-view").addEventListener("click",()=>openManageBank(bankId));
 contentBorrowHandlers();
}
function contentBorrowHandlers(){
 document.querySelectorAll("[data-borrow-plan]").forEach(btn=>btn.addEventListener("click",()=>{
  const planId=btn.dataset.borrowPlan,plan=(state.data.plans||[]).find(p=>p.planId===planId);if(!plan)return;
  const total=Number(plan.principal)+Math.ceil(Number(plan.principal)*Number(plan.interestBps)/10000);
  mountModal("Confirm Dots loan",'<p class="credit-modal-copy">You are borrowing <strong>'+fmt(plan.principal)+' Dots</strong> from '+esc(plan.bankName)+'.</p><div class="credit-card" style="margin-top:10px"><p>Principal</p><strong>'+fmt(plan.principal)+' Dots</strong><p style="margin-top:8px">Interest · '+((Number(plan.interestBps)||0)/100).toFixed(2).replace(/\.00$/,"")+'%</p><p>Duration · '+fmt(plan.durationDays)+' days</p><p>Total repayment</p><strong>'+fmt(total)+' Dots</strong></div><p class="credit-modal-copy">The full amount is due on the displayed date. A scheduled Dots service checks every 5 minutes after the due date. Keep the full repayment amount in the same wallet card used for this loan. If funds are unavailable through the 7-day grace period, the loan becomes defaulted. No lender reimbursement is guaranteed. If funds are still unavailable after the 7-day grace period, the loan becomes defaulted. No lender reimbursement is guaranteed.</p><button type="button" class="credit-primary" style="width:100%" id="credit-confirm-borrow">Accept and borrow</button>');
  $("credit-confirm-borrow").addEventListener("click",async()=>{const b=$("credit-confirm-borrow");b.disabled=true;try{const loanId=crypto.randomUUID();await request("borrow",{planId,loanId});closeModal();setStatus("Dots loan received. Check My loans for the repayment date.");await refresh()}catch(e){setStatus(e.message,true);b.disabled=false}});
 }));
}
function openManageBank(bankId){
 const data=state.data,bank=(data.myBanks||[]).find(item=>item.bankId===bankId);if(!bank)return;
 const plans=(data.myPlans||[]).filter(p=>p.bankId===bankId);
 mountModal("Manage "+bank.name,'<p class="credit-modal-copy">Available reserve: <strong>'+fmt(bank.reserve)+' Dots</strong> · Outstanding loans: '+fmt(bank.outstanding)+' Dots. Only available reserve can be withdrawn.</p><div class="credit-modal-list">'+(plans.length?plans.map(p=>'<div class="credit-plan-manage"><div><strong>'+fmt(p.principal)+' Dots · '+((Number(p.interestBps)||0)/100).toFixed(2).replace(/\.00$/,"")+'% · '+fmt(p.durationDays)+' days</strong><small>'+(p.active?'Published':'Paused')+'</small></div><button type="button" data-toggle-plan="'+esc(p.planId)+'" data-active="'+(p.active?'1':'0')+'">'+(p.active?'Pause':'Publish')+'</button></div>').join(""):empty("Create your first loan plan below."))+'</div><form class="credit-form" id="credit-plan-form"><label>Loan amount (10–5,000 Dots)</label><input id="credit-plan-principal" type="number" min="10" max="5000" step="1" value="200" required><label>Interest rate (0–100% per loan)</label><input id="credit-plan-rate" type="number" min="0" max="100" step="0.01" value="5" required><label>Duration (1–30 days)</label><input id="credit-plan-days" type="number" min="1" max="30" step="1" value="7" required><button type="submit">Publish loan plan</button></form><form class="credit-form" id="credit-bank-money-form"><label>Move Dots to or from your reserve</label><input id="credit-bank-amount" type="number" min="1" max="1000000" step="1" value="100" required><div style="display:flex;gap:8px"><button type="button" id="credit-bank-deposit" style="flex:1">Deposit</button><button type="button" id="credit-bank-withdraw" style="flex:1;background:#eee;color:#171719">Withdraw</button></div><small>Withdrawals go to your currently selected Dots card. Funds already lent out are not available to withdraw.</small></form>');
 document.querySelectorAll("[data-toggle-plan]").forEach(btn=>btn.addEventListener("click",async()=>{btn.disabled=true;try{await request("toggle-plan",{planId:btn.dataset.togglePlan,active:btn.dataset.active!=="1"});await refresh();openManageBank(bankId)}catch(e){setStatus(e.message,true);btn.disabled=false}}));
 $("credit-plan-form").addEventListener("submit",async e=>{e.preventDefault();const b=e.currentTarget.querySelector("button");b.disabled=true;try{await request("create-plan",{bankId,principal:Number($("credit-plan-principal").value),interestBps:Math.round(Number($("credit-plan-rate").value)*100),durationDays:Number($("credit-plan-days").value)});await refresh();openManageBank(bankId);setStatus("Loan plan published.")}catch(err){setStatus(err.message,true);b.disabled=false}});
 const transfer=async action=>{const b=action==="deposit"?$("credit-bank-deposit"):$("credit-bank-withdraw");const amount=Number($("credit-bank-amount").value);b.disabled=true;try{await request(action,{bankId,amount});await refresh();openManageBank(bankId);setStatus(action==="deposit"?"Reserve funded.":"Reserve withdrawal complete.")}catch(err){setStatus(err.message,true);b.disabled=false}};
 $("credit-bank-deposit").addEventListener("click",()=>transfer("deposit"));$("credit-bank-withdraw").addEventListener("click",()=>transfer("withdraw"));
}
function init(){
 const create=$("credit-create-bank");if(create)create.addEventListener("click",openCreateBank);
 const market=$("credit-market"),mine=$("credit-my-banks");
 if(market)market.addEventListener("click",event=>{const btn=event.target.closest("[data-open-bank]");if(btn&&market.contains(btn))openBank(btn.dataset.openBank)});
 if(mine)mine.addEventListener("click",event=>{const btn=event.target.closest("[data-manage-bank]");if(btn&&mine.contains(btn))openManageBank(btn.dataset.manageBank)});
 if($("credit-page"))refresh();
 else if($("credit-wallet-market"))refresh();
 window.addEventListener("sho1re1:authchange",refresh);window.addEventListener("sho1re1:credential",refresh);
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();