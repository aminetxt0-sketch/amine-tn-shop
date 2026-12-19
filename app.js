const defaultProducts = [
  { id: 1, name: "قميص كلاسيكي أسود", category: "قمصان", price: 249, stock: 12, sizes: ["M", "L", "XL"], description: "قميص أنيق بقصة مريحة، مناسب للإطلالات اليومية والمناسبات.", image: "shirt.svg" },
  { id: 2, name: "جاكيت ستايل يومي", category: "سترات", price: 499, stock: 6, sizes: ["M", "L", "XL"], description: "قطعة عملية تضيف لمسة مميزة لإطلالتك في الأيام الباردة.", image: "jacket.svg" },
  { id: 3, name: "تيشيرت رجالي بيج", category: "تيشيرتات", price: 179, stock: 18, sizes: ["S", "M", "L", "XL"], description: "تيشيرت مريح وسهل التنسيق مع ملابسك اليومية.", image: "tshirt.svg" },
  { id: 4, name: "بنطلون واسع كحلي", category: "بنطلونات", price: 299, stock: 9, sizes: ["M", "L", "XL"], description: "بنطلون بقصة مريحة ولون كلاسيكي سهل التنسيق.", image: "pants.svg" }
];
const storageKeys = {
  products: "amine-products-v2",
  cart: "amine-cart-v2",
  orders: "amine-orders-v2",
  settings: "amine-settings-v1"
};
const defaultSettings = { whatsapp: "212621737112", delivery: 35, social: "" };
const readStorage = (key, fallback) => {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
};
let products = readStorage(storageKeys.products, readStorage("amine-products", defaultProducts))
  .map(product => ({
    ...product,
    stock: Number.isFinite(Number(product.stock)) ? Number(product.stock) : 10,
    sizes: Array.isArray(product.sizes) ? product.sizes : [],
    description: product.description || ""
  }));
let cart = readStorage(storageKeys.cart, readStorage("amine-cart", []))
  .map(item => ({ ...item, id: Number(item.id), qty: Number(item.qty) || 1, size: item.size || "" }));
let settings = { ...defaultSettings, ...readStorage(storageKeys.settings, {}) };
let activeCategory = "الكل";
let activeProductId = null;
let toastTimer;
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const money = value => `${Number(value || 0).toLocaleString("fr-MA")} د.م.`;

function persist(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    toast("تعذر حفظ البيانات. جرّب صورة أصغر أو احذف بعض المنتجات.");
    console.error("Could not save storefront data", error);
    return false;
  }
}

function toast(message) {
  const element = $("#toast");
  element.textContent = message;
  element.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.remove("show"), 2800);
}

function safeText(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function imageFor(product) {
  return product.image || "shirt.svg";
}

function httpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
}

function visibleProducts() {
  const query = $("#searchInput").value.trim().toLocaleLowerCase();
  let list = products.filter(product => {
    const matchesCategory = activeCategory === "الكل" || product.category === activeCategory;
    const matchesQuery = `${product.name} ${product.category} ${product.description || ""}`.toLocaleLowerCase().includes(query);
    return matchesCategory && matchesQuery;
  });
  const sort = $("#sortSelect").value;
  if (sort === "price-low") list = list.sort((a, b) => a.price - b.price);
  if (sort === "price-high") list = list.sort((a, b) => b.price - a.price);
  if (sort === "name") list = list.sort((a, b) => a.name.localeCompare(b.name, "ar"));
  return list;
}

function renderCategories() {
  const categories = ["الكل", ...new Set(products.map(product => product.category).filter(Boolean))];
  if (!categories.includes(activeCategory)) activeCategory = "الكل";
  $("#categoryList").innerHTML = categories.map(category =>
    `<button type="button" class="category-chip ${category === activeCategory ? "active" : ""}" data-category="${safeText(category)}">${safeText(category)}</button>`
  ).join("");
}

