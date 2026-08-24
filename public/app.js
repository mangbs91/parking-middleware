// Parking Admin frontend
// This file uses plain JavaScript so it is easy to read and edit.

const state = {
  passes: [],
  history: [],
  monitoring: null,
};

const pageTitles = {
  dashboard: ["Dashboard", "Parking validation overview"],
  passes: ["Guest Passes", "Manage guest vehicle access"],
  history: ["Validation History", "Review validator activity"],
  monitoring: ["System Monitoring", "Middleware and worker health"],
};

function getElement(selector) {
  return document.querySelector(selector);
}

function getAllElements(selector) {
  return Array.from(document.querySelectorAll(selector));
}

function getApiKey() {
  return localStorage.getItem("parking_api_key") || "";
}

function openApiKeyDialog() {
  getElement("#apiKeyInput").value = getApiKey();
  getElement("#keyDialog").showModal();
}

async function callApi(path, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  const apiKey = getApiKey();
  if (apiKey) {
    headers["x-api-key"] = apiKey;
  }

  const response = await fetch(path, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (response.status === 401) {
    openApiKeyDialog();
    throw new Error("API key required");
  }

  if (!response.ok) {
    throw new Error(data.error || data.reason || `Request failed (${response.status})`);
  }

  return data;
}

function showToast(message, isError = false) {
  const toast = getElement("#toast");

  toast.textContent = message;
  toast.className = isError ? "toast show error" : "toast show";

  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => {
    toast.className = "toast";
  }, 3000);
}

function formatDate(value) {
  if (!value) {
    return "-";
  }

  return new Intl.DateTimeFormat("en-MY", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function getLocalDay(value) {
  if (!value) {
    return "";
  }

  return new Date(value).toLocaleDateString("en-CA", {
    timeZone: "Asia/Kuala_Lumpur",
  });
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>'"]/g, (character) => {
    const replacements = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "'": "&#39;",
      '"': "&quot;",
    };

    return replacements[character];
  });
}

function getPassStatus(pass) {
  if (pass.status === "cancelled") {
    return "cancelled";
  }

  const now = new Date();
  const validFrom = new Date(pass.valid_from);
  const validUntil = new Date(pass.valid_until);

  if (now < validFrom) {
    return "upcoming";
  }

  if (now > validUntil) {
    return "expired";
  }

  return "active";
}

function createGuestPassTable(items, compact = false) {
  if (!items.length) {
    return '<div class="empty-row">No guest passes found</div>';
  }

  const actionHeader = compact ? "" : "<th>Action</th>";

  const rows = items.map((pass) => {
    const status = getPassStatus(pass);
    const cancelButton = `<button class="link-button" data-cancel="${encodeURIComponent(pass.plate_no)}">Cancel</button>`;
    const actionCell = status === "active" || status === "upcoming" ? cancelButton : "-";

    return `
      <tr>
        <td class="plate">${escapeHtml(pass.plate_no)}</td>
        <td>${escapeHtml(pass.guest_name || "-")}</td>
        <td>
          ${formatDate(pass.valid_from)}
          <br>
          ${formatDate(pass.valid_until)}
        </td>
        <td><span class="badge ${status}">${status}</span></td>
        ${compact ? "" : `<td>${actionCell}</td>`}
      </tr>
    `;
  });

  return `
    <table>
      <thead>
        <tr>
          <th>Vehicle</th>
          <th>Guest</th>
          <th>Valid period</th>
          <th>Status</th>
          ${actionHeader}
        </tr>
      </thead>
      <tbody>${rows.join("")}</tbody>
    </table>
  `;
}

function createHistoryTable(items) {
  if (!items.length) {
    return '<div class="empty-row">No validation history found</div>';
  }

  const rows = items.map((run) => {
    return `
      <tr>
        <td>${formatDate(run.created_at)}</td>
        <td class="plate">${escapeHtml(run.plate_no)}</td>
        <td>${escapeHtml(run.entry_date_time || "-")}</td>
        <td>${escapeHtml(run.action)}</td>
        <td><span class="badge ${run.status}">${escapeHtml(run.status)}</span></td>
        <td>${escapeHtml(run.message || "-")}</td>
      </tr>
    `;
  });

  return `
    <table>
      <thead>
        <tr>
          <th>Time</th>
          <th>Plate</th>
          <th>Entry time</th>
          <th>Action</th>
          <th>Result</th>
          <th>Message</th>
        </tr>
      </thead>
      <tbody>${rows.join("")}</tbody>
    </table>
  `;
}

