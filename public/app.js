const $ = (s) => document.querySelector(s);
const money = n => new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(n);
let products = [];
let activeCategory = "All";
let user = null;
let cart = JSON.parse(localStorage.getItem("venora-cart") || "[]");
let wishlist = JSON.parse(localStorage.getItem("venora-wishlist") || "[]");
let authMode = "login";
let toastTimer;

async function api(url, options={}) {
  const res = await fetch(url,{credentials:"same-origin",headers:{"Content-Type":"application/json",...(options.headers||{})},...options});
  const data = await res.json().catch(()=>({}));
  if(!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}
function toast(message){
  const el=$("#toast");el.textContent=message;el.classList.add("show");
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),2500);
}
function saveCart(){localStorage.setItem("venora-cart",JSON.stringify(cart));}
function saveWishlist(){localStorage.setItem("venora-wishlist",JSON.stringify(wishlist));}
function productById(id){return products.find(p=>p.id===Number(id));}

async function loadProducts(){
  const params=new URLSearchParams();
  if(activeCategory!=="All")params.set("category",activeCategory);
  const q=$("#searchInput").value.trim();if(q)params.set("q",q);
  const sort=$("#sortSelect").value;if(sort!=="featured")params.set("sort",sort);
  try{products=await api("/api/products?"+params.toString());renderProducts();}
  catch(e){$("#productGrid").innerHTML=`<div class="empty-state">${escapeHtml(e.message)}</div>`;}
}
function escapeHtml(value){
  return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function renderProducts(){
  const grid=$("#productGrid");
  if(!products.length){grid.innerHTML='<div class="empty-state">No pieces found. Try another search.</div>';return;}
  grid.innerHTML=products.map(p=>`
    <article class="product-card">
      <div class="product-image-wrap">
        <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" loading="lazy">
        ${p.featured?'<span class="product-label">VÉNORA SELECT</span>':""}
        <button class="wish" data-wish="${p.id}" aria-label="Toggle wishlist">${wishlist.includes(p.id)?"♥":"♡"}</button>
      </div>
      <div class="product-meta"><span>${escapeHtml(p.category)}</span><span>${p.stock>0?"IN STOCK":"SOLD OUT"}</span></div>
      <h3>${escapeHtml(p.name)}</h3>
      <div class="product-bottom"><span class="product-price">${money(p.price)} ${p.compare_price?`<span class="old-price">${money(p.compare_price)}</span>`:""}</span><button class="add-button" data-add="${p.id}" ${p.stock<1?"disabled":""}>${p.stock<1?"SOLD OUT":"QUICK ADD +"}</button></div>
    </article>`).join("");
}
function setCategory(category){
  activeCategory=category;
  document.querySelectorAll("[data-filter]").forEach(b=>b.classList.toggle("active",b.dataset.filter===category));
  loadProducts();
}
function addToCart(id){
  const p=productById(id);if(!p)return;
  const line=cart.find(x=>x.productId===p.id);
  if(line){if(line.quantity>=p.stock)return toast("Available stock limit reached.");line.quantity++;}
  else cart.push({productId:p.id,quantity:1,size:p.sizes?.[0]||"M"});
  saveCart();renderCart();toast("Added to your bag.");
}
function changeQty(id,delta){
  const line=cart.find(x=>x.productId===id);if(!line)return;
  const p=productById(id);line.quantity+=delta;
  if(line.quantity<=0)cart=cart.filter(x=>x.productId!==id);
  else if(p&&line.quantity>p.stock){line.quantity=p.stock;toast("Available stock limit reached.");}
  saveCart();renderCart();
}
function renderCart(){
  const count=cart.reduce((s,x)=>s+x.quantity,0);
  $("#bagCount").textContent=count;$("#drawerCount").textContent=`(${count})`;
  const container=$("#cartItems");let subtotal=0;
  const lines=cart.map(line=>({line,p:productById(line.productId)})).filter(x=>x.p);
  if(!lines.length){container.innerHTML='<div class="empty-state">Your bag is waiting for something lovely.</div>';}
  else container.innerHTML=lines.map(({line,p})=>{
    subtotal+=p.price*line.quantity;
    return `<div class="cart-line"><img src="${escapeHtml(p.image)}" alt=""><div><h4>${escapeHtml(p.name)}</h4><p>${money(p.price)} · ${escapeHtml(p.category)}</p><select data-size="${p.id}" aria-label="Select size">${(p.sizes||["M"]).map(s=>`<option ${s===line.size?"selected":""}>${escapeHtml(s)}</option>`).join("")}</select><div class="quantity-control"><button data-qty="${p.id}" data-delta="-1">−</button><span>${line.quantity}</span><button data-qty="${p.id}" data-delta="1">+</button><button class="remove-line" data-remove="${p.id}">REMOVE</button></div></div></div>`;
  }).join("");
  $("#cartSubtotal").textContent=money(subtotal);
  $("#shippingNote").textContent=subtotal>=1999?"Your order qualifies for complimentary shipping.":`Add ${money(1999-subtotal)} more for complimentary shipping.`;
}
function openDrawer(){$("#scrim").classList.add("open");$("#cartDrawer").classList.add("open");}
function closeOverlays(){$("#scrim").classList.remove("open");$("#cartDrawer").classList.remove("open");$("#authModal").classList.remove("open");$("#checkoutModal").classList.remove("open");}
function openAuth(){authMode="login";updateAuthMode();$("#authModal").classList.add("open");}
function updateAuthMode(){
  const register=authMode==="register";
  $("#authTitle").textContent=register?"Create your account.":"Sign in.";
  $("#authSubtitle").textContent=register?"A considered wardrobe starts here.":"Good to have you back.";
  $("#nameField").hidden=!register;$("#nameField input").required=register;
  $("#authSubmit").textContent=register?"CREATE ACCOUNT":"SIGN IN";
  $("#authSwitch").innerHTML=register?'Already a member? <button type="button" id="toggleAuth">Sign in</button>':'New here? <button type="button" id="toggleAuth">Create an account</button>';
  $("#authMessage").textContent="";
  $("#toggleAuth").addEventListener("click",()=>{authMode=register?"login":"register";updateAuthMode();});
}
async function refreshUser(){
  try{const d=await api("/api/auth/me");user=d.user;$("#accountButton").textContent=user?"HI, "+user.name.split(" ")[0].toUpperCase():"ACCOUNT";}
  catch{user=null;}
}
async function checkoutStart(){
  if(!cart.length)return toast("Your bag is empty.");
  if(!user){closeOverlays();openAuth();return toast("Sign in before checkout.");}
  closeOverlays();$("#checkoutModal").classList.add("open");
}
document.addEventListener("click",async e=>{
  const add=e.target.closest("[data-add]");if(add)addToCart(Number(add.dataset.add));
  const wish=e.target.closest("[data-wish]");if(wish){
    const id=Number(wish.dataset.wish);wishlist=wishlist.includes(id)?wishlist.filter(x=>x!==id):[...wishlist,id];
    saveWishlist();renderProducts();toast(wishlist.includes(id)?"Saved to wishlist.":"Removed from wishlist.");
  }
  const qty=e.target.closest("[data-qty]");if(qty)changeQty(Number(qty.dataset.qty),Number(qty.dataset.delta));
  const remove=e.target.closest("[data-remove]");if(remove){cart=cart.filter(x=>x.productId!==Number(remove.dataset.remove));saveCart();renderCart();}
  const close=e.target.closest("[data-close]");if(close)closeOverlays();
  const cat=e.target.closest("[data-category]");if(cat){setCategory(cat.dataset.category);$("#mainNav").classList.remove("open");}
  const filter=e.target.closest("[data-filter]");if(filter)setCategory(filter.dataset.filter);
});
$("#cartItems").addEventListener("change",e=>{
  if(e.target.matches("[data-size]")){const line=cart.find(x=>x.productId===Number(e.target.dataset.size));if(line){line.size=e.target.value;saveCart();}}
});
$("#bagButton").addEventListener("click",()=>{renderCart();openDrawer();});
$("#scrim").addEventListener("click",closeOverlays);
$("#checkoutButton").addEventListener("click",checkoutStart);
$("#accountButton").addEventListener("click",async()=>{
  if(user){if(confirm("Sign out of VÉNORA?")){await api("/api/auth/logout",{method:"POST"});user=null;$("#accountButton").textContent="ACCOUNT";toast("Signed out.");}}
  else openAuth();
});
$("#authForm").addEventListener("submit",async e=>{
  e.preventDefault();const f=new FormData(e.currentTarget);const payload=Object.fromEntries(f.entries());
  try{
    const result=await api(authMode==="register"?"/api/auth/register":"/api/auth/login",{method:"POST",body:JSON.stringify(payload)});
    user=result.user;$("#accountButton").textContent="HI, "+user.name.split(" ")[0].toUpperCase();closeOverlays();toast("Welcome to VÉNORA.");e.currentTarget.reset();
  }catch(err){$("#authMessage").textContent=err.message;}
});
$("#checkoutForm").addEventListener("submit",async e=>{
  e.preventDefault();const f=new FormData(e.currentTarget);const payload=Object.fromEntries(f.entries());
  payload.items=cart.map(x=>({productId:x.productId,quantity:x.quantity,size:x.size}));
  try{
    const result=await api("/api/orders",{method:"POST",body:JSON.stringify(payload)});
    cart=[];saveCart();renderCart();closeOverlays();e.currentTarget.reset();
    toast(`Demo order #${result.orderId} placed · ${money(result.total)}. No payment collected.`);
    await loadProducts();
  }catch(err){$("#checkoutMessage").textContent=err.message;}
});
$("#searchInput").addEventListener("input",()=>{clearTimeout(window.searchDelay);window.searchDelay=setTimeout(loadProducts,250);});
$("#sortSelect").addEventListener("change",loadProducts);
$("#searchToggle").addEventListener("click",()=>{$("#searchInput").focus();$("#shop").scrollIntoView({behavior:"smooth"});});
$("#menuToggle").addEventListener("click",()=>$("#mainNav").classList.toggle("open"));
$("#year").textContent=new Date().getFullYear();
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeOverlays();});
(async()=>{await refreshUser();await loadProducts();renderCart();})();
