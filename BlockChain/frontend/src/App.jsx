import React, { useEffect, useState } from "react";
import Dashboard from "./components/Dashboard";
import Login from "./components/Login";
import { ethers } from 'ethers';
import { API_BASE } from './config';

export default function App() {
  const [provider, setProvider] = useState(null);
  const [signer, setSigner] = useState(null);
  const [account, setAccount] = useState(null);
  const [ethBalance, setEthBalance] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('ec_token'));

  useEffect(() => {
    const win = window;
    const raw = win.ethereum || (win.web3 && win.web3.currentProvider) || null;
    if (raw) {
      try {
        const p = new ethers.BrowserProvider(raw);
        setProvider(p);
      } catch (e) {
        setProvider(null);
      }
    }
  }, []);
  // If we already have a token (user previously logged in) try to derive the
  // signer and account from the provider so the UI shows "connected" after reload.
  useEffect(() => {
    // When a token is present, prefer the stored wallet address in the
    // authenticated user's profile. Do NOT auto-populate the account with
    // the browser's currently connected wallet — that value is global to the
    // browser and would appear the same for different users. The user must
    // explicitly click Connect to attach the browser wallet to their session.
    let mounted = true;
    (async () => {
      try {
        if (!provider) return;
        if (token) {
          try {
            const me = await fetch(`${API_BASE}/api/me`, { headers: { Authorization: `Bearer ${token}` } });
            if (me.ok) {
              const j = await me.json();
              if (mounted && j?.profile?.walletAddress) {
                setAccount(j.profile.walletAddress);
              }
            }
          } catch (e) {
            // ignore errors fetching profile
          }
        }
        // NOTE: do NOT call provider.getSigner() here automatically. Only
        // connect the browser wallet when the user explicitly requests it
        // (via the Connect button) to avoid showing the same browser wallet
        // for all authenticated users.
      } catch (e) {
        console.error('post-mount connect', e);
      }
    })();
    return () => { mounted = false; };
  }, [provider, token]);

  // Keep the displayed ETH balance in sync when provider/account change
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        if (!provider || !account) {
          if (mounted) setEthBalance(null);
          return;
        }
        const bal = await provider.getBalance(account);
        const eth = ethers.formatEther(bal || 0n);
        if (mounted) setEthBalance(Number(eth));
      } catch (e) {
        console.error('fetch balance', e);
        if (mounted) setEthBalance(null);
      }
    })();
    return () => { mounted = false; };
  }, [provider, account]);

  async function connectWallet() {
    if (!provider) return alert('No wallet provider found');
    await provider.send('eth_requestAccounts', []);
    const s = await provider.getSigner();
    const addr = await s.getAddress();
    setSigner(s);
    setAccount(addr);
    // Do not mutate the DOM directly; React will render the updated state.
    // If user is authenticated, persist linked wallet to backend for next time
    try {
      if (token) {
        await fetch(`${API_BASE}/api/link-wallet`, { method: 'POST', headers: { 'content-type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ walletAddress: addr }) });
      }
    } catch (e) {
      console.warn('link wallet failed', e);
    }
  }

  // Expand login handler to accept provider and signer so Login can pass
  // the wallet connection it used for signing. This keeps App and Dashboard
  // in sync so the user stays "connected" after signing in.
  function handleLogin(addr, t, p, s) {
    setAccount(addr);
    setToken(t);
    if (p) setProvider(p);
    // set signer to provided signer, or clear it when none provided
    setSigner(s || null);
    // React state (account/token) will drive the header display; avoid direct DOM writes.
    // fetch session/profile so we can detect a saved wallet address and
    // show connected state or prompt to link
    (async () => {
      try {
        if (!t) return;
        const me = await fetch(`${API_BASE}/api/me`, { headers: { Authorization: `Bearer ${t}` } });
        if (!me.ok) return;
        const j = await me.json();
        if (j?.profile?.walletAddress) {
          setAccount(j.profile.walletAddress);
        }
      } catch (e) {
        // ignore
      }
    })();
  }

  function handleLogout() {
    localStorage.removeItem('ec_token');
    setToken(null);
    setAccount(null);
    setSigner(null);
    setEthBalance(null);
  }

  // Always render the same header so wallet status is a single source of truth.
  return (
    <div className="app-root">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand"><div className="logo">⚡</div><div className="brand-text">EnergyChain</div></div>
          <div className="wallet-status">
            <div id="wallet-id" title={account && signer ? account : ''}>
              {signer && account ? `Wallet: ${account.slice(0,6)}...${account.slice(-4)}` : account ? 'Saved wallet linked' : 'Not connected'}
              {ethBalance !== null && signer && account ? ` (${ethBalance.toFixed(4)} ETH)` : ''}
            </div>
            <div className="connected-dot" style={{background: signer ? '#3ee07e' : account ? '#8ab2ff' : '#bbb'}} />
            {/* Show Connect when authenticated and browser wallet is not attached (signer missing). */}
            {token && !signer ? (
              <button className="btn" onClick={connectWallet} style={{marginLeft:12}}>Connect</button>
            ) : signer ? (
              <button className="btn" disabled style={{marginLeft:12, opacity:0.9}}>Connected</button>
            ) : null}
            {token && <button className="btn" onClick={handleLogout} style={{marginLeft:8}}>Logout</button>}
          </div>
        </div>
      </header>
      <main className="container">
        {!token ? (
          <Login onLogin={handleLogin} provider={provider} signer={signer} />
        ) : (
          <Dashboard provider={provider} signer={signer} account={account} token={token} />
        )}
      </main>
    </div>
  );
}