function renderDashboard() {
  const today = getLocalDay(new Date());
  const activePasses = state.passes.filter((pass) => getPassStatus(pass) === "active");
  const todayHistory = state.history.filter((run) => getLocalDay(run.created_at) === today);
  const arrivalsToday = state.passes.filter((pass) => getLocalDay(pass.valid_from) === today);
  const successfulRuns = todayHistory.filter((run) => run.status === "success");
  const failedRuns = todayHistory.filter((run) => run.status !== "success");

  getElement("#metricActive").textContent = activePasses.length;
  getElement("#metricArrivals").textContent = arrivalsToday.length;
  getElement("#metricSuccess").textContent = successfulRuns.length;
  getElement("#metricFailed").textContent = failedRuns.length;

  getElement("#dashboardPasses").innerHTML = createGuestPassTable(activePasses.slice(0, 6), true);
  renderRecentActivity();
}

function renderRecentActivity() {
  const recentItems = state.history.slice(0, 6);

  if (!recentItems.length) {
    getElement("#recentActivity").innerHTML = '<div class="empty-row">No recent activity</div>';
    return;
  }

  const html = recentItems.map((run) => {
    const color = run.status === "success" ? "#36a675" : "#d04444";

    return `
      <div class="activity-item">
        <span class="activity-mark" style="background:${color}"></span>
        <div>
          <strong>${escapeHtml(run.plate_no)} - ${escapeHtml(run.message || run.status)}</strong>
          <small>${formatDate(run.created_at)}</small>
        </div>
      </div>
    `;
  });

  getElement("#recentActivity").innerHTML = html.join("");
}

function renderGuestPasses() {
  const searchText = getElement("#passSearch").value.trim().toUpperCase();
  const selectedStatus = getElement("#passStatus").value;

  const filteredPasses = state.passes.filter((pass) => {
    const guestName = (pass.guest_name || "").toUpperCase();
    const matchesSearch = !searchText || pass.plate_no.includes(searchText) || guestName.includes(searchText);
    const matchesStatus = selectedStatus === "all" || getPassStatus(pass) === selectedStatus;

    return matchesSearch && matchesStatus;
  });

  getElement("#passesTable").innerHTML = createGuestPassTable(filteredPasses);
}

function renderHistory() {
  const searchText = getElement("#historySearch").value.trim().toUpperCase();
  const selectedStatus = getElement("#historyStatus").value;

  const filteredHistory = state.history.filter((run) => {
    const matchesSearch = !searchText || run.plate_no.includes(searchText);
    const matchesStatus = selectedStatus === "all" || run.status === selectedStatus;

    return matchesSearch && matchesStatus;
  });

  getElement("#historyTable").innerHTML = createHistoryTable(filteredHistory);
}

function renderMonitoring() {
  const autoValidator = state.monitoring?.auto_validator;

  if (!autoValidator) {
    return;
  }

  const intervalMinutes = Math.round(autoValidator.interval_ms / 60000);
  const pluralText = intervalMinutes === 1 ? "minute" : "minutes";
  const batchSize = autoValidator.batch_size || 30;

  getElement("#middlewareState").textContent = "Online";
  getElement("#autoState").textContent = autoValidator.enabled
    ? autoValidator.running
      ? "Running now"
      : "Enabled"
    : "Disabled";
  getElement("#autoInterval").textContent = `Every ${intervalMinutes} ${pluralText} - ${batchSize} per batch`;
  getElement("#lastRun").textContent = formatDate(autoValidator.last_run_at);
  getElement("#lastChecked").textContent = autoValidator.last_summary?.checked || 0;
  getElement("#lastValidated").textContent = autoValidator.last_summary?.validated || 0;
  getElement("#lastFailures").textContent = autoValidator.last_summary?.failed || 0;
}

function renderPage() {
  renderDashboard();
  renderGuestPasses();
  renderHistory();
  renderMonitoring();
}

async function loadData() {
  try {
    const [passesResponse, historyResponse, monitoringResponse] = await Promise.all([
      callApi("/api/guest-pass"),
      callApi("/api/validation-history"),
      callApi("/api/monitoring"),
    ]);

    state.passes = passesResponse.guest_passes;
    state.history = historyResponse.validation_runs;
    state.monitoring = monitoringResponse;

    getElement("#sideDot").classList.add("online");
    getElement("#sideStatus").textContent = "Middleware online";

    renderPage();
  } catch (error) {
    getElement("#sideStatus").textContent = "Connection required";

    if (error.message !== "API key required") {
      showToast(error.message, true);
    }
  }
}

