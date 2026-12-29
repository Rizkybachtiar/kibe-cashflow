const STORAGE_KEY = "kibe_cashflow_tx_v1";
const BUDGET_KEY = "kibe_cashflow_budget_v1";
const PRIVACY_KEY = "kibe_cashflow_privacy_v1";
const GOALS_KEY = "kibe_cashflow_goals_v1";
const THEME_KEY = "kibe_cashflow_theme_v1";
const RECURRING_KEY = "kibe_cashflow_recurring_v1";
const DEBT_KEY = "kibe_cashflow_debt_v1";
const PIN_KEY = "kibe_cashflow_pin_v1";

let transactions = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
let monthlyBudget = Number(localStorage.getItem(BUDGET_KEY) || "2000000");
let isPrivate = localStorage.getItem(PRIVACY_KEY) === "1";
let goals = JSON.parse(localStorage.getItem(GOALS_KEY) || '[{"id":"g1","name":"Dana Darurat","saved":0,"target":5000000}]');
let recurring = JSON.parse(localStorage.getItem(RECURRING_KEY) || '[{"id":"r1","note":"XL HOME / Internet","category":"Kuota","wallet":"bank","amount":150000}]');
let debts = JSON.parse(localStorage.getItem(DEBT_KEY) || "[]");
let isLight = localStorage.getItem(THEME_KEY) === "light";
let appPin = localStorage.getItem(PIN_KEY) || "";

let activeType = "expense";
let editingId = null;
let lastDeleted = null;

let viewDate = new Date();
viewDate.setDate(1);

const $ = (id) => document.getElementById(id);
const formatRp = (num) => "Rp" + Math.round(num).toLocaleString("id-ID");
const displayRp = (num) => (isPrivate ? "Rp••••••" : formatRp(num));
const getMonthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
const getTxMonthKey = (t) => t.monthKey || getMonthKey(new Date());

function haptic(ms = 14) { if (navigator.vibrate) navigator.vibrate(ms); }

let toastTimer;
function showToast(msg, allowUndo = false) {
  const el = $("toast");
  $("toastText").textContent = msg;
  $("btnUndo").hidden = !allowUndo;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
    if (!allowUndo) lastDeleted = null;
  }, allowUndo ? 5000 : 2200);
}

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
  localStorage.setItem(BUDGET_KEY, String(monthlyBudget));
  localStorage.setItem(PRIVACY_KEY, isPrivate ? "1" : "0");
  localStorage.setItem(GOALS_KEY, JSON.stringify(goals));
  localStorage.setItem(RECURRING_KEY, JSON.stringify(recurring));
  localStorage.setItem(DEBT_KEY, JSON.stringify(debts));
  localStorage.setItem(THEME_KEY, isLight ? "light" : "dark");
  localStorage.setItem(PIN_KEY, appPin);
}

function applyTheme() {
  document.body.classList.toggle("light", isLight);
  $("btnTheme").textContent = isLight ? "🌙" : "☀";
}

function renderTrendChart() {
  const chart = $("trendChart");
  chart.innerHTML = "";
  const months = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(viewDate.getFullYear(), viewDate.getMonth() - i, 1);
    const key = getMonthKey(d);
    let inc = 0, exp = 0;
    transactions.filter((t) => getTxMonthKey(t) === key).forEach((t) => {
      const v = Number(t.amount) || 0;
      if (t.type === "income") inc += v;
      else if (t.type === "expense") exp += v;
    });
    months.push({
      label: d.toLocaleDateString("id-ID", { month: "short" }),
      inc, exp
    });
  }
  const maxVal = Math.max(100000, ...months.flatMap((m) => [m.inc, m.exp]));
  months.forEach((m) => {
    const incH = Math.round((m.inc / maxVal) * 82);
    const expH = Math.round((m.exp / maxVal) * 82);
    const col = document.createElement("div");
    col.className = "trend-col";
    col.innerHTML = `
      <div class="trend-bars">
        <div class="t-bar income" style="height:${incH}px" title="Masuk: ${formatRp(m.inc)}"></div>
        <div class="t-bar expense" style="height:${expH}px" title="Keluar: ${formatRp(m.exp)}"></div>
      </div>
      <span class="trend-label">${m.label}</span>
    `;
    chart.appendChild(col);
  });
}

