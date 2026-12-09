const STORAGE_KEY = "";

const DEFAULT_STATE = {
  weeklyAllowance: 0,
  termAssessment: 0,
  paymentsRecorded: 0,
  expenses: [
    { id: 1, title: "Rice meal & drinks", amount: 145, category: "Food", date: todayISO() },
    { id: 2, title: "Jeepney roundtrip", amount: 60, category: "Commute", date: todayISO() },
    { id: 3, title: "Capstone printout & folder", amount: 120, category: "School Supplies", date: todayISO() }
  ]
};

let state = loadState();

// DOM References
const alertBanner = document.getElementById("alertBanner");
const weeklyAllowanceVal = document.getElementById("weeklyAllowanceVal");
const safeDailyVal = document.getElementById("safeDailyVal");
const weeklySpentVal = document.getElementById("weeklySpentVal");
const burnRateVal = document.getElementById("burnRateVal");
const remainingVal = document.getElementById("remainingVal");
const forecastStatusVal = document.getElementById("forecastStatusVal");
const permitStatusVal = document.getElementById("permitStatusVal");
const feeBalanceVal = document.getElementById("feeBalanceVal");

const feeProgressFill = document.getElementById("feeProgressFill");
const termAssessmentVal = document.getElementById("termAssessmentVal");
const paymentsRecordedVal = document.getElementById("paymentsRecordedVal");
const remainingFeeVal = document.getElementById("remainingFeeVal");
const permitBadge = document.getElementById("permitBadge");

const expenseForm = document.getElementById("expenseForm");
const expenseTitle = document.getElementById("expenseTitle");
const expenseAmount = document.getElementById("expenseAmount");
const expenseCategory = document.getElementById("expenseCategory");
const expenseDate = document.getElementById("expenseDate");
const quickChips = document.querySelectorAll(".chip-btn");

const feePaymentForm = document.getElementById("feePaymentForm");
const feePaymentInput = document.getElementById("feePaymentInput");

const filterCategory = document.getElementById("filterCategory");
const categoryBreakdown = document.getElementById("categoryBreakdown");
const ledgerBody = document.getElementById("ledgerBody");
const addAllowanceBtn = document.getElementById("addAllowanceBtn");
const resetDemoBtn = document.getElementById("resetDemoBtn");

expenseDate.value = todayISO();

function todayISO() {
  return new Date().toISOString().split("T")[0];
}

function formatPeso(value) {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2
  }).format(Number(value) || 0);
}

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved) : structuredClone(DEFAULT_STATE);
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function getDaysLeftInWeek() {
  const day = new Date().getDay();
  return Math.max(1, 7 - day);
}

function render() {
  const totalSpent = state.expenses.reduce((sum, item) => sum + Number(item.amount), 0);
  const remaining = state.weeklyAllowance - totalSpent;
  const burnRate = state.weeklyAllowance > 0 ? (totalSpent / state.weeklyAllowance) * 100 : 0;
  const daysLeft = getDaysLeftInWeek();
  const safeDaily = remaining > 0 ? remaining / daysLeft : 0;

  const remainingFee = Math.max(0, state.termAssessment - state.paymentsRecorded);
  const feePaidPct =
    state.termAssessment > 0
      ? Math.min(100, (state.paymentsRecorded / state.termAssessment) * 100)
      : 100;
  const isPermitCleared = remainingFee === 0;

  // Top Cards
  weeklyAllowanceVal.textContent = formatPeso(state.weeklyAllowance);
  safeDailyVal.textContent = `Safe daily spend (${daysLeft}d left): ${formatPeso(safeDaily)}`;

  weeklySpentVal.textContent = formatPeso(totalSpent);
  burnRateVal.textContent = `${burnRate.toFixed(1)}% of weekly budget used`;

  remainingVal.textContent = formatPeso(remaining);
  forecastStatusVal.textContent =
    remaining < 0 ? "Over weekly allowance" : burnRate >= 80 ? "High burn rate" : "Within budget";

  permitStatusVal.textContent = isPermitCleared ? "CLEARED" : "HOLD / UNPAID";
  feeBalanceVal.textContent = `Remaining fee: ${formatPeso(remainingFee)}`;

  // Alert Banner Logic
  alertBanner.className = "alert-banner";
  if (remaining < 0) {
    alertBanner.classList.add("danger");
    alertBanner.textContent = `Budget Alert: You exceeded your weekly allowance by ${formatPeso(Math.abs(remaining))}. Pause non-essential spending and review your ledger.`;
  } else if (burnRate >= 75) {
    alertBanner.classList.add("warn");
    alertBanner.textContent = `Weekly Warning: You have used ${burnRate.toFixed(0)}% of your allowance. Keep daily expenses around ${formatPeso(safeDaily)} for the rest of the week.`;
  } else {
    alertBanner.textContent = `On Track: ${formatPeso(remaining)} remaining this week (~${formatPeso(safeDaily)}/day safe limit). ${
      isPermitCleared
        ? "Your exam permit is cleared."
        : `Pending exam fee balance: ${formatPeso(remainingFee)}.`
    }`;
  }

  // Fee Readiness Card
  feeProgressFill.style.width = `${feePaidPct}%`;
  termAssessmentVal.textContent = formatPeso(state.termAssessment);
  paymentsRecordedVal.textContent = formatPeso(state.paymentsRecorded);
  remainingFeeVal.textContent = formatPeso(remainingFee);
  permitBadge.textContent = isPermitCleared ? "Cleared" : "Hold";
  permitBadge.className = `badge ${isPermitCleared ? "cleared" : "blocked"}`;

  renderCategoryBreakdown(totalSpent);
  renderLedger();
  saveState();
}

