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

const sessions = {};
const usedNonces = new Set();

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
  sessions[sessionId] = { username, lastSeq: 0 };

  console.log(`[SECURE SERVER] User logged in: ${username}`);
  res.json({
    success: true,
    sessionId,
    username,
    balance: users[username].balance,
  });
});

// Get balance
app.post("/api/balance", (req, res) => {
  const { sessionId, seq, nonce } = req.body;
  const session = sessions[sessionId];

  if (!session) {
    return res.json({ success: false, error: "Not logged in" });
  }

  if (usedNonces.has(nonce)) {
    console.log(`[SECURE SERVER] BLOCKED REPLAY ATTACK! Nonce: ${nonce}`);
    return res.json({
      success: false,
      error: "REPLAY ATTACK DETECTED! Request already processed.",
    });
  }

  if (seq !== session.lastSeq + 1) {
    console.log(
      `[SECURE SERVER] BLOCKED: Bad sequence number. Expected ${session.lastSeq + 1}, got ${seq}`,
    );
    return res.json({
      success: false,
      error: `Invalid sequence number. Expected ${session.lastSeq + 1}`,
    });
  }

  usedNonces.add(nonce);
  session.lastSeq = seq;

  res.json({
    success: true,
    balance: users[session.username].balance,
    transactions: users[session.username].transactions,
    seq: session.lastSeq,
  });
});

// SECURE: Transfer money
app.post("/api/transfer", (req, res) => {
  const { sessionId, to, amount, seq, nonce } = req.body;
  const session = sessions[sessionId];

  if (!session) {
    return res.json({ success: false, error: "Not logged in" });
  }

  const from = session.username;

  if (usedNonces.has(nonce)) {
    console.log(`[SECURE SERVER] BLOCKED REPLAY ATTACK! Nonce: ${nonce}`);
    return res.json({
      success: false,
      error: "REPLAY ATTACK DETECTED! Request already processed.",
    });
  }

  if (seq !== session.lastSeq + 1) {
    console.log(
      `[SECURE SERVER] BLOCKED: Bad sequence number. Expected ${session.lastSeq + 1}, got ${seq}`,
    );
    return res.json({
      success: false,
      error: `Invalid sequence number. Expected ${session.lastSeq + 1}, got ${seq}`,
    });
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

  usedNonces.add(nonce);
  session.lastSeq = seq;

  users[from].balance -= amount;
  users[to].balance += amount;

  const transaction = {
    id: Math.random().toString(36).substring(2, 10),
    from,
    to,
    amount,
    timestamp: new Date().toISOString(),
    seq,
    nonce,
    secure: true,
  };

  users[from].transactions.push(transaction);
  users[to].transactions.push(transaction);

  console.log(
    `[SECURE SERVER] SECURE TRANSFER: ${from} sent ${amount} credits to ${to} (seq=${seq})`,
  );
  console.log(
    `[SECURE SERVER] ${from} balance: ${users[from].balance}, ${to} balance: ${users[to].balance}`,
  );

  res.json({
    success: true,
    transaction,
    newBalance: users[from].balance,
    seq: session.lastSeq,
  });
});

// Logout
app.post("/api/logout", (req, res) => {
  const { sessionId } = req.body;
  delete sessions[sessionId];
  res.json({ success: true });
});

app.listen(PORT, () => {
  console.log(`[SECURE SERVER] Running on http://localhost:${PORT}`);
  console.log(`[SECURE SERVER] Users: alice/1234, bob/5678`);
  console.log(`[SECURE SERVER] Protected against replay attacks!`);
});