function render() {
  applyTheme();
  const activeKey = getMonthKey(viewDate);
  $("currentMonthLabel").textContent = viewDate.toLocaleDateString("id-ID", { month: "short", year: "numeric" });
  $("btnTogglePrivacy").textContent = isPrivate ? "🙈" : "👁";

  const monthTx = transactions.filter((t) => getTxMonthKey(t) === activeKey);

  // Perbandingan bulan lalu
  const prevDate = new Date(viewDate);
  prevDate.setMonth(prevDate.getMonth() - 1);
  const prevKey = getMonthKey(prevDate);
  let prevExpense = 0;
  transactions.filter((t) => getTxMonthKey(t) === prevKey && t.type === "expense")
    .forEach((t) => { prevExpense += Number(t.amount) || 0; });

  let income = 0, expense = 0, cash = 0, bank = 0;
  const catTotals = {};

  monthTx.forEach((t) => {
    const val = Number(t.amount) || 0;
    if (t.type === "income") {
      income += val;
      if (t.wallet === "cash") cash += val; else bank += val;
    } else if (t.type === "expense") {
      expense += val;
      if (t.wallet === "cash") cash -= val; else bank -= val;
      catTotals[t.category] = (catTotals[t.category] || 0) + val;
    } else if (t.type === "transfer") {
      if (t.fromWallet === "cash") { cash -= val; bank += val; }
      else { bank -= val; cash += val; }
    }
  });

  $("totalBalance").textContent = displayRp(income - expense);
  $("totalIncome").textContent = displayRp(income);
  $("totalExpense").textContent = displayRp(expense);
  $("walletCash").textContent = displayRp(cash);
  $("walletBank").textContent = displayRp(bank);

  const cmp = $("monthCompare");
  if (prevExpense > 0) {
    const diff = Math.round(((expense - prevExpense) / prevExpense) * 100);
    cmp.textContent = diff <= 0
      ? `▼ ${Math.abs(diff)}% lebih hemat dari bulan lalu`
      : `▲ ${diff}% lebih besar dari bulan lalu`;
  } else cmp.textContent = "";

  const pct = monthlyBudget > 0 ? Math.min(100, Math.round((expense / monthlyBudget) * 100)) : 0;
  const bar = $("budgetBar");
  bar.style.width = `${pct}%`;
  bar.style.background = pct >= 90 ? "#f43f5e" : pct >= 70 ? "#f59e0b" : "#38bdf8";
  $("budgetPercent").textContent = `${pct}% terpakai`;
  $("budgetTarget").textContent = `Target: ${displayRp(monthlyBudget)}`;

  const now = new Date();
  const daysInMonth = new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 0).getDate();
  const daysLeft = getMonthKey(now) === activeKey ? Math.max(1, daysInMonth - now.getDate() + 1) : daysInMonth;
  const safeDaily = Math.max(0, (monthlyBudget - expense) / daysLeft);
  $("safeToSpend").textContent = `Aman jajan: ${displayRp(safeDaily)}/hari (${daysLeft} hari tersisa)`;

  const todayStr = now.toLocaleDateString("id-ID", { day: "2-digit", month: "short" });
  const hasTodayTx = transactions.some((t) => t.date === todayStr && getTxMonthKey(t) === getMonthKey(now));
  $("reminderBanner").hidden = hasTodayTx || activeKey !== getMonthKey(now);

  // Multi-Target Tabungan
  const gList = $("goalsList");
  gList.innerHTML = "";
  if (goals.length === 0) {
    gList.innerHTML = `<div class="empty" style="padding:14px;">Belum ada target tabungan.</div>`;
  } else {
    goals.forEach((g) => {
      const gp = g.target > 0 ? Math.min(100, Math.round((g.saved / g.target) * 100)) : 0;
      const item = document.createElement("div");
      item.className = "goal-item";
      item.innerHTML = `
        <div class="goal-head">
          <div>
            <small>${g.name}</small>
            <strong>${displayRp(g.saved)} / ${displayRp(g.target)}</strong>
          </div>
          <div class="goal-actions">
            <button class="link-btn" data-add-goal="${g.id}">+ Tabung</button>
            <button class="del-btn" data-del-goal="${g.id}" title="Hapus">✕</button>
          </div>
        </div>
        <div class="progress-track"><div class="progress-fill goal-fill" style="width:${gp}%"></div></div>
        <div class="budget-meta">
          <span>${gp}% tercapai</span>
          <span>${g.saved >= g.target ? "Tercapai! 🎉" : "Kurang " + displayRp(g.target - g.saved)}</span>
        </div>
      `;
      gList.appendChild(item);
    });
  }

  // Riwayat transaksi
  const q = ($("searchInput").value || "").toLowerCase();
  const filtered = monthTx.filter((t) =>
    `${t.category || ""} ${t.note || ""} ${t.wallet || ""} ${t.type}`.toLowerCase().includes(q)
  );
  const list = $("txList");
  list.innerHTML = "";
  if (filtered.length === 0) {
    list.innerHTML = `<div class="empty">Belum ada transaksi di bulan ini.</div>`;
  } else {
    filtered.forEach((t) => {
      const el = document.createElement("div");
      el.className = "tx-item tx-clickable";
      el.dataset.editId = t.id;
      let sub = "", sign = "", title = t.note || t.category;
      if (t.type === "transfer") {
        const from = t.fromWallet === "cash" ? "Tunai" : "QRIS/Rekening";
        const to = t.toWallet === "cash" ? "Tunai" : "QRIS/Rekening";
        title = t.note || "Transfer Dompet";
        sub = `${from} → ${to} • ${t.date}`;
        sign = "⇄ ";
      } else {
        const wl = t.wallet === "cash" ? "Tunai" : "QRIS/Rekening";
        sub = `${t.category} • ${wl} • ${t.date}`;
        sign = t.type === "income" ? "+" : "-";
      }
      el.innerHTML = `
        <div class="tx-info">
          <div class="tx-title">${title}</div>
          <div class="tx-sub">${sub}</div>
        </div>
        <div class="tx-right">
          <span class="tx-amount ${t.type}">${sign}${displayRp(t.amount)}</span>
          <button class="del-btn" data-id="${t.id}" title="Hapus">✕</button>
        </div>
      `;
      list.appendChild(el);
    });
  }

  // Trend & Kategori
  renderTrendChart();
  const stats = $("categoryStats");
  stats.innerHTML = "";
  const entries = Object.entries(catTotals).sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) {
    stats.innerHTML = `<div class="empty">Belum ada data pengeluaran bulan ini.</div>`;
  } else {
    entries.forEach(([cat, total]) => {
      const cp = expense > 0 ? Math.round((total / expense) * 100) : 0;
      const card = document.createElement("div");
      card.className = "stat-card";
      card.innerHTML = `
        <div class="stat-top"><strong>${cat}</strong><span>${displayRp(total)} (${cp}%)</span></div>
        <div class="progress-track"><div class="progress-fill" style="width:${cp}%"></div></div>
      `;
      stats.appendChild(card);
    });
  }

  // Tagihan rutin
  const rList = $("recurringList");
  rList.innerHTML = "";
  if (recurring.length === 0) {
    rList.innerHTML = `<div class="empty">Belum ada tagihan rutin.</div>`;
  } else {
    recurring.forEach((r) => {
      const el = document.createElement("div");
      el.className = "tx-item";
      el.innerHTML = `
        <div class="tx-info">
          <div class="tx-title">${r.note}</div>
          <div class="tx-sub">${r.category} • ${r.wallet === "cash" ? "Tunai" : "QRIS/Rekening"}</div>
        </div>
        <div class="tx-right">
          <span class="tx-amount expense">${displayRp(r.amount)}</span>
          <button class="del-btn" data-rid="${r.id}" title="Hapus">✕</button>
        </div>
      `;
      rList.appendChild(el);
    });
  }

  // Hutang / Piutang
  const dList = $("debtList");
  dList.innerHTML = "";
  if (debts.length === 0) {
    dList.innerHTML = `<div class="empty">Belum ada catatan hutang / split bill.</div>`;
  } else {
    debts.forEach((d) => {
      const el = document.createElement("div");
      el.className = "tx-item";
      el.innerHTML = `
        <div class="tx-info">
          <div class="tx-title">${d.person} — ${d.note}</div>
          <div class="tx-sub">${d.kind === "piutang" ? "Dia hutang ke saya" : "Saya hutang ke dia"}</div>
        </div>
        <div class="tx-right">
          <span class="tx-amount ${d.kind === "piutang" ? "income" : "expense"}">${displayRp(d.amount)}</span>
          ${d.paid ? `<span class="badge-paid">Lunas</span>` : `<button class="link-btn" data-pay="${d.id}">Lunas</button>`}
          <button class="del-btn" data-did="${d.id}" title="Hapus">✕</button>
        </div>
      `;
      dList.appendChild(el);
    });
  }
}

