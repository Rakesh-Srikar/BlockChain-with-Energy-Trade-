require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const { ethers } = require('ethers');

const app = express();
app.use(cors());
app.use(express.json());

const RPC_URL = process.env.RPC_URL || 'http://127.0.0.1:8545';
const CONTRACT_ADDRESS = process.env.CONTRACT_ADDRESS || process.env.ADDRESS || '';
const START_BLOCK = Number(process.env.START_BLOCK || 0);

// load ABI from artifacts if available; fallback to frontend ABI copy
let abi;
try {
  abi = require(path.join(__dirname, '..', 'artifacts', 'contracts', 'EnergyTrade.sol', 'EnergyTrade.json')).abi;
} catch (e) {
  try {
    abi = require(path.join(__dirname, '..', 'frontend', 'src', 'abi', 'EnergyTrade.json')).abi;
  } catch (e2) {
    console.error('ABI not found in artifacts or frontend; API will be limited.');
    abi = null;
  }
}

const provider = new ethers.JsonRpcProvider(RPC_URL);

// Simple in-memory session store: token -> address
const sessions = new Map();

function makeToken() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true, rpc: RPC_URL, contract: CONTRACT_ADDRESS || null });
});

app.get('/api/offers', async (req, res) => {
  if (!abi) return res.status(500).json({ error: 'ABI not available on server' });
  if (!CONTRACT_ADDRESS) return res.status(400).json({ error: 'Contract address not configured on server' });
  try {
    const contract = new ethers.Contract(CONTRACT_ADDRESS, abi, provider);
    const countBn = await contract.nextOfferId();
    const count = Number(countBn);
    const arr = [];
    for (let i = 0; i < count; i++) {
      const o = await contract.offers(i);
      arr.push({
        id: Number(o.id),
        seller: o.seller,
        amount: o.amount.toString(),
        price: o.price.toString(),
        isAvailable: o.isAvailable,
      });
    }
    res.json({ offers: arr });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: String(err) });
  }
});

app.get('/api/events', async (req, res) => {
  if (!abi) return res.status(500).json({ error: 'ABI not available on server' });
  if (!CONTRACT_ADDRESS) return res.status(400).json({ error: 'Contract address not configured on server' });
  try {
    const contract = new ethers.Contract(CONTRACT_ADDRESS, abi, provider);
    const iface = new ethers.Interface(abi);
    const createdFilter = contract.filters.OfferCreated();
    const soldFilter = contract.filters.OfferSold();
    const eventsCreated = await provider.getLogs({ ...createdFilter, fromBlock: START_BLOCK });
    const eventsSold = await provider.getLogs({ ...soldFilter, fromBlock: START_BLOCK });
    const parse = (logs) => logs.map((l) => {
      try { return iface.parseLog(l).args; } catch (e) { return null; }
    }).filter(Boolean);
    res.json({ created: parse(eventsCreated), sold: parse(eventsSold) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: String(err) });
  }
});

// Simple login using wallet signature. Frontend should supply { address, message, signature }
app.post('/api/login', async (req, res) => {
  try {
    const { address, message, signature } = req.body;
    if (!address || !message || !signature) return res.status(400).json({ error: 'address, message and signature required' });
    const recovered = ethers.verifyMessage(message, signature);
    if (recovered.toLowerCase() !== address.toLowerCase()) return res.status(401).json({ error: 'signature mismatch' });
    const token = makeToken();
    sessions.set(token, { address: address.toLowerCase(), created: Date.now() });
    res.json({ token, address: address.toLowerCase() });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: String(err) });
  }
});

const fs = require('fs');
const bcrypt = require('bcryptjs');

// Simple file-backed users store (demo). Stores { email: { passwordHash } }
const USERS_DIR = path.join(__dirname, 'data');
const USERS_FILE = path.join(USERS_DIR, 'users.json');
let users = {};

function loadUsers() {
  try {
    if (!fs.existsSync(USERS_DIR)) fs.mkdirSync(USERS_DIR, { recursive: true });
    if (!fs.existsSync(USERS_FILE)) fs.writeFileSync(USERS_FILE, JSON.stringify({}), 'utf8');
    const raw = fs.readFileSync(USERS_FILE, 'utf8');
    users = JSON.parse(raw || '{}');
  } catch (e) {
    console.error('failed to load users', e);
    users = {};
  }
}

function saveUsers() {
  try {
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf8');
  } catch (e) { console.error('failed to save users', e); }
}

loadUsers();

// Register endpoint
app.post('/api/register', (req, res) => {
  try {
    const { email, password, firstName, lastName, phone, accountType } = req.body || {};
    if (!email || !password) return res.status(400).json({ error: 'email and password required' });
    const addr = (email || '').toLowerCase();
    if (users[addr]) return res.status(409).json({ error: 'user already exists' });
    const hash = bcrypt.hashSync(password, 10);
    users[addr] = {
      passwordHash: hash,
      created: Date.now(),
      profile: {
        firstName: firstName || '',
        lastName: lastName || '',
        phone: phone || '',
        accountType: accountType || 'consumer'
      }
    };
    saveUsers();
    const token = makeToken();
    sessions.set(token, { email: addr, created: Date.now() });
    res.json({ token, email: addr });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: String(err) });
  }
});