function renderProducts() {
  renderCategories();
  const list = visibleProducts();
  $("#productCount").textContent = `${list.length} ${list.length === 1 ? "منتج" : "منتجات"}`;
  $("#emptyProducts").hidden = list.length > 0;
  $("#productGrid").innerHTML = list.map(product => {
    const outOfStock = Number(product.stock) <= 0;
    return `<article class="product-card">
      <button class="product-open" type="button" data-detail="${product.id}" aria-label="تفاصيل ${safeText(product.name)}">
        <span class="product-image"><img src="${safeText(imageFor(product))}" alt="${safeText(product.name)}" loading="lazy">${outOfStock ? '<span class="stock-badge">نفد مؤقتًا</span>' : '<span class="quick-view">عرض التفاصيل ↗</span>'}</span>
        <span class="product-info"><span><strong>${safeText(product.name)}</strong><small>${safeText(product.category)}</small></span><b class="product-price">${money(product.price)}</b></span>
      </button>
      <button class="add-btn" type="button" data-detail="${product.id}" ${outOfStock ? "disabled" : ""} aria-label="اختر مقاس ${safeText(product.name)}">${outOfStock ? "—" : "+"}</button>
    </article>`;
  }).join("");
}

function cartProductCount() {
  return cart.reduce((total, item) => total + item.qty, 0);
}

function cartLines() {
  return cart.map(item => {
    const product = products.find(entry => entry.id === item.id);
    return product ? { ...item, product } : null;
  }).filter(Boolean);
}

function subtotal() {
  return cartLines().reduce((sum, item) => sum + item.product.price * item.qty, 0);
}

function renderCart() {
  cart = cartLines().map(({ product, ...item }) => item);
  $("#cartCount").textContent = cartProductCount();
  const lines = cartLines();
  $("#cartItems").innerHTML = lines.length ? lines.map(({ product, qty, size }) =>
    `<article class="cart-item">
      <img src="${safeText(imageFor(product))}" alt="">
      <div class="cart-item-details"><strong>${safeText(product.name)}</strong><small>${size ? `المقاس: ${safeText(size)}` : "مقاس واحد"} · ${money(product.price)}</small>
        <div class="quantity-control"><button type="button" data-qty="${product.id}" data-size="${safeText(size || "")}" data-delta="-1" aria-label="إنقاص الكمية">−</button><span>${qty}</span><button type="button" data-qty="${product.id}" data-size="${safeText(size || "")}" data-delta="1" aria-label="زيادة الكمية" ${qty >= product.stock ? "disabled" : ""}>+</button></div>
      </div>
      <button class="remove-item" type="button" data-remove="${product.id}" data-size="${safeText(size || "")}" aria-label="حذف المنتج">×</button>
    </article>`
  ).join("") : '<div class="cart-empty"><span>✳</span><strong>السلة فارغة</strong><p>اكتشف المجموعة وأضف المنتجات التي أعجبتك.</p><a class="text-link" href="#products" data-close="cart">تسوق الآن ←</a></div>';
  const delivery = lines.length ? Number(settings.delivery) || 0 : 0;
  $("#cartSummary").innerHTML = `<div><span>المجموع الفرعي</span><b>${money(subtotal())}</b></div><div><span>التوصيل</span><b>${lines.length ? money(delivery) : money(0)}</b></div><div class="summary-total"><strong>الإجمالي</strong><strong>${money(subtotal() + delivery)}</strong></div>`;
  $("#checkoutBtn").disabled = !lines.length;
  persist(storageKeys.cart, cart);
}

function showCart() {
  $("#cartDrawer").classList.add("open");
  $("#drawerOverlay").classList.add("visible");
  $("#cartDrawer").setAttribute("aria-hidden", "false");
  document.body.classList.add("drawer-open");
}

function closeCart() {
  $("#cartDrawer").classList.remove("open");
  $("#drawerOverlay").classList.remove("visible");
  $("#cartDrawer").setAttribute("aria-hidden", "true");
  document.body.classList.remove("drawer-open");
}