function setSheetType(type) {
  activeType = type;
  document.querySelectorAll(".type-btn").forEach((b) =>
    b.classList.toggle("active", b.dataset.type === type)
  );
  $("standardFields").hidden = type === "transfer";
  $("transferFields").hidden = type !== "transfer";
}

function openNewSheet() {
  editingId = null;
  $("sheetTitle").textContent = "Catat Transaksi";
  $("btnSubmitTx").textContent = "Simpan Transaksi";
  $("txForm").reset();
  setSheetType("expense");
  $("sheetBackdrop").hidden = false;
  setTimeout(() => $("txAmount").focus(), 100);
}

// Event Listeners
$("btnTheme").addEventListener("click", () => { isLight = !isLight; save(); applyTheme(); });
$("btnPrint").addEventListener("click", () => window.print());
$("btnTogglePrivacy").addEventListener("click", () => { isPrivate = !isPrivate; haptic(10); save(); render(); });
$("btnReminderAdd").addEventListener("click", openNewSheet);
$("fabAdd").addEventListener("click", () => { haptic(12); openNewSheet(); });
$("btnCloseSheet").addEventListener("click", () => ($("sheetBackdrop").hidden = true));
$("sheetBackdrop").addEventListener("click", (e) => { if (e.target === $("sheetBackdrop")) $("sheetBackdrop").hidden = true; });

