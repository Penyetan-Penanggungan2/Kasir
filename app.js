// Data kunci localStorage
const KEY_MENU = "penyetan_menu_v1";
const KEY_TRX = "penyetan_trx_v1";
const KEY_SETTINGS = "penyetan_settings_v1";

const ALLOWED_CHANNELS = ["Offline", "Pesanan", "GoFood", "GrabFood"];

const DEFAULT_MENU = [
  { id: 1, nama: "Ayam Penyet", kategori: "Lauk", harga: 15000 },
  { id: 2, nama: "Lele Penyet", kategori: "Lauk", harga: 13000 },
  { id: 3, nama: "Tempe Tahu Penyet", kategori: "Lauk", harga: 10000 },
  { id: 4, nama: "Paket Ayam + Nasi + Es Teh", kategori: "Paket", harga: 20000 },
  { id: 5, nama: "Nasi Putih", kategori: "Tambahan", harga: 4000 },
  { id: 6, nama: "Sambal Ekstra", kategori: "Tambahan", harga: 3000 },
  { id: 7, nama: "Es Teh Manis", kategori: "Minuman", harga: 4000 },
  { id: 8, nama: "Es Jeruk", kategori: "Minuman", harga: 5000 }
];

const DEFAULT_SETTINGS = {
  namaWarung: "Penyetan Penanggungan 2",
  alamat: "Jl. Contoh No. 12 | WA: 0812-3456-7890",
  footer: "Terima kasih, monggo mampir lagi!"
};