function addToCart(product, size, quantity = 1) {
  const existing = cart.find(item => item.id === product.id && item.size === size);
  const requested = (existing?.qty || 0) + quantity;
  if (requested > Number(product.stock)) {
    toast("الكمية المطلوبة غير متوفرة في المخزون.");
    return;
  }
  if (existing) existing.qty = requested;
  else cart.push({ id: product.id, size, qty: quantity });
  renderCart();
  toast("تضاف المنتج للسلة");
}

function openProduct(id) {
  const product = products.find(entry => entry.id === Number(id));
  if (!product) return;
  activeProductId = product.id;
  const sizes = product.sizes || [];
  $("#productDetail").innerHTML = `<div class="detail-layout">
    <div class="detail-image"><img src="${safeText(imageFor(product))}" alt="${safeText(product.name)}"></div>
    <div class="detail-copy"><span class="eyebrow">${safeText(product.category)}</span><h2>${safeText(product.name)}</h2><strong class="detail-price">${money(product.price)}</strong>
      <p>${safeText(product.description || "قطعة مختارة من Amine TN Shop.")}</p>
      ${sizes.length ? `<fieldset class="size-picker"><legend>اختر المقاس</legend><div>${sizes.map((size, index) => `<label><input type="radio" name="size" value="${safeText(size)}" ${index === 0 ? "checked" : ""}><span>${safeText(size)}</span></label>`).join("")}</div></fieldset>` : '<p class="one-size">مقاس واحد</p>'}
      <p class="detail-stock">${Number(product.stock) > 0 ? `متوفر · ${Number(product.stock)} قطعة` : "نفد مؤقتًا"}</p>
      <button id="detailAddBtn" class="button button-dark button-wide" type="button" ${Number(product.stock) <= 0 ? "disabled" : ""}>أضف للسلة <span>＋</span></button>
      <small class="detail-note">الدفع عند الاستلام · التوصيل لجميع مدن المغرب</small>
    </div>
  </div>`;
  $("#productModal").showModal();
}

function renderAdminProducts() {
  $("#adminProductList").innerHTML = products.length ? `<h3>المنتجات الحالية <span>${products.length}</span></h3>` + products.map(product =>
    `<article class="admin-product">
      <img src="${safeText(imageFor(product))}" alt="">
      <div><strong>${safeText(product.name)}</strong><small>${safeText(product.category)} · ${money(product.price)} · المخزون: ${Number(product.stock) || 0}</small></div>
      <button type="button" data-edit="${product.id}">تعديل</button><button type="button" data-delete="${product.id}" aria-label="حذف ${safeText(product.name)}">×</button>
    </article>`
  ).join("") : '<p class="empty-admin">مازال ما ضفتي حتى منتج.</p>';
}

function renderAdminOrders() {
  const orders = readStorage(storageKeys.orders, []);
  $("#adminOrderList").innerHTML = orders.length ? `<h3>الطلبات المحفوظة في هذا المتصفح (${orders.length})</h3>` + [...orders].reverse().map(order =>
    `<article class="admin-order"><div><strong>${safeText(order.name)}</strong><small>${safeText(order.city)} · ${safeText(order.phone)} · ${new Date(order.date).toLocaleDateString("ar-MA")}</small></div><b>${money(order.total)}</b><details><summary>تفاصيل الطلب</summary><p>${safeText(order.items.map(item => `${item.name}${item.size ? ` (${item.size})` : ""} × ${item.qty}`).join("، "))}</p><p>${safeText(order.address)}</p></details></article>`
  ).join("") : '<p class="empty-admin">ما كاين حتى طلب محفوظ على هذا الجهاز.</p>';
}

function openAdmin(tab = "products") {
  renderAdminProducts();
  renderAdminOrders();
  const form = $("#settingsForm");
  form.elements.whatsapp.value = settings.whatsapp || "";
  form.elements.delivery.value = settings.delivery ?? 35;
  form.elements.social.value = settings.social || "";
  changeAdminTab(tab);
  $("#adminModal").showModal();
}