// PIN 4 Digit
$("btnPinToggle").addEventListener("click", () => {
  if (appPin) {
    if (confirm("Nonaktifkan kunci PIN?")) {
      appPin = ""; save(); showToast("✓ PIN dinonaktifkan");
    }
  } else {
    const p = prompt("Buat PIN 4 digit angka:");
    if (p && /^\d{4}$/.test(p)) {
      appPin = p; save(); showToast("✓ PIN aktif");
    } else if (p) showToast("PIN harus 4 digit angka");
  }
});
$("btnUnlock").addEventListener("click", () => {
  if ($("pinInput").value === appPin) {
    $("pinOverlay").hidden = true;
    $("pinInput").value = "";
    haptic(12);
  } else {
    haptic(40);
    $("pinInput").value = "";
    showToast("PIN salah!");
  }
});

// Undo Hapus Transaksi
$("btnUndo").addEventListener("click", () => {
  if (!lastDeleted) return;
  transactions.splice(lastDeleted.idx, 0, lastDeleted.tx);
  lastDeleted = null;
  save(); render(); showToast("✓ Transaksi dipulihkan");
});

// Rekap Cepat ke WhatsApp
$("btnShareWA").addEventListener("click", () => {
  const activeKey = getMonthKey(viewDate);
  const label = viewDate.toLocaleDateString("id-ID", { month: "long", year: "numeric" });
  let inc = 0, exp = 0; const cats = {};
  transactions.filter((t) => getTxMonthKey(t) === activeKey).forEach((t) => {
    const v = Number(t.amount) || 0;
    if (t.type === "income") inc += v;
    else if (t.type === "expense") { exp += v; cats[t.category] = (cats[t.category] || 0) + v; }
  });
  const top = Object.entries(cats).sort((a, b) => b[1] - a[1]).slice(0, 3)
    .map(([c, v]) => `• ${c}: ${formatRp(v)}`).join("\n") || "• Belum ada";
  const text = `📊 *Rekap Kibe Cashflow — ${label}*\n\n💰 Sisa Saldo: ${formatRp(inc - exp)}\n🟢 Pemasukan: ${formatRp(inc)}\n🔴 Pengeluaran: ${formatRp(exp)}\n\n*Top Pengeluaran:*\n${top}`;
  navigator.clipboard?.writeText(text).then(() => showToast("✓ Rekap disalin! Siap paste ke WA"))
    .catch(() => prompt("Salin teks ini:", text));
});