function safeParse(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

let menus = Array.isArray(safeParse(KEY_MENU, null))
  ? safeParse(KEY_MENU, DEFAULT_MENU).map(({ stok, ...rest }) => rest)
  : DEFAULT_MENU.map((m) => ({ ...m }));
let transactions = Array.isArray(safeParse(KEY_TRX, null))
  ? safeParse(KEY_TRX, [])
  : [];
let settings = { ...DEFAULT_SETTINGS, ...(safeParse(KEY_SETTINGS, {}) || {}) };
let cart = [];
let lastPrintedTrx = null;
let activeKategori = "Semua";
let selectedTipe = "Makan di Tempat";
let rekapMode = "harian";
let activeRekapChannel = "Semua";

const rupiah = (n) => "Rp " + Number(n || 0).toLocaleString("id-ID");

const getTodayStr = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const getThisMonthStr = () => getTodayStr().slice(0, 7);

function getChannelGroup(tipe) {
  if (tipe === "GoFood") return "GoFood";
  if (tipe === "GrabFood") return "GrabFood";
  if (tipe === "Pesanan") return "Pesanan";
  return "Offline";
}

function normalizeChannel(trx) {
  const candidate = trx.channel || getChannelGroup(trx.tipe || "Makan di Tempat");
  return ALLOWED_CHANNELS.includes(candidate) ? candidate : "Offline";
}

function saveData() {
  localStorage.setItem(KEY_MENU, JSON.stringify(menus));
  localStorage.setItem(KEY_TRX, JSON.stringify(transactions));
  localStorage.setItem(KEY_SETTINGS, JSON.stringify(settings));
}

function init() {
  document.getElementById("header-tanggal").textContent = new Date().toLocaleDateString("id-ID", {
    weekday: "long", day: "numeric", month: "long", year: "numeric"
  });
  document.getElementById("rekap-tanggal").value = getTodayStr();
  document.getElementById("rekap-bulan").value = getThisMonthStr();

  applySettingsUI();
  bindEvents();
  bindBackupRestoreEvents();
  renderMenuKasir();
  renderCart();
  renderMenuTable();
  renderRekap();
}

function applySettingsUI() {
  document.getElementById("header-nama-warung").textContent = settings.namaWarung;
  document.getElementById("set-nama").value = settings.namaWarung;
  document.getElementById("set-alamat").value = settings.alamat;
  document.getElementById("set-footer").value = settings.footer;
}

function bindEvents() {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById("tab-" + btn.dataset.tab).classList.add("active");
    });
  });

  document.querySelectorAll("#kategori-filter .filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#kategori-filter .filter-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activeKategori = btn.dataset.kat;
      renderMenuKasir();
    });
  });

  document.querySelectorAll("#tipe-pesanan-group .tipe-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#tipe-pesanan-group .tipe-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      selectedTipe = btn.dataset.tipe;
    });
  });

  const inputBayar = document.getElementById("input-bayar");
  inputBayar.addEventListener("input", updateKembalian);

  document.querySelectorAll(".cash-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const total = getCartTotal();
      inputBayar.value = btn.dataset.action === "pas" ? total : btn.dataset.val;
      updateKembalian();
    });
  });

  document.getElementById("btn-kosongkan").addEventListener("click", () => {
    cart = [];
    document.getElementById("input-bayar").value = "";
    document.getElementById("input-catatan").value = "";
    renderCart();
  });

  document.getElementById("btn-bayar").addEventListener("click", prosesTransaksi);

  document.getElementById("form-menu").addEventListener("submit", simpanMenu);
  document.getElementById("btn-batal-edit").addEventListener("click", resetFormMenu);

  document.getElementById("rekap-trx-tbody").addEventListener("click", (e) => {
    const delBtn = e.target.closest("[data-delete-trx-id]");
    if (delBtn) {
      hapusSatuTransaksi(delBtn.dataset.deleteTrxId);
      return;
    }
    const printBtn = e.target.closest("[data-trx-id]");
    if (printBtn) {
      cetakUlang(printBtn.dataset.trxId);
    }
  });

  document.querySelectorAll(".mode-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".mode-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      rekapMode = btn.dataset.mode;
      document.getElementById("rekap-tanggal").classList.toggle("hidden", rekapMode !== "harian");
      document.getElementById("rekap-bulan").classList.toggle("hidden", rekapMode !== "bulanan");
      renderRekap();
    });
  });

  document.querySelectorAll("#rekap-channel-filter .filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#rekap-channel-filter .filter-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activeRekapChannel = btn.dataset.ch;
      renderRekap();
    });
  });

  document.getElementById("rekap-tanggal").addEventListener("change", renderRekap);
  document.getElementById("rekap-bulan").addEventListener("change", renderRekap);
  document.getElementById("btn-salin-wa").addEventListener("click", salinRingkasanWA);
  document.getElementById("btn-export-excel").addEventListener("click", exportExcel);

  document.getElementById("form-pengaturan").addEventListener("submit", (e) => {
    e.preventDefault();
    settings.namaWarung = document.getElementById("set-nama").value.trim() || DEFAULT_SETTINGS.namaWarung;
    settings.alamat = document.getElementById("set-alamat").value.trim();
    settings.footer = document.getElementById("set-footer").value.trim();
    saveData();
    applySettingsUI();
    alert("Pengaturan berhasil disimpan!");
  });

  document.getElementById("btn-reset-data").addEventListener("click", () => {
    if (confirm("Yakin mau hapus semua riwayat transaksi dan kembalikan ke menu contoh?")) {
      menus = DEFAULT_MENU.map((m) => ({ ...m }));
      transactions = [];
      cart = [];
      lastPrintedTrx = null;
      saveData();
      renderMenuKasir();
      renderCart();
      renderMenuTable();
      renderRekap();
      alert("Data sudah di-reset.");
    }
  });

  document.getElementById("btn-hapus-transaksi").addEventListener("click", hapusSemuaTransaksi);

  document.getElementById("btn-tutup-modal").addEventListener("click", () => {
    document.getElementById("modal-struk").classList.add("hidden");
  });
  document.getElementById("btn-cetak-struk").addEventListener("click", () => {
    if (lastPrintedTrx) {
      cetakThermalRawBT(lastPrintedTrx);
    } else {
      window.print();
    }
  });
}

function renderMenuKasir() {
  const grid = document.getElementById("menu-grid");
  const list = activeKategori === "Semua"
    ? menus
    : menus.filter((m) => m.kategori === activeKategori);

  grid.innerHTML = "";
  list.forEach((menu) => {
    const btn = document.createElement("button");
    btn.className = "menu-card";
    btn.innerHTML = `
      <span class="kat-badge">${menu.kategori}</span>
      <div class="menu-name">${menu.nama}</div>
      <div class="menu-price">${rupiah(menu.harga)}</div>
    `;
    btn.addEventListener("click", () => tambahKeCart(menu.id));
    grid.appendChild(btn);
  });
}