function changeAdminTab(tab) {
  $$(".tab").forEach(button => button.classList.toggle("active", button.dataset.tab === tab));
  $$(".admin-panel").forEach(panel => panel.classList.toggle("active", panel.id === `admin${tab[0].toUpperCase()}${tab.slice(1)}`));
}

function resetProductForm() {
  const form = $("#productForm");
  form.reset();
  form.elements.id.value = "";
  form.elements.stock.value = "10";
  $("#productFormTitle").textContent = "إضافة منتج";
  $("#cancelEditBtn").hidden = true;
}

function saveOrder(order) {
  const orders = readStorage(storageKeys.orders, []);
  orders.push(order);
  return persist(storageKeys.orders, orders);
}

function normalizeMoroccanPhone(phone) {
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) digits = `212${digits.slice(1)}`;
  if (/^212[5-7]\d{8}$/.test(digits)) return digits;
  return "";
}

function compressImage(file) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) return reject(new Error("اختار ملف صورة."));
    if (file.size > 8 * 1024 * 1024) return reject(new Error("حجم الصورة كبير. الحد الأقصى 8 ميغابايت."));
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("ما قدرناش نقراو الصورة."));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error("الصورة غير صالحة."));
      image.onload = () => {
        const scale = Math.min(1, 900 / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.78));
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function downloadBackup() {
  const backup = {
    exportedAt: new Date().toISOString(),
    products,
    settings,
    orders: readStorage(storageKeys.orders, [])
  };
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));
  link.download = "amine-tn-shop-backup.json";
  link.click();
  URL.revokeObjectURL(link.href);
}