// Email login now requires a registered user and password match
app.post('/api/login-email', (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ error: 'email and password required' });
    const addr = (email || '').toLowerCase();
    const u = users[addr];
    if (!u) return res.status(401).json({ error: 'user not found' });
    if (!bcrypt.compareSync(password, u.passwordHash)) return res.status(401).json({ error: 'invalid credentials' });
    const token = makeToken();
    sessions.set(token, { email: addr, created: Date.now() });
    res.json({ token, email: addr });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: String(err) });
  }
});

app.get('/api/me', (req, res) => {
  const auth = req.headers.authorization || '';
  const token = auth.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'no token' });
  const s = sessions.get(token);
  if (!s) return res.status(401).json({ error: 'invalid token' });
  // If this session belongs to an email-backed user, return their profile too
  const out = { ...s };
  if (s.email) {
    const u = users[s.email];
    if (u && u.profile) out.profile = u.profile;
  }
  // return session info (may include address or email and optional profile)
  res.json(out);
});

// Link a wallet address to the currently authenticated user (dev/demo)
app.post('/api/link-wallet', (req, res) => {
  try {
    const auth = req.headers.authorization || '';
    const token = auth.replace('Bearer ', '');
    if (!token) return res.status(401).json({ error: 'no token' });
    const s = sessions.get(token);
    if (!s) return res.status(401).json({ error: 'invalid token' });
    // Only email-registered users can link wallets in this demo
    const email = s.email;
    if (!email) return res.status(403).json({ error: 'session not linked to email account' });
    const { walletAddress } = req.body || {};
    if (!walletAddress) return res.status(400).json({ error: 'walletAddress required' });
    const u = users[email];
    if (!u) return res.status(404).json({ error: 'user not found' });
    if (!u.profile) u.profile = {};
    u.profile.walletAddress = walletAddress.toLowerCase();
    saveUsers();
    res.json({ ok: true, walletAddress: u.profile.walletAddress });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: String(err) });
  }
});

// Account aggregation endpoint: computes simple aggregates for an address
app.get('/api/account/:address', async (req, res) => {
  if (!abi) return res.status(500).json({ error: 'ABI not available on server' });
  if (!CONTRACT_ADDRESS) return res.status(400).json({ error: 'Contract address not configured on server' });
  try {
    const addr = req.params.address.toLowerCase();
    const contract = new ethers.Contract(CONTRACT_ADDRESS, abi, provider);
    const countBn = await contract.nextOfferId();
    const count = Number(countBn);
    const offersMap = new Map();
    for (let i = 0; i < count; i++) {
      const o = await contract.offers(i);
      offersMap.set(Number(o.id), {
        id: Number(o.id), seller: o.seller.toLowerCase(), amount: BigInt(o.amount.toString()), price: BigInt(o.price.toString()), isAvailable: o.isAvailable
      });
    }

    // Query OfferSold events to find buyers
    const iface = new ethers.Interface(abi);
    const soldFilter = contract.filters.OfferSold();
    const soldLogs = await provider.getLogs({ ...soldFilter, fromBlock: START_BLOCK });
    const soldSet = new Set();
    const buyers = [];
    for (const l of soldLogs) {
      try {
        const parsed = iface.parseLog(l);
        const id = Number(parsed.args.id.toString());
        const buyer = parsed.args.buyer.toLowerCase();
        const price = BigInt(parsed.args.price.toString());
        soldSet.add(id);
        buyers.push({ id, buyer, price });
      } catch (e) { }
    }

    let availableEnergy = BigInt(0);
    let soldEnergy = BigInt(0);
    let boughtEnergy = BigInt(0);
    let earnedWei = BigInt(0);
    let spentWei = BigInt(0);

    for (const [id, ofr] of offersMap.entries()) {
      if (ofr.seller === addr) {
        if (soldSet.has(id)) {
          soldEnergy += ofr.amount;
          earnedWei += ofr.price;
        } else if (ofr.isAvailable) {
          availableEnergy += ofr.amount;
        }
      }
    }

    for (const b of buyers) {
      if (b.buyer === addr) {
        const ofr = offersMap.get(b.id);
        if (ofr) {
          boughtEnergy += ofr.amount;
          spentWei += b.price;
        }
      }
    }

    // convert Wh -> kWh
    const toKwh = (whBig) => Number(whBig) / 1000;
    const toEth = (weiBig) => Number(ethers.formatEther(weiBig));

    res.json({
      address: addr,
      availableEnergy_kWh: toKwh(availableEnergy),
      soldEnergy_kWh: toKwh(soldEnergy),
      boughtEnergy_kWh: toKwh(boughtEnergy),
      earnedEth: toEth(earnedWei),
      spentEth: toEth(spentWei)
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: String(err) });
  }
});

const port = process.env.PORT || 4000;
app.listen(port, () => {
  console.log(`EnergyChain backend listening on http://localhost:${port}`);
  console.log(`RPC: ${RPC_URL} CONTRACT:${CONTRACT_ADDRESS || '(none)'}`);
});
