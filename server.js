const express = require("express");
const bodyParser = require("body-parser");
const cors = require("cors");
const path = require("path");

const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(express.static("public"));

// "Database"
const users = {
  alice: { password: "1234", balance: 1000, transactions: [] },
  bob: { password: "5678", balance: 1000, transactions: [] },
};

const sessions = {}; // sessionId -> username

// Helper to generate session ID
function generateSessionId() {
  return Math.random().toString(36).substring(2, 15);
}

// Login
app.post("/api/login", (req, res) => {
  const { username, password } = req.body;

  if (!users[username]) {
    return res.json({ success: false, error: "User not found" });
  }

  if (users[username].password !== password) {
    return res.json({ success: false, error: "Invalid password" });
  }

  const sessionId = generateSessionId();
  sessions[sessionId] = username;

  console.log(`[SERVER] User logged in: ${username}`);
  res.json({
    success: true,
    sessionId,
    username,
    balance: users[username].balance,
  });
});

// Get balance
app.post("/api/balance", (req, res) => {
  const { sessionId } = req.body;
  const username = sessions[sessionId];

  if (!username) {
    return res.json({ success: false, error: "Not logged in" });
  }

  res.json({
    success: true,
    balance: users[username].balance,
    transactions: users[username].transactions,
  });
});

// VULNERABLE: Transfer money (NO SEQUENCE NUMBER CHECK!)
app.post("/api/transfer", (req, res) => {
  const { sessionId, to, amount } = req.body;
  const from = sessions[sessionId];

  if (!from) {
    return res.json({ success: false, error: "Not logged in" });
  }

  if (!users[to]) {
    return res.json({ success: false, error: "Recipient not found" });
  }

  if (amount <= 0) {
    return res.json({ success: false, error: "Invalid amount" });
  }

  if (users[from].balance < amount) {
    return res.json({ success: false, error: "Insufficient funds" });
  }

  // Process transfer
  users[from].balance -= amount;
  users[to].balance += amount;

  const transaction = {
    id: Math.random().toString(36).substring(2, 10),
    from,
    to,
    amount,
    timestamp: new Date().toISOString(),
    vulnerable: true,
  };

  users[from].transactions.push(transaction);
  users[to].transactions.push(transaction);

  console.log(`[SERVER] TRANSFER: ${from} sent ${amount} credits to ${to}`);
  console.log(
    `[SERVER] ${from} balance: ${users[from].balance}, ${to} balance: ${users[to].balance}`,
  );

  res.json({
    success: true,
    transaction,
    newBalance: users[from].balance,
  });
});

// Logout
app.post("/api/logout", (req, res) => {
  const { sessionId } = req.body;
  delete sessions[sessionId];
  res.json({ success: true });
});

app.listen(PORT, () => {
  console.log(`[VULNERABLE SERVER] Running on http://localhost:${PORT}`);
  console.log(`[VULNERABLE SERVER] Users: alice/1234, bob/5678`);
  console.log(`[VULNERABLE SERVER] WARNING: No replay protection!`);
});