// Arsipkan & Bersihkan transaksi > 1 tahun
$("btnArchive").addEventListener("click", () => {
  const cutoff = new Date();
  cutoff.setFullYear(cutoff.getFullYear() - 1);
  const cutKey = getMonthKey(cutoff);
  const oldTx = transactions.filter((t) => getTxMonthKey(t) < cutKey);
  if (oldTx.length === 0) { showToast("Belum ada data > 1 tahun"); return; }
  if (!confirm(`Ditemukan ${oldTx.length} transaksi lama (>1 tahun). Unduh arsip & bersihkan dari aplikasi?`)) return;
  const blob = new Blob([JSON.stringify(oldTx, null, 2)], { type: "application/json" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `kibe-cashflow-arsip-lama.json`; a.click();
  transactions = transactions.filter((t) => getTxMonthKey(t) >= cutKey);
  save(); render(); showToast(`✓ ${oldTx.length} data lama diarsipkan`);
});

$("txAmount").addEventListener("input", (e) => {
  const digits = e.target.value.replace(/\D/g, "");
  e.target.value = digits ? Number(digits).toLocaleString("id-ID") : "";
});

document.querySelectorAll(".p-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    haptic(10);
    setSheetType(chip.dataset.type);
    $("txAmount").value = Number(chip.dataset.amount).toLocaleString("id-ID");
    $("txCategory").value = chip.dataset.cat;
    $("txWallet").value = chip.dataset.wallet;
    $("txNote").value = chip.dataset.note;
  });
});

document.querySelectorAll(".type-btn").forEach((btn) => {
  btn.addEventListener("click", () => setSheetType(btn.dataset.type));
});

$("txForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const amount = Number($("txAmount").value.replace(/\D/g, ""));
  if (!amount || amount <= 0) return;

  const payload = {
    id: editingId || String(Date.now()),
    type: activeType,
    amount,
    category: activeType === "transfer" ? "Transfer" : $("txCategory").value,
    wallet: $("txWallet").value,
    fromWallet: $("txFromWallet").value,
    toWallet: $("txToWallet").value,
    note: $("txNote").value.trim(),
    monthKey: getMonthKey(viewDate),
    date: new Date().toLocaleDateString("id-ID", { day: "2-digit", month: "short" })
  };

  if (editingId) {
    const idx = transactions.findIndex((t) => t.id === editingId);
    if (idx !== -1) {
      payload.date = transactions[idx].date;
      payload.monthKey = transactions[idx].monthKey;
      transactions[idx] = payload;
    }
    showToast("✓ Transaksi diperbarui");
  } else {
    transactions.unshift(payload);
    showToast("✓ Transaksi tersimpan");
  }

  haptic(16); save(); render();
  $("txForm").reset(); $("sheetBackdrop").hidden = true; editingId = null;
});

