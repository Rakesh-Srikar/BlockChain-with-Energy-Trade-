import React, { useEffect, useState } from "react";
import { API_BASE } from '../config';
import { ethers } from "ethers";
import abi from "../abi/EnergyTrade.json";
import contractConfig from "../contractAddress.json";

function formatEth(val) {
  try {
    return ethers.formatEther(val);
  } catch (e) {
    return "0";
  }
}

export default function Dashboard({ provider: parentProvider, signer: parentSigner, account: parentAccount, token }) {
  const [provider, setProvider] = useState(parentProvider || null);
  const [signer, setSigner] = useState(parentSigner || null);
  const [account, setAccount] = useState(parentAccount || null);
  const [contract, setContract] = useState(null);
  const [offers, setOffers] = useState([]);

  // UI form states
  const [buyAmount, setBuyAmount] = useState(150);
  const [sellAmount, setSellAmount] = useState(200);
  const [pricePerKwh, setPricePerKwh] = useState("6.78");

  // Local recent transactions (sample entries to match screenshot)
  const [transactions, setTransactions] = useState([
    { id: 1, type: "Buy", amount: "150.0 kWh", price: "₹6.75/kWh", status: "Completed", time: "2 hours ago" },
    { id: 2, type: "Sell", amount: "200.0 kWh", price: "₹6.80/kWh", status: "Pending", time: "5 hours ago" },
  ]);
  const [notification, setNotification] = useState(null);
  // tracked balances shown in the UI
  const [energyBalance, setEnergyBalance] = useState(0);
  const [tokenBalance, setTokenBalance] = useState('₹0 (≈ 0 ETH)');

  function showNotification(message, kind = "info", timeout = 4000) {
    setNotification({ message, kind });
    if (timeout) {
      setTimeout(() => setNotification(null), timeout);
    }
  }

  useEffect(() => {
    // Keep local provider/signer/account in sync with props from App.
    // If the parent doesn't provide them, attempt to use window.ethereum.
    let mounted = true;
    async function sync() {
      try {
        if (mounted) {
          if (parentProvider && parentProvider !== provider) setProvider(parentProvider);
          if (parentSigner && parentSigner !== signer) setSigner(parentSigner);
          if (parentAccount && parentAccount !== account) setAccount(parentAccount);
        }
        // NOTE: Do NOT auto-create a signer from the browser provider here.
        // Auto-attaching the browser wallet causes the same wallet to appear
        // for different authenticated users without a user gesture. The
        // app should only attach the browser signer when the user explicitly
        // clicks Connect.
      } catch (e) {
        console.error('sync error', e);
      }
    }
    sync();
    return () => { mounted = false; };
  }, [parentProvider, parentSigner, parentAccount]);

  useEffect(() => {
    if (provider && contractConfig?.address && contractConfig.address !== "0x0000000000000000000000000000000000000000") {
      const c = new ethers.Contract(contractConfig.address, abi.abi, provider);
      setContract(c);
    } else {
      setContract(null);
    }
  }, [provider]);

  async function connectWallet() {
    if (!provider) return showNotification("Install MetaMask or another wallet.", "error");
    try {
      await provider.send('eth_requestAccounts', []);
      const s = await provider.getSigner();
      const addr = await s.getAddress();
      setSigner(s);
      setAccount(addr);
      const el = document.getElementById('wallet-id');
      if (el) el.textContent = `Wallet: ${addr.slice(0,6)}...${addr.slice(-4)}`;
      showNotification('Wallet connected', 'success');
    } catch (e) {
      console.error(e);
      showNotification('Failed to connect wallet', 'error');
    }
  }

  async function refreshOffers() {
    if (!contract) return;
    try {
      const count = await contract.nextOfferId();
      const n = Number(count);
      const arr = [];
      for (let i = 0; i < n; i++) {
        const o = await contract.offers(i);
        arr.push({
          id: Number(o.id),
          seller: o.seller,
          amount: o.amount.toString(),
          price: o.price.toString(),
          isAvailable: o.isAvailable,
        });
      }
      setOffers(arr);
    } catch (e) {
      console.error(e);
    }
  }

  async function handlePlaceSellOrder(e) {
    e && e.preventDefault();
    if (!contract || !signer) return showNotification("Connect wallet to place an order.", "error");
    try {
      const c = contract.connect ? contract.connect(signer) : contract;
      // compute amount in Wh (contract expects Wh). UI takes kWh.
      const amountKwh = Number(sellAmount);
      if (isNaN(amountKwh) || amountKwh <= 0) return showNotification('Invalid sell amount', 'error');
      // Don't allow placing a sell order if the user's energy balance is insufficient
      if (Number(energyBalance) < amountKwh) return showNotification('Insufficient energy balance to place sell order', 'error');
      const amountWh = BigInt(Math.round(amountKwh * 1000));
      // pricePerKwh is assumed to be in ETH here. Compute total ETH and convert to wei.
      const pricePerKwhEth = Number(pricePerKwh);
      if (isNaN(pricePerKwhEth) || pricePerKwhEth <= 0) return showNotification('Invalid price per kWh', 'error');
      const totalEth = pricePerKwhEth * amountKwh; // ETH
      const priceWei = ethers.parseEther(totalEth.toString());
      const tx = await c.createOffer(amountWh, priceWei);
      await tx.wait();
      await refreshOffers();
      // update transactions and balances via backend
      setTransactions((t) => [ { id: Date.now(), type: 'Sell', amount: `${sellAmount}.0 kWh`, price: `${pricePerKwh} ETH/kWh`, status: 'Pending', time: 'just now' }, ...t ]);
      showNotification('Sell order placed on-chain', 'success');
      if (account) fetchAccount();
    } catch (err) {
      console.error(err);
      showNotification(err?.message || String(err), "error");
    }
  }

  // Place buy order locally (UI-only) — real buy should target an offer using handleBuy
  async function handlePlaceBuyOrder(e) {
    e && e.preventDefault();
    // require connected wallet for buy orders (buying implies spending funds)
    if (!signer) {
      showNotification('Connect wallet to place a buy order', 'error');
      return;
    }
    // Basic ETH balance check: ensure wallet has some ETH before allowing buy.
    try {
      // Resolve address to check balance for
      const addr = account || (signer && (await signer.getAddress()));
      if (addr) {
        let balBI = null;
        // Preferred: provider.getBalance (works with BrowserProvider)
        if (provider && typeof provider.getBalance === 'function') {
          const bal = await provider.getBalance(addr);
          // bal may be bigint or object with _hex
          if (typeof bal === 'bigint') balBI = bal;
          else if (typeof bal === 'string') balBI = BigInt(bal);
          else if (bal && bal._hex) balBI = BigInt(bal._hex);
        } else if (window.ethereum && window.ethereum.request) {
          // Fallback: use RPC eth_getBalance
          try {
            const hex = await window.ethereum.request({ method: 'eth_getBalance', params: [addr, 'latest'] });
            balBI = BigInt(hex);
          } catch (err) {
            console.error('eth_getBalance failed', err);
          }
        }

        if (balBI !== null && balBI === 0n) {
          showNotification('Insufficient ETH balance in wallet to place buy order', 'error');
          return;
        }
      }
    } catch (err) {
      // if balance check fails for any reason, log and allow UI flow to continue
      console.error('balance check failed', err);
    }
    setTransactions((t) => [
      { id: Date.now(), type: "Buy", amount: `${buyAmount}.0 kWh`, price: `₹${pricePerKwh}/kWh`, status: "Completed", time: "just now" },
      ...t,
    ]);
    showNotification("Buy order placed (UI)", "success");
    if (account) fetchAccount();
  }

  async function handleBuy(offer) {
    if (!contract || !signer) return showNotification("Connect wallet and ensure contract is available.", "error");
    try {
      const c = contract.connect ? contract.connect(signer) : contract;
      const price = BigInt(offer.price);
      const tx = await c.buyEnergy(offer.id, { value: price });
      await tx.wait();
      await refreshOffers();
      setTransactions((t) => [ { id: Date.now(), type: 'Buy', amount: `${offer.amount} kWh`, price: `ETH ${formatEth(offer.price)}`, status: 'Completed', time: 'just now' }, ...t ]);
      showNotification('Offer bought', 'success');
      if (account) fetchAccount();
    } catch (err) {
      console.error(err);
      showNotification(err?.message || String(err), "error");
    }
  }

  async function fetchAccount() {
    try {
      const res = await fetch(`${API_BASE}/api/account/${account}`);
      if (!res.ok) return;
      const json = await res.json();
      if (json) {
        setEnergyBalance(json.availableEnergy_kWh || 0);
        // token balance approximated as earned - spent
        const tokenBal = (json.earnedEth || 0) - (json.spentEth || 0);
        setTokenBalance(`₹${(tokenBal * 80).toFixed(2)} (≈ ${tokenBal.toFixed(6)} ETH)`);
      }
    } catch (e) { console.error(e); }
  }

  // fetch account information when account (address) becomes available
  useEffect(() => {
    if (account) fetchAccount();
  }, [account]);

  useEffect(() => {
    if (contract) {
      refreshOffers();
    } else {
      // if no contract client-side, try backend API for offers (faster for read-only)
      (async function loadOffers() {
        try {
          const resp = await fetch(`${API_BASE}/api/offers`);
          if (!resp.ok) return;
          const json = await resp.json();
          if (json?.offers) setOffers(json.offers);
        } catch (e) {
          // fallback to localhost
          try {
            const resp2 = await fetch('http://localhost:4000/api/offers');
            if (!resp2.ok) return;
            const j2 = await resp2.json();
            if (j2?.offers) setOffers(j2.offers);
          } catch (e2) { }
        }
      })();
    }
  }, [contract]);

  return (
    <div className="dashboard">
      <div className="cards">
        <div className="card card-large">
          <div className="card-header">Energy Balance</div>
          <div className="card-body">
            <div className="big">{energyBalance.toFixed(1)} kWh</div>
            <div className="muted">Available for trading</div>
          </div>
        </div>

        <div className="card card-large">
          <div className="card-header">Token Balance</div>
          <div className="card-body">
            <div className="big green">{tokenBalance}</div>
            <div className="muted">EnergyCoins (ENC) — approximated from on-chain events</div>
          </div>
        </div>

        <div className="card card-large">
          <div className="card-header">Market Price</div>
          <div className="card-body">
            <div className="big purple">₹{pricePerKwh}/kWh</div>
            <div className="muted small">+2.3% today</div>
          </div>
        </div>
      </div>

      <div className="trade-row">
        <div className="trade-panel buy-panel">
          <div className="panel-inner">
            <h3>Buy Energy</h3>
            <form onSubmit={handlePlaceBuyOrder}>
              <label>Amount (kWh)</label>
              <input type="number" value={buyAmount} onChange={(e) => setBuyAmount(Number(e.target.value))} />

              <label>Price per kWh (₹)</label>
              <input type="text" value={pricePerKwh} onChange={(e) => setPricePerKwh(e.target.value)} />

              <div className="summary">
                <div>Total Cost: <strong>₹{(Number(pricePerKwh) * Number(buyAmount)).toFixed(2)}</strong></div>
                <div>Transaction Fee: <strong>₹2.50</strong></div>
              </div>

              <div className="actions">
                {!signer && <button type="button" className="btn outline" onClick={connectWallet}>Connect Wallet</button>}
                <button type="submit" className="btn buy" onClick={handlePlaceBuyOrder} disabled={!signer}>{!signer ? 'Connect to Buy' : 'Place Buy Order'}</button>
              </div>
            </form>
          </div>
        </div>

        <div className="trade-panel sell-panel">
          <div className="panel-inner">
            <h3>Sell Energy</h3>
            <form onSubmit={(e) => { e.preventDefault(); handlePlaceSellOrder(); }}>
              <label>Amount (kWh)</label>
              <input type="number" value={sellAmount} onChange={(e) => setSellAmount(Number(e.target.value))} />

              <label>Price per kWh (₹)</label>
              <input type="text" value={pricePerKwh} onChange={(e) => setPricePerKwh(e.target.value)} />

              <div className="summary">
                <div>Total Revenue: <strong>₹{(Number(pricePerKwh) * Number(sellAmount)).toFixed(2)}</strong></div>
                <div>Transaction Fee: <strong>₹2.50</strong></div>
              </div>

              <div className="actions">
                <button type="submit" className="btn sell">Place Sell Order</button>
              </div>
            </form>
          </div>
        </div>
      </div>

      <div className="recent">
        <h3>Recent Transactions</h3>
        <div className="table">
          <div className="thead">
            <div>Type</div>
            <div>Amount</div>
            <div>Price</div>
            <div>Status</div>
            <div>Time</div>
          </div>
          <div className="tbody">
            {transactions.map((t) => (
              <div key={t.id} className="tr">
                <div className={`type ${t.type.toLowerCase()}`}>{t.type}</div>
                <div>{t.amount}</div>
                <div>{t.price}</div>
                <div><span className={`badge ${t.status === 'Completed' ? 'badge-completed' : 'badge-pending'}`}>{t.status}</span></div>
                <div>{t.time}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
      {notification && (
        <div className="toast-wrap">
          <div className={`toast ${notification.kind || 'info'}`}>{notification.message}</div>
        </div>
      )}
    </div>
  );
}