function renderCategoryBreakdown(totalSpent) {
  const categories = ["Food", "Commute", "School Supplies", "Personal"];
  categoryBreakdown.innerHTML = "";

  categories.forEach((cat) => {
    const catTotal = state.expenses
      .filter((e) => e.category === cat)
      .reduce((sum, e) => sum + Number(e.amount), 0);
    const pct = totalSpent > 0 ? Math.min(100, (catTotal / totalSpent) * 100) : 0;

    const row = document.createElement("div");
    row.innerHTML = `
      <div class="bar-meta">
        <span>${cat}</span>
        <strong>${formatPeso(catTotal)} (${pct.toFixed(0)}%)</strong>
      </div>
      <div class="bar-track">
        <div class="bar-fill" style="width: ${pct}%"></div>
      </div>
    `;
    categoryBreakdown.appendChild(row);
  });
}

function renderLedger() {
  const selected = filterCategory.value;
  const rows =
    selected === "ALL"
      ? state.expenses
      : state.expenses.filter((e) => e.category === selected);

  ledgerBody.innerHTML = "";

  if (rows.length === 0) {
    ledgerBody.innerHTML = `<tr><td colspan="5" class="empty-state">No expenses found for this filter.</td></tr>`;
    return;
  }

  rows.forEach((item) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${item.date}</td>
      <td>${escapeHTML(item.title)}</td>
      <td>${escapeHTML(item.category)}</td>
      <td class="num"><strong>${formatPeso(item.amount)}</strong></td>
      <td class="num"><button class="btn-delete" data-id="${item.id}" type="button">Delete</button></td>
    `;
    ledgerBody.appendChild(tr);
  });
}

function escapeHTML(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

// Quick Amount Chips
quickChips.forEach((chip) => {
  chip.addEventListener("click", () => {
    const addVal = parseFloat(chip.dataset.amount) || 0;
    const currentVal = parseFloat(expenseAmount.value) || 0;
    expenseAmount.value = (currentVal + addVal).toFixed(2);
    expenseAmount.focus();
  });
});

// Event Listeners
expenseForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const title = expenseTitle.value.trim();
  const amount = parseFloat(expenseAmount.value);
  const category = expenseCategory.value;
  const date = expenseDate.value || todayISO();

  if (!title || Number.isNaN(amount) || amount <= 0) return;

  state.expenses.unshift({
    id: Date.now(),
    title,
    amount,
    category,
    date
  });

  expenseForm.reset();
  expenseDate.value = todayISO();
  render();
});

feePaymentForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const payment = parseFloat(feePaymentInput.value);
  if (Number.isNaN(payment) || payment <= 0) return;

  state.paymentsRecorded = Math.min(state.termAssessment, state.paymentsRecorded + payment);
  feePaymentInput.value = "";
  render();
});

filterCategory.addEventListener("change", renderLedger);

ledgerBody.addEventListener("click", (e) => {
  const btn = e.target.closest(".btn-delete");
  if (!btn) return;
  const id = Number(btn.dataset.id);
  state.expenses = state.expenses.filter((item) => item.id !== id);
  render();
});

addAllowanceBtn.addEventListener("click", () => {
  const input = prompt("Enter additional allowance amount (₱):", "500");
  if (input === null) return;
  const added = parseFloat(input);
  if (Number.isNaN(added) || added <= 0) return;

  state.weeklyAllowance += added;
  render();
});

resetDemoBtn.addEventListener("click", () => {
  state = structuredClone(DEFAULT_STATE);
  render();
});

render();