// Edit / Hapus Transaksi (dengan Undo)
$("txList").addEventListener("click", (e) => {
  const del = e.target.closest(".del-btn");
  if (del) {
    const idx = transactions.findIndex((t) => t.id === del.dataset.id);
    if (idx !== -1) {
      lastDeleted = { tx: transactions[idx], idx };
      transactions.splice(idx, 1);
      haptic(18); save(); render();
      showToast("Transaksi dihapus", true);
    }
    return;
  }
  const item = e.target.closest(".tx-item");
  if (!item) return;
  const tx = transactions.find((t) => t.id === item.dataset.editId);
  if (!tx) return;
  editingId = tx.id;
  $("sheetTitle").textContent = "Edit Transaksi";
  $("btnSubmitTx").textContent = "Simpan Perubahan";
  setSheetType(tx.type);
  $("txAmount").value = Number(tx.amount).toLocaleString("id-ID");
  if (tx.type === "transfer") {
    $("txFromWallet").value = tx.fromWallet || "bank";
    $("txToWallet").value = tx.toWallet || "cash";
  } else {
    $("txCategory").value = tx.category;
    $("txWallet").value = tx.wallet;
  }
  $("txNote").value = tx.note || "";
  $("sheetBackdrop").hidden = false;
});

// Navigasi Bulan & Budget
$("btnPrevMonth").addEventListener("click", () => { viewDate.setMonth(viewDate.getMonth() - 1); haptic(8); render(); });
$("btnNextMonth").addEventListener("click", () => { viewDate.setMonth(viewDate.getMonth() + 1); haptic(8); render(); });
$("btnEditBudget").addEventListener("click", () => {
  const val = Number(String(prompt("Batas budget bulanan (angka):", monthlyBudget) || "").replace(/\D/g, ""));
  if (val > 0) { monthlyBudget = val; save(); render(); showToast("✓ Budget diperbarui"); }
});

// Multi-Target Tabungan
$("btnNewGoal").addEventListener("click", () => {
  const name = prompt("Nama target tabungan baru (misal: Upgrade Laptop):");
  if (!name || !name.trim()) return;
  const target = Number(String(prompt("Target nominal (angka):", "3000000") || "").replace(/\D/g, ""));
  if (!target) return;
  goals.push({ id: "g" + Date.now(), name: name.trim(), saved: 0, target });
  save(); render(); showToast("✓ Target ditambahkan");
});
$("goalsList").addEventListener("click", (e) => {
  const add = e.target.closest("[data-add-goal]");
  if (add) {
    const g = goals.find((x) => x.id === add.dataset.addGoal);
    const val = Number(String(prompt(`Tambah tabungan ke "${g.name}":`, "50000") || "").replace(/\D/g, ""));
    if (g && val > 0) { g.saved += val; haptic(16); save(); render(); showToast(`✓ +${formatRp(val)} ditabung`); }
    return;
  }
  const del = e.target.closest("[data-del-goal]");
  if (del) {
    goals = goals.filter((x) => x.id !== del.dataset.delGoal);
    save(); render(); showToast("Target dihapus");
  }
});

// Tagihan Rutin
$("btnAddRecurring").addEventListener("click", () => {
  const note = prompt("Nama tagihan rutin (misal: XL HOME, Kuota):");
  if (!note || !note.trim()) return;
  const amount = Number(String(prompt("Nominal (angka):", "150000") || "").replace(/\D/g, ""));
  if (!amount) return;
  recurring.push({ id: "r" + Date.now(), note: note.trim(), category: "Kuota", wallet: "bank", amount });
  save(); render(); showToast("✓ Tagihan rutin ditambahkan");
});
$("btnApplyRecurring").addEventListener("click", () => {
  if (recurring.length === 0) return;
  const mk = getMonthKey(viewDate);
  const dt = new Date().toLocaleDateString("id-ID", { day: "2-digit", month: "short" });
  recurring.forEach((r) => {
    transactions.unshift({
      id: String(Date.now() + Math.random()), type: "expense", amount: r.amount,
      category: r.category, wallet: r.wallet, note: r.note, monthKey: mk, date: dt
    });
  });
  haptic(18); save(); render(); showToast(`✓ ${recurring.length} tagihan rutin dicatat`);
});
$("recurringList").addEventListener("click", (e) => {
  const btn = e.target.closest(".del-btn");
  if (!btn) return;
  recurring = recurring.filter((r) => r.id !== btn.dataset.rid);
  save(); render();
});