function setActiveView(viewName) {
  getAllElements(".nav").forEach((button) => {
    button.classList.remove("active");
  });

  getAllElements(".view").forEach((view) => {
    view.classList.remove("active");
  });

  getElement(`[data-view="${viewName}"]`).classList.add("active");
  getElement(`#${viewName}`).classList.add("active");

  getElement("#pageTitle").textContent = pageTitles[viewName][0];
  getElement("#pageSubtitle").textContent = pageTitles[viewName][1];
}

function setDefaultPassDates() {
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);

  function toDateTimeInput(date) {
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 16);
  }

  getElement("#validFrom").value = toDateTimeInput(now);
  getElement("#validUntil").value = toDateTimeInput(tomorrow);
}

function openGuestPassDialog() {
  getElement("#passForm").reset();
  setDefaultPassDates();
  getElement("#passDialog").showModal();
}

async function submitApiKey(event) {
  event.preventDefault();

  const apiKey = getElement("#apiKeyInput").value.trim();

  if (!/^[\x21-\x7E]+$/.test(apiKey)) {
    showToast("API key contains invalid characters", true);
    return;
  }

  localStorage.setItem("parking_api_key", apiKey);
  sessionStorage.removeItem("parking_api_key");
  getElement("#keyDialog").close();

  await loadData();
}

async function submitGuestPass(event) {
  event.preventDefault();

  const button = event.submitter;
  button.disabled = true;

  try {
    await callApi("/api/guest-pass", {
      method: "POST",
      body: JSON.stringify({
        guest_name: getElement("#guestName").value,
        plate_no: getElement("#plateNo").value,
        valid_from: new Date(getElement("#validFrom").value).toISOString(),
        valid_until: new Date(getElement("#validUntil").value).toISOString(),
      }),
    });

    getElement("#passDialog").close();
    showToast("Guest pass created");
    await loadData();
  } catch (error) {
    showToast(error.message, true);
  } finally {
    button.disabled = false;
  }
}

async function cancelGuestPass(plate) {
  const readablePlate = decodeURIComponent(plate);
  const confirmed = confirm(`Cancel guest pass for ${readablePlate}?`);

  if (!confirmed) {
    return;
  }

  try {
    await callApi(`/api/guest-pass/${plate}/cancel`, {
      method: "POST",
    });

    showToast("Guest pass cancelled");
    await loadData();
  } catch (error) {
    showToast(error.message, true);
  }
}

async function runAutoValidationNow(event) {
  event.target.disabled = true;

  try {
    const result = await callApi("/api/auto-validate/run", {
      method: "POST",
    });

    showToast(`Checked ${result.summary.checked || 0} vehicle(s)`);
    await loadData();
  } catch (error) {
    showToast(error.message, true);
  } finally {
    event.target.disabled = false;
  }
}

function updateClock() {
  getElement("#clock").textContent = new Date().toLocaleString("en-MY", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function registerEvents() {
  getAllElements(".nav").forEach((button) => {
    button.addEventListener("click", () => {
      setActiveView(button.dataset.view);
    });
  });

  getAllElements("[data-open-pass]").forEach((button) => {
    button.addEventListener("click", openGuestPassDialog);
  });

  getAllElements("[data-close]").forEach((button) => {
    button.addEventListener("click", () => getElement("#passDialog").close());
  });

  getAllElements("[data-close-key]").forEach((button) => {
    button.addEventListener("click", () => getElement("#keyDialog").close());
  });

  getElement("#keyForm").addEventListener("submit", submitApiKey);
  getElement("#apiKeyButton").addEventListener("click", openApiKeyDialog);
  getElement("#passForm").addEventListener("submit", submitGuestPass);
  getElement("#passSearch").addEventListener("input", renderGuestPasses);
  getElement("#passStatus").addEventListener("change", renderGuestPasses);
  getElement("#historySearch").addEventListener("input", renderHistory);
  getElement("#historyStatus").addEventListener("change", renderHistory);
  getElement("#refreshHistory").addEventListener("click", loadData);
  getElement("#runAuto").addEventListener("click", runAutoValidationNow);

  document.addEventListener("click", (event) => {
    const plate = event.target.dataset.cancel;

    if (plate) {
      cancelGuestPass(plate);
    }
  });
}

function startApp() {
  registerEvents();
  updateClock();
  setInterval(updateClock, 1000);

  if (!getApiKey()) {
    openApiKeyDialog();
    return;
  }

  loadData();
}

startApp();