document.addEventListener("click", event => {
  const category = event.target.closest("[data-category]");
  if (category) {
    activeCategory = category.dataset.category;
    renderProducts();
  }
  const detail = event.target.closest("[data-detail]");
  if (detail) openProduct(detail.dataset.detail);
  const remove = event.target.closest("[data-remove]");
  if (remove) {
    cart = cart.filter(item => !(item.id === Number(remove.dataset.remove) && item.size === remove.dataset.size));
    renderCart();
  }
  const quantity = event.target.closest("[data-qty]");
  if (quantity) {
    const item = cart.find(entry => entry.id === Number(quantity.dataset.qty) && entry.size === quantity.dataset.size);
    const product = products.find(entry => entry.id === Number(quantity.dataset.qty));
    if (item && product) {
      const next = item.qty + Number(quantity.dataset.delta);
      if (next <= 0) cart = cart.filter(entry => entry !== item);
      else if (next <= Number(product.stock)) item.qty = next;
      else return toast("وصلت للكمية المتوفرة.");
      renderCart();
    }
  }
  const edit = event.target.closest("[data-edit]");
  if (edit) {
    const product = products.find(entry => entry.id === Number(edit.dataset.edit));
    if (!product) return;
    const form = $("#productForm");
    form.elements.id.value = product.id;
    form.elements.name.value = product.name;
    form.elements.price.value = product.price;
    form.elements.stock.value = product.stock;
    form.elements.category.value = product.category;
    form.elements.sizes.value = (product.sizes || []).join(", ");
    form.elements.description.value = product.description || "";
    form.elements.imageUrl.value = product.image?.startsWith("data:") ? "" : product.image || "";
    form.elements.imageFile.value = "";
    $("#productFormTitle").textContent = "تعديل المنتج";
    $("#cancelEditBtn").hidden = false;
    form.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  const removeProduct = event.target.closest("[data-delete]");
  if (removeProduct) {
    const product = products.find(entry => entry.id === Number(removeProduct.dataset.delete));
    if (!product || !confirm(`حذف "${product.name}" من المتجر؟`)) return;
    products = products.filter(entry => entry.id !== product.id);
    cart = cart.filter(item => item.id !== product.id);
    persist(storageKeys.products, products);
    renderProducts();
    renderCart();
    renderAdminProducts();
    toast("تحذف المنتج.");
  }
  const close = event.target.closest("[data-close]");
  if (close) {
    const target = close.dataset.close;
    if (target === "cart") closeCart();
    if (target === "product") $("#productModal").close();
    if (target === "checkout") $("#checkoutModal").close();
    if (target === "admin") $("#adminModal").close();
    if (target === "info") $("#infoModal").close();
  }
  if (event.target.id === "drawerOverlay") closeCart();
});

$("#cartBtn").addEventListener("click", showCart);
$("#adminBtn").addEventListener("click", () => openAdmin());
$("#drawerOverlay").addEventListener("click", closeCart);
$("#searchInput").addEventListener("input", renderProducts);
$("#sortSelect").addEventListener("change", renderProducts);
$("#checkoutBtn").addEventListener("click", () => {
  if (!cart.length) return;
  closeCart();
  const delivery = Number(settings.delivery) || 0;
  $("#checkoutTotals").innerHTML = `<span>المنتجات: ${money(subtotal())}</span><span>التوصيل: ${money(delivery)}</span><strong>الإجمالي: ${money(subtotal() + delivery)}</strong>`;
  $("#checkoutModal").showModal();
});

$("#productDetail").addEventListener("click", event => {
  if (!event.target.closest("#detailAddBtn")) return;
  const product = products.find(entry => entry.id === activeProductId);
  if (!product) return;
  const size = $('input[name="size"]:checked', $("#productDetail"))?.value || "";
  addToCart(product, size);
  $("#productModal").close();
  showCart();
});

$("#checkoutForm").addEventListener("submit", event => {
  event.preventDefault();
  if (!settings.whatsapp) {
    $("#checkoutModal").close();
    openAdmin("settings");
    toast("أضف رقم واتساب المتجر في الإعدادات قبل استقبال الطلبات.");
    return;
  }
  const formData = new FormData(event.currentTarget);
  const phone = normalizeMoroccanPhone(String(formData.get("phone") || ""));
  if (!phone) {
    toast("أدخل رقم هاتف مغربي صحيح.");
    return;
  }
  const items = cartLines().map(({ product, qty, size }) => ({
    id: product.id, name: product.name, price: product.price, qty, size
  }));
  const delivery = Number(settings.delivery) || 0;
  const order = {
    reference: `AT${Date.now().toString().slice(-8)}`,
    name: String(formData.get("name")).trim(),
    phone,
    city: String(formData.get("city")),
    address: String(formData.get("address")).trim(),
    items,
    subtotal: subtotal(),
    delivery,
    total: subtotal() + delivery,
    date: new Date().toISOString()
  };
  const lines = [
    `طلب جديد من Amine TN Shop (${order.reference})`,
    `الاسم: ${order.name}`,
    `الهاتف: ${order.phone}`,
    `المدينة: ${order.city}`,
    `العنوان: ${order.address}`,
    "المنتجات:",
    ...items.map(item => `- ${item.name}${item.size ? `، المقاس ${item.size}` : ""} × ${item.qty} = ${money(item.price * item.qty)}`),
    `المجموع: ${money(order.subtotal)}`,
    `التوصيل: ${money(order.delivery)}`,
    `الإجمالي عند الاستلام: ${money(order.total)}`
  ];
  const message = encodeURIComponent(lines.join("\n"));
  const waLink = `https://wa.me/${settings.whatsapp}?text=${message}`;
  window.open(waLink, "_blank", "noopener,noreferrer");
  saveOrder(order);
  products = products.map(product => {
    const purchased = items.filter(item => item.id === product.id).reduce((sum, item) => sum + item.qty, 0);
    return purchased ? { ...product, stock: Math.max(0, Number(product.stock) - purchased) } : product;
  });
  persist(storageKeys.products, products);
  cart = [];
  persist(storageKeys.cart, cart);
  renderProducts();
  renderCart();
  renderAdminOrders();
  $("#checkoutModal").close();
  event.currentTarget.reset();
  toast("تفتحات رسالة الطلب في واتساب. أرسلها لتأكيد الطلب.");
});

$("#productForm").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  const existing = products.find(product => product.id === Number(data.get("id")));
  const file = form.elements.imageFile.files[0];
  let image = file ? await compressImage(file).catch(error => {
    toast(error.message);
    return null;
  }) : null;
  if (file && !image) return;
  if (!image) image = String(data.get("imageUrl") || "").trim() || (existing ? existing.image : "shirt.svg");
  const product = {
    id: existing?.id || Date.now(),
    name: String(data.get("name")).trim(),
    price: Number(data.get("price")),
    stock: Number(data.get("stock")),
    category: String(data.get("category")).trim(),
    sizes: String(data.get("sizes")).split(",").map(size => size.trim()).filter(Boolean),
    description: String(data.get("description")).trim(),
    image
  };
  if (existing) products = products.map(entry => entry.id === existing.id ? product : entry);
  else products.push(product);
  if (!persist(storageKeys.products, products)) return;
  renderProducts();
  renderAdminProducts();
  resetProductForm();
  toast(existing ? "تحدّث المنتج." : "تضاف المنتج للمتجر.");
});