// Hutang / Split Bill
$("btnAddDebt").addEventListener("click", () => {
  const person = prompt("Nama orang:");
  if (!person || !person.trim()) return;
  const amount = Number(String(prompt("Nominal (angka):", "25000") || "").replace(/\D/g, ""));
  if (!amount) return;
  const note = prompt("Catatan (misal: Futsal, makan):") || "Split bill";
  const isPiutang = confirm("OK = Dia hutang ke saya (Piutang)\nCancel = Saya hutang ke dia");
  debts.unshift({ id: "d" + Date.now(), person: person.trim(), amount, note: note.trim(), kind: isPiutang ? "piutang" : "hutang", paid: false });
  save(); render(); showToast("✓ Catatan hutang disimpan");
});
$("debtList").addEventListener("click", (e) => {
  const pay = e.target.closest("[data-pay]");
  if (pay) {
    const d = debts.find((x) => x.id === pay.dataset.pay);
    if (d) { d.paid = true; haptic(14); save(); render(); showToast("✓ Ditandai lunas"); }
    return;
  }
  const del = e.target.closest("[data-did]");
  if (del) { debts = debts.filter((x) => x.id !== del.dataset.did); save(); render(); }
});

// Tabs & Search
document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab, .panel").forEach((el) => el.classList.remove("active"));
    btn.classList.add("active");
    $(`tab-${btn.dataset.tab}`).classList.add("active");
  });
});
$("searchInput").addEventListener("input", render);

// Export CSV, Backup & Restore JSON
$("btnExport").addEventListener("click", () => {
  const activeKey = getMonthKey(viewDate);
  const rows = [["Tanggal", "Tipe", "Kategori", "Dompet", "Catatan", "Nominal"]];
  transactions.filter((t) => getTxMonthKey(t) === activeKey).forEach((t) => {
    rows.push([t.date, t.type, t.category, t.wallet || `${t.fromWallet}->${t.toWallet}`, `"${(t.note || "").replace(/"/g, '""')}"`, t.amount]);
  });
  const blob = new Blob([rows.map((r) => r.join(",")).join("\n")], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `kibe-cashflow-${activeKey}.csv`; a.click();
  showToast("✓ CSV diunduh");
});

$("btnBackup").addEventListener("click", () => {
  const payload = JSON.stringify({ monthlyBudget, goals, recurring, debts, transactions }, null, 2);
  const blob = new Blob([payload], { type: "application/json" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `kibe-cashflow-backup.json`; a.click();
  showToast("✓ Backup JSON diunduh");
});

$("btnRestoreTrigger").addEventListener("click", () => $("restoreInput").click());
$("restoreInput").addEventListener("change", (e) => {
  const file = e.target.files[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    try {
      const data = JSON.parse(ev.target.result);
      if (Array.isArray(data.transactions)) {
        transactions = data.transactions;
        if (data.monthlyBudget) monthlyBudget = Number(data.monthlyBudget);
        if (Array.isArray(data.goals)) goals = data.goals;
        if (Array.isArray(data.recurring)) recurring = data.recurring;
        if (Array.isArray(data.debts)) debts = data.debts;
        save(); render(); showToast("✓ Backup berhasil dipulihkan");
      } else showToast("Format file tidak valid");
    } catch { showToast("Gagal membaca file JSON"); }
  };
  reader.readAsText(file); e.target.value = "";
});

// Tampilkan PIN lock saat pertama dibuka jika PIN aktif
if (appPin) {
  $("pinOverlay").hidden = false;
  setTimeout(() => $("pinInput").focus(), 100);
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}

render();