function tambahKeCart(menuId) {
  const menu = menus.find((m) => m.id === menuId);
  if (!menu) return;

  const item = cart.find((c) => c.id === menuId);
  if (item) {
    item.qty++;
  } else {
    cart.push({ id: menu.id, nama: menu.nama, harga: menu.harga, qty: 1 });
  }

  renderCart();
}

function ubahQtyCart(menuId, delta) {
  const idx = cart.findIndex((c) => c.id === menuId);
  if (idx === -1) return;

  const newQty = cart[idx].qty + delta;
  if (newQty <= 0) {
    cart.splice(idx, 1);
  } else {
    cart[idx].qty = newQty;
  }

  renderCart();
}

function getCartTotal() {
  return cart.reduce((sum, item) => sum + item.harga * item.qty, 0);
}

function renderCart() {
  const wrap = document.getElementById("cart-items");
  if (cart.length === 0) {
    wrap.innerHTML = `<p class="empty-text">Belum ada pesanan. Pencet menu di sebelah kiri.</p>`;
  } else {
    wrap.innerHTML = cart
      .map((item) => `
        <div class="cart-row">
          <div class="cart-info">
            <strong>${item.nama}</strong>
            <span>${rupiah(item.harga)} x ${item.qty} = ${rupiah(item.harga * item.qty)}</span>
          </div>
          <div class="qty-control">
            <button type="button" class="qty-btn" onclick="ubahQtyCart(${item.id}, -1)">-</button>
            <strong>${item.qty}</strong>
            <button type="button" class="qty-btn" onclick="ubahQtyCart(${item.id}, 1)">+</button>
          </div>
        </div>
      `).join("");
  }

  document.getElementById("cart-total").textContent = rupiah(getCartTotal());
  updateKembalian();
}

function updateKembalian() {
  const total = getCartTotal();
  const bayar = Number(document.getElementById("input-bayar").value) || 0;
  const kembali = bayar - total;
  document.getElementById("cart-kembalian").textContent = kembali >= 0 ? rupiah(kembali) : "Kurang " + rupiah(Math.abs(kembali));
}

function prosesTransaksi() {
  if (cart.length === 0) {
    alert("Belum ada menu yang dipilih.");
    return;
  }

  const total = getCartTotal();
  const bayar = Number(document.getElementById("input-bayar").value) || 0;
  if (bayar < total) {
    alert("Uang yang diterima masih kurang dari total bayar!");
    return;
  }

  const now = new Date();
  const trx = {
    id: "NT" + now.getTime().toString().slice(-6),
    tanggal: getTodayStr(),
    bulan: getThisMonthStr(),
    waktu: now.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
    tipe: selectedTipe,
    channel: getChannelGroup(selectedTipe),
    items: cart.map((c) => ({ ...c })),
    catatan: document.getElementById("input-catatan").value.trim(),
    total,
    bayar,
    kembali: bayar - total
  };

  transactions.unshift(trx);
  cart = [];
  document.getElementById("input-bayar").value = "";
  document.getElementById("input-catatan").value = "";

  saveData();
  renderMenuKasir();
  renderCart();
  renderRekap();
  tampilkanStruk(trx);
  cetakThermalRawBT(trx);
}

function tampilkanStruk(trx) {
  lastPrintedTrx = trx;
  const area = document.getElementById("area-struk");
  const rows = trx.items.map((i) => `
    <div class="struk-row">
      <span>${i.nama} (${i.qty}x)</span>
      <span>${rupiah(i.harga * i.qty)}</span>
    </div>
  `).join("");

  area.innerHTML = `
    <div class="struk-center">
      <strong>${settings.namaWarung}</strong><br/>
      ${settings.alamat}
    </div>
    <div class="struk-line"></div>
    <div class="struk-row"><span>Nota: ${trx.id}</span><span>${trx.tanggal}</span></div>
    <div class="struk-row"><span>Jam: ${trx.waktu}</span><span>${trx.tipe || "Makan di Tempat"}</span></div>
    <div class="struk-line"></div>
    ${rows}
    ${trx.catatan ? `<div class="struk-line"></div><div>Catatan: ${trx.catatan}</div>` : ""}
    <div class="struk-line"></div>
    <div class="struk-row"><strong>TOTAL</strong><strong>${rupiah(trx.total)}</strong></div>
    <div class="struk-row"><span>Bayar</span><span>${rupiah(trx.bayar)}</span></div>
    <div class="struk-row"><span>Kembali</span><span>${rupiah(trx.kembali)}</span></div>
    <div class="struk-line"></div>
    <div class="struk-center">${settings.footer}</div>
  `;

  document.getElementById("modal-struk").classList.remove("hidden");
}