$("#cancelEditBtn").addEventListener("click", resetProductForm);
$("#settingsForm").addEventListener("submit", event => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const whatsapp = String(data.get("whatsapp") || "").replace(/\D/g, "");
  if (whatsapp && !normalizeMoroccanPhone(whatsapp)) return toast("أدخل رقم واتساب بصيغة مغربية، مثل 2126XXXXXXXX.");
  const socialInput = String(data.get("social") || "").trim();
  const social = socialInput ? httpUrl(socialInput) : "";
  if (socialInput && !social) return toast("رابط التواصل يجب أن يبدأ بـ https:// أو http://");
  settings = {
    whatsapp,
    delivery: Math.max(0, Number(data.get("delivery")) || 0),
    social
  };
  if (!persist(storageKeys.settings, settings)) return;
  $("#whatsappLink").href = whatsapp ? `https://wa.me/${whatsapp}` : "#contact";
  $("#socialLink").href = settings.social || "#contact";
  renderCart();
  toast("تحفظات الإعدادات.");
});

$("#exportBtn").addEventListener("click", downloadBackup);
$("#clearOrdersBtn").addEventListener("click", () => {
  if (!confirm("متأكد بغيتي تحذف الطلبات المحفوظة فهاد المتصفح؟")) return;
  persist(storageKeys.orders, []);
  renderAdminOrders();
  toast("تحذف سجل الطلبات.");
});
$("#privacyBtn").addEventListener("click", () => $("#infoModal").showModal());
$$(".tab").forEach(button => button.addEventListener("click", () => changeAdminTab(button.dataset.tab)));
["productModal", "checkoutModal", "adminModal", "infoModal"].forEach(id => {
  const dialog = $(`#${id}`);
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });
});

$("#year").textContent = new Date().getFullYear();
$("#whatsappLink").href = settings.whatsapp ? `https://wa.me/${settings.whatsapp}` : "#contact";
$("#socialLink").href = httpUrl(settings.social) || "#contact";
const hero = $(".hero");
const heroVisual = $(".hero-visual");
hero.addEventListener("pointermove", event => {
  if (event.pointerType === "touch" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const bounds = hero.getBoundingClientRect();
  const x = (event.clientX - bounds.left) / bounds.width - 0.5;
  const y = (event.clientY - bounds.top) / bounds.height - 0.5;
  heroVisual.style.transform = `rotateY(${x * 4}deg) rotateX(${y * -3}deg)`;
});
hero.addEventListener("pointerleave", () => { heroVisual.style.transform = ""; });
renderProducts();
renderCart();
