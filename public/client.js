const API_URL = "http://localhost:3001";
let sessionId = null;
let username = null;
let isSecureMode = false;
let sequenceNumber = 0;

function updateMode() {
  const mode = document.querySelector('input[name="serverMode"]:checked').value;
  window.API_URL =
    mode === "mitm" ? "http://localhost:3001" : "http://localhost:3000";
  showAlert(
    mode === "mitm" ? "Using MITM Proxy" : "Direct to Server",
    "success",
  );
}

function toggleSecureMode() {
  isSecureMode = document.getElementById("secureMode").checked;
  const badge = document.getElementById("modeBadge");

  if (isSecureMode) {
    badge.textContent = "SECURE MODE";
    badge.className = "mode-badge secure";
    showAlert("Secure mode enabled!", "success");
  } else {
    badge.textContent = "VULNERABLE MODE";
    badge.className = "mode-badge vulnerable";
    showAlert("Vulnerable mode!", "error");
  }
}

function showAlert(message, type) {
  const alertBox = document.getElementById("alertBox");
  alertBox.textContent = message;
  alertBox.className = `alert ${type}`;
  setTimeout(() => (alertBox.className = "alert"), 5000);
}

async function apiCall(endpoint, data) {
  const url = (window.API_URL || API_URL) + endpoint;

  if (isSecureMode) {
    data.seq = ++sequenceNumber;
    data.nonce = Date.now().toString(36) + Math.random().toString(36).substr(2);
  }

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });

    const result = await response.json();

    if (!result.success && result.error && result.error.includes("REPLAY")) {
      showAlert("BLOCKED: " + result.error, "error");
      if (result.seq) sequenceNumber = result.seq;
    }

    return result;
  } catch (error) {
    showAlert("Error: " + error.message, "error");
    return { success: false, error: error.message };
  }
}

async function login() {
  const user = document.getElementById("username").value;
  const pass = document.getElementById("password").value;

  const result = await apiCall("/api/login", {
    username: user,
    password: pass,
  });

  if (result.success) {
    sessionId = result.sessionId;
    username = result.username;
    sequenceNumber = 0; // Reset sequence

    document.getElementById("loginSection").classList.add("hidden");
    document.getElementById("bankingSection").classList.remove("hidden");
    document.getElementById("userDisplay").textContent = username;
    document.getElementById("recipient").value =
      username === "alice" ? "bob" : "alice";

    updateBalanceDisplay(result.balance);
    showAlert("Welcome " + username + "!", "success");

    // DON'T call refreshBalance() here - it messes up the sequence!
    // Just show empty transactions
    document.getElementById("transactionList").innerHTML =
      '<p style="color: #999;">No transactions</p>';
  } else {
    showAlert("Login failed: " + result.error, "error");
  }
}

async function transfer() {
  const to = document.getElementById("recipient").value;
  const amount = parseInt(document.getElementById("amount").value);

  if (!amount || amount <= 0) {
    showAlert("Invalid amount", "error");
    return;
  }

  if (to === username) {
    showAlert("Cannot send to yourself", "error");
    return;
  }

  showAlert("Processing...", "success");

  const result = await apiCall("/api/transfer", {
    sessionId: sessionId,
    to: to,
    amount: amount,
  });

  if (result.success) {
    updateBalanceDisplay(result.newBalance);
    showAlert("Sent $" + amount + " to " + to, "success");
    await refreshBalance();
  } else {
    showAlert("Failed: " + result.error, "error");
  }
}

async function refreshBalance() {
  const data = { sessionId: sessionId };

  if (isSecureMode) {
    data.seq = ++sequenceNumber;
    data.nonce = Date.now().toString(36) + Math.random().toString(36).substr(2);
  }

  const result = await apiCall("/api/balance", data);

  if (result.success) {
    updateBalanceDisplay(result.balance);
    updateTransactionList(result.transactions);
    if (isSecureMode) {
      document.getElementById("seqInfo").textContent =
        "Seq: " + (result.seq || sequenceNumber);
    }
  }
}

function updateBalanceDisplay(balance) {
  document.getElementById("balance").textContent = "$" + balance;
}

function updateTransactionList(transactions) {
  const list = document.getElementById("transactionList");

  if (transactions.length === 0) {
    list.innerHTML = '<p style="color: #999;">No transactions</p>';
    return;
  }

  list.innerHTML = transactions
    .slice()
    .reverse()
    .map((tx) => {
      const isSent = tx.from === username;
      return `
            <div class="transaction ${isSent ? "sent" : "received"}">
                <strong>${isSent ? "Sent" : "Received"}</strong> $${tx.amount}<br>
                <small>${isSent ? "To" : "From"}: ${isSent ? tx.to : tx.from}</small><br>
                <small style="color: #999;">${new Date(tx.timestamp).toLocaleString()}</small>
                ${tx.seq ? '<br><small style="color: #27ae60;">Seq: ' + tx.seq + "</small>" : ""}
            </div>
        `;
    })
    .join("");
}

async function logout() {
  await apiCall("/api/logout", { sessionId: sessionId });
  sessionId = null;
  username = null;
  sequenceNumber = 0;

  document.getElementById("loginSection").classList.remove("hidden");
  document.getElementById("bankingSection").classList.add("hidden");
  showAlert("Logged out", "success");
}

updateMode();