function wrapText(text, maxLen =30) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return[];
  const lines = [];
  let current = "";
  for (const w of words) {
    const next = current ? `${current} ${w}` : w;
    if (next.length <= maxLen) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = w.length > maxLen ? w.slice(0, maxLen) : w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function padLine(left, right, width = 28) {
  const l = String(left || "");
  const r = String(right || "");
  const maxLeft = Math.max(1, width - r.length - 1);
  const trimmedLeft = l.length > maxLeft ? l.slice(0, maxLeft) : l;
  const space = Math.max(1, width - trimmedLeft.length - r.length);
  return trimmedLeft + " ".repeat(space) + r;
}

function buildRawBTReceipt(trx) {
  const sep = "-".repeat(28);
  const itemLines = (trx.items || []).flatMap((i) => {
    const label = `${i.nama} x${i.qty}`;
    const nominal = rupiah(i.harga * i.qty);
    if (label.length + nominal.length + 1 <= 28) {
      return [padLine(label, nominal, 28)];
    }
    return [...wrapText(label, 28), padLine("", nominal, 28).trimStart()];
  });
  const lines = [
    ...wrapText(settings.namaWarung, 28),
    ...wrapText(settings.alamat, 28),
    sep,
    `Nota: ${trx.id}`,
    `Tgl : ${trx.tanggal} ${trx.waktu}`,
    `Tipe: ${trx.tipe || "Makan di Tempat"}`,
    sep,
    ...itemLines,
    ...(trx.catatan ? [sep, ...wrapText(`Catatan: ${trx.catatan}`, 28)] : []),
    sep,
    `TOTAL   : ${rupiah(trx.total)}`,
    `Bayar   : ${rupiah(trx.bayar)}`,
    `Kembali : ${rupiah(trx.kembali)}`,
    sep,
    ...wrapText(settings.footer, 28),
    "\n\n"
  ];
  return lines.join("\n");
}

async function copyTextFallback(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}

  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

async function cetakThermalRawBT(trx) {
  if (!trx) return;
  const text = buildRawBTReceipt(trx);
  const isAndroid = /Android/i.test(navigator.userAgent);

  if (!isAndroid) {
    window.print();
    return;
  }

  const copied = await copyTextFallback(text);

  if (navigator.share) {
    try {
      await navigator.share({
        title: `Struk ${trx.id}`,
        text
      });
      return;
    } catch (err) {
      if (err && err.name === "AbortError") return;
    }
  }

  alert(
    copied
      ? "Menu share tidak muncul. Teks struk sudah disalin—buka aplikasi printer lalu tempel (paste)."
      : "Menu share tidak muncul. Silakan salin manual dari preview struk."
  );
}

function renderMenuTable() {
  const tbody = document.getElementById("stok-tbody");
  tbody.innerHTML = menus.map((m) => `
    <tr>
      <td><strong>${m.nama}</strong></td>
      <td>${m.kategori}</td>
      <td>${rupiah(m.harga)}</td>
      <td>
        <div class="row-actions">
          <button type="button" class="btn-small" onclick="editMenu(${m.id})">Edit</button>
          <button type="button" class="btn-small btn-small-danger" onclick="hapusMenu(${m.id})">Hapus</button>
        </div>
      </td>
    </tr>
  `).join("");
}

function simpanMenu(e) {
  e.preventDefault();
  const id = document.getElementById("menu-id").value;
  const nama = document.getElementById("menu-nama").value.trim();
  const kategori = document.getElementById("menu-kategori").value;
  const harga = Math.max(0, Number(document.getElementById("menu-harga").value) || 0);

  if (id) {
    const m = menus.find((x) => x.id === Number(id));
    if (m) {
      m.nama = nama;
      m.kategori = kategori;
      m.harga = harga;
    }
  } else {
    menus.push({ id: Date.now(), nama, kategori, harga });
  }

  saveData();
  resetFormMenu();
  renderMenuTable();
  renderMenuKasir();
}

function editMenu(id) {
  const m = menus.find((x) => x.id === id);
  if (!m) return;
  document.getElementById("form-menu-title").textContent = "Edit Menu: " + m.nama;
  document.getElementById("menu-id").value = m.id;
  document.getElementById("menu-nama").value = m.nama;
  document.getElementById("menu-kategori").value = m.kategori;
  document.getElementById("menu-harga").value = m.harga;
  document.getElementById("btn-batal-edit").classList.remove("hidden");
  document.getElementById("form-menu").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function resetFormMenu() {
  document.getElementById("form-menu-title").textContent = "Tambah Menu Baru";
  document.getElementById("form-menu").reset();
  document.getElementById("menu-id").value = "";
  document.getElementById("btn-batal-edit").classList.add("hidden");
}

function hapusMenu(id) {
  if (!confirm("Hapus menu ini?")) return;
  menus = menus.filter((m) => m.id !== id);
  cart = cart.filter((c) => c.id !== id);
  saveData();
  renderMenuTable();
  renderMenuKasir();
  renderCart();
}

function getPeriodTrx() {
  if (rekapMode === "harian") {
    const tgl = document.getElementById("rekap-tanggal").value;
    return transactions.filter((t) => t.tanggal === tgl);
  }
  const bln = document.getElementById("rekap-bulan").value;
  return transactions.filter((t) => (t.bulan || (t.tanggal || "").slice(0, 7)) === bln);
}

function renderRekap() {
  const periodTrx = getPeriodTrx();

  const stats = {
    Offline: { omzet: 0, trx: 0 },
    Pesanan: { omzet: 0, trx: 0 },
    GoFood: { omzet: 0, trx: 0 },
    GrabFood: { omzet: 0, trx: 0 }
  };

  periodTrx.forEach((t) => {
    const ch = normalizeChannel(t);
    stats[ch].omzet += Number(t.total || 0);
    stats[ch].trx += 1;
  });

  document.getElementById("ch-offline").textContent = rupiah(stats.Offline.omzet);
  document.getElementById("ch-offline-trx").textContent = `${stats.Offline.trx} transaksi`;
  document.getElementById("ch-pesanan").textContent = rupiah(stats.Pesanan.omzet);
  document.getElementById("ch-pesanan-trx").textContent = `${stats.Pesanan.trx} transaksi`;
  document.getElementById("ch-gofood").textContent = rupiah(stats.GoFood.omzet);
  document.getElementById("ch-gofood-trx").textContent = `${stats.GoFood.trx} transaksi`;
  document.getElementById("ch-grabfood").textContent = rupiah(stats.GrabFood.omzet);
  document.getElementById("ch-grabfood-trx").textContent = `${stats.GrabFood.trx} transaksi`;

  const totalOmzet = periodTrx.reduce((s, t) => s + Number(t.total || 0), 0);
  const totalItem = periodTrx.reduce((s, t) => s + (t.items || []).reduce((a, i) => a + Number(i.qty || 0), 0), 0);
  document.getElementById("kpi-omzet").textContent = rupiah(totalOmzet);
  document.getElementById("kpi-transaksi").textContent = periodTrx.length;
  document.getElementById("kpi-item").textContent = totalItem;

  const filtered = activeRekapChannel === "Semua"
    ? periodTrx
    : periodTrx.filter((t) => normalizeChannel(t) === activeRekapChannel);

  const mapMenu = {};
  filtered.forEach((t) => {
    (t.items || []).forEach((i) => {
      if (!mapMenu[i.nama]) mapMenu[i.nama] = { qty: 0, total: 0 };
      mapMenu[i.nama].qty += Number(i.qty || 0);
      mapMenu[i.nama].total += Number(i.harga || 0) * Number(i.qty || 0);
    });
  });

  const menuTbody = document.getElementById("rekap-menu-tbody");
  const entries = Object.entries(mapMenu);
  menuTbody.innerHTML = entries.length === 0
    ? `<tr><td colspan="3">Belum ada penjualan pada filter ini.</td></tr>`
    : entries.map(([nama, d]) => `
        <tr>
          <td>${nama}</td>
          <td>${d.qty}</td>
          <td>${rupiah(d.total)}</td>
        </tr>
      `).join("");

  const trxTbody = document.getElementById("rekap-trx-tbody");
  trxTbody.innerHTML = filtered.length === 0
    ? `<tr><td colspan="6">Belum ada transaksi.</td></tr>`
    : filtered.map((t) => `
        <tr>
          <td>${t.tanggal || "-"} ${t.waktu || ""}</td>
          <td>${t.id || "-"}</td>
          <td>${t.tipe || "Makan di Tempat"}</td>
          <td>${(t.items || []).map((i) => `${i.nama} (${i.qty})`).join(", ")}</td>
          <td><strong>${rupiah(t.total)}</strong></td>
          <td>
            <div class="row-actions">
              <button type="button" class="btn-small" data-trx-id="${t.id}">Struk</button>
              <button type="button" class="btn-small btn-small-danger" data-delete-trx-id="${t.id}">Hapus</button>
            </div>
          </td>
        </tr>
      `).join("");
}

function hapusSatuTransaksi(id) {
  const trx = transactions.find((t) => t.id === id);
  if (!trx) return;
  if (!confirm(`Hapus transaksi ${trx.id} (${rupiah(trx.total)}) dari rekapan?`)) return;

  transactions = transactions.filter((t) => t.id !== id);
  if (lastPrintedTrx && lastPrintedTrx.id === id) {
    lastPrintedTrx = null;
    document.getElementById("modal-struk").classList.add("hidden");
  }
  localStorage.setItem(KEY_TRX, JSON.stringify(transactions));
  renderRekap();
}

function hapusSemuaTransaksi() {
  if (!confirm("Hapus semua riwayat transaksi? Daftar menu dan harga tetap aman.")) return;
  transactions = [];
  lastPrintedTrx = null;
  localStorage.setItem(KEY_TRX, JSON.stringify(transactions));
  renderRekap();
  alert("Riwayat transaksi sudah dihapus.");
}

function cetakUlang(id) {
  const trx = transactions.find((t) => t.id === id);
  if (trx) tampilkanStruk(trx);
}

function exportExcel() {
  const periodTrx = getPeriodTrx();
  if (periodTrx.length === 0) {
    alert("Belum ada data transaksi untuk di-export pada periode ini.");
    return;
  }

  const label = rekapMode === "harian"
    ? document.getElementById("rekap-tanggal").value
    : document.getElementById("rekap-bulan").value;

  const header = ["Tanggal", "Jam", "No Nota", "Jenis Pesanan", "Channel", "Detail Menu", "Catatan", "Total", "Bayar", "Kembalian"];
  const rows = periodTrx.map((t) => {
    const ch = normalizeChannel(t);
    const detail = (t.items || []).map((i) => `${i.nama} (${i.qty}x)`).join(" | ");
    return [
      t.tanggal || "",
      t.waktu || "",
      t.id || "",
      t.tipe || "Makan di Tempat",
      ch,
      detail,
      t.catatan || "",
      t.total || 0,
      t.bayar || 0,
      t.kembali || 0
    ].map((val) => `"${String(val).replace(/"/g, '""')}"`).join(";");
  });

  const csvContent = "\uFEFF" + header.join(";") + "\n" + rows.join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = `Rekap_Penyetan_${label}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function salinRingkasanWA() {
  const periodTrx = getPeriodTrx();
  const label = rekapMode === "harian"
    ? "Tanggal " + document.getElementById("rekap-tanggal").value
    : "Bulan " + document.getElementById("rekap-bulan").value;

  const sumBy = (ch) => periodTrx
    .filter((t) => normalizeChannel(t) === ch)
    .reduce((s, t) => s + Number(t.total || 0), 0);

  const total = periodTrx.reduce((s, t) => s + Number(t.total || 0), 0);

  const teks =
`*REKAP ${settings.namaWarung.toUpperCase()}*
${label}

Offline: ${rupiah(sumBy("Offline"))}
Pesanan: ${rupiah(sumBy("Pesanan"))}
GoFood: ${rupiah(sumBy("GoFood"))}
GrabFood: ${rupiah(sumBy("GrabFood"))}
----------------------
*Total Omzet: ${rupiah(total)}*
Jumlah Transaksi: ${periodTrx.length}`;

  navigator.clipboard.writeText(teks)
    .then(() => alert("Ringkasan sudah disalin! Tinggal paste ke WhatsApp."))
    .catch(() => prompt("Salin teks ini:", teks));
}

function bindBackupRestoreEvents() {
  const btnBackup = document.getElementById("btn-backup-json");
  const btnRestore = document.getElementById("btn-restore-json");
  const inputRestore = document.getElementById("input-restore-json");

  if (!btnBackup || !btnRestore || !inputRestore) return;

  btnBackup.addEventListener("click", exportBackupJSON);
  btnRestore.addEventListener("click", () => {
    inputRestore.value = "";
    inputRestore.click();
  });
  inputRestore.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (file) importBackupJSON(file);
  });
}

function exportBackupJSON() {
  const payload = {
    app: "Penyetan Penanggungan 2",
    version: 2,
    exportedAt: new Date().toISOString(),
    menus,
    transactions,
    settings
  };

  const jsonStr = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonStr], { type: "application/json;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = `Backup_Penyetan_Penanggungan_2_${getTodayStr()}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function isValidBackupPayload(data) {
  if (!data || typeof data !== "object") return false;
  if (!Array.isArray(data.menus) || !Array.isArray(data.transactions)) return false;
  if (!data.settings || typeof data.settings !== "object") return false;

  const menusOk = data.menus.every(
    (m) => m && typeof m.nama === "string" && Number.isFinite(Number(m.harga))
  );
  const trxOk = data.transactions.every(
    (t) => t && Array.isArray(t.items) && Number.isFinite(Number(t.total))
  );
  return menusOk && trxOk;
}

function importBackupJSON(file) {
  const reader = new FileReader();

  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result || ""));
      if (!isValidBackupPayload(parsed)) {
        alert("Format file JSON tidak sesuai untuk Penyetan Penanggungan 2.");
        return;
      }

      const konfirmasi = confirm(
        `Restore ${parsed.menus.length} menu dan ${parsed.transactions.length} transaksi? Data saat ini akan ditimpa.`
      );
      if (!konfirmasi) return;

      menus = parsed.menus.map((m, idx) => ({
        id: Number(m.id) || Date.now() + idx,
        nama: m.nama.trim(),
        kategori: m.kategori || "Lauk",
        harga: Math.max(0, Number(m.harga))
      }));

      transactions = parsed.transactions.map((t, idx) => ({
        ...t,
        id: t.id || `NT-RST-${idx + 1}`,
        bulan: t.bulan || (t.tanggal || "").slice(0, 7) || getThisMonthStr(),
        channel: normalizeChannel(t)
      }));

      settings = {
        ...DEFAULT_SETTINGS,
        namaWarung: parsed.settings.namaWarung || DEFAULT_SETTINGS.namaWarung,
        alamat: parsed.settings.alamat ?? DEFAULT_SETTINGS.alamat,
        footer: parsed.settings.footer || DEFAULT_SETTINGS.footer
      };
      cart = [];
      lastPrintedTrx = null;

      saveData();
      applySettingsUI();
      renderMenuKasir();
      renderCart();
      renderMenuTable();
      renderRekap();
      alert("Backup berhasil dipulihkan!");
    } catch {
      alert("File JSON rusak atau tidak bisa dibaca.");
    }
  };

  reader.onerror = () => alert("Gagal membaca file backup.");
  reader.readAsText(file);
}

init();

// ================= PWA AUTO-UPDATE =================
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").then((reg) => {
      reg.addEventListener("updatefound", () => {
        const newWorker = reg.installing;
        if (!newWorker) return;
        newWorker.addEventListener("statechange", () => {
          if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
            console.log("Update baru tersedia, memuat ulang...");
          }
        });
      });
    }).catch((err) => console.log("SW gagal daftar:", err));

    let refreshing = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!refreshing) {
        refreshing = true;
        window.location.reload();
      }
    });
  });
}