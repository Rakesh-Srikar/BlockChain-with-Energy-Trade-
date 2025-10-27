import React, { useState, useEffect } from 'react';
import { API_BASE } from '../config';
// wallets are not connected from the login page; wallet linking happens after authentication

export default function Login({ onLogin, provider, signer }) {
  const [loading, setLoading] = useState(false);
  const [backendOk, setBackendOk] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showRegister, setShowRegister] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [accountType, setAccountType] = useState('consumer');

  // check backend health on mount
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/api/health`);
        if (!mounted) return;
        setBackendOk(res.ok);
      } catch (e) {
        if (!mounted) return;
        setBackendOk(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  // NOTE: Wallet-based login has been removed from the login page per UX rule:
  // users must create an account and login first; wallet linking can be done
  // from the dashboard after authentication.

  async function handleEmailLogin() {
    setLoading(true);
    try {
      if (!email || !password) {
        alert('Please enter email and password');
        setLoading(false);
        return;
      }
      const resp = await fetch(`${API_BASE}/api/login-email`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json?.error || 'login failed');
      localStorage.setItem('ec_token', json.token);
      // email-login doesn't provide a blockchain address; pass null for addr
      onLogin(null, json.token, provider, null);
    } catch (e) {
      console.error(e);
      alert(e?.message || String(e));
    } finally { setLoading(false); }
  }

  async function handleRegister() {
    setLoading(true);
    try {
      if (!email || !password) {
        alert('Please enter email and password');
        setLoading(false);
        return;
      }
      if (password !== confirm) {
        alert('Passwords do not match');
        setLoading(false);
        return;
      }
      const resp = await fetch(`${API_BASE}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password, firstName, lastName, phone, accountType }) });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json?.error || 'registration failed');
      // store token and consider user logged in
      localStorage.setItem('ec_token', json.token);
      onLogin(null, json.token, provider, null);
    } catch (e) {
      console.error(e);
      alert(e?.message || String(e));
    } finally { setLoading(false); }
  }

  return (
    <div className="login-hero">
      <div className="login-wrap">
        <div className="login-logo">⚡</div>
        <div className="login-card large">
          <h2>Welcome Back</h2>
          <p className="muted">Sign in to your energy trading account</p>

          {showRegister ? (
            <>
              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
                <div className="form-row">
                  <label>First Name</label>
                  <input type="text" placeholder="Enter first name" value={firstName} onChange={(e)=>setFirstName(e.target.value)} />
                </div>
                <div className="form-row">
                  <label>Last Name</label>
                  <input type="text" placeholder="Enter last name" value={lastName} onChange={(e)=>setLastName(e.target.value)} />
                </div>
              </div>
              <div className="form-row">
                <label>Email Address</label>
                <input type="email" placeholder="Enter your email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div className="form-row">
                <label>Phone Number</label>
                <input type="text" placeholder="+91 98765 43210" value={phone} onChange={(e)=>setPhone(e.target.value)} />
              </div>
              <div className="form-row">
                <label>Password</label>
                <input type="password" placeholder="Create a strong password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
              <div className="form-row">
                <label>Confirm Password</label>
                <input type="password" placeholder="Confirm your password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
              </div>

              <div style={{marginTop:8,marginBottom:8}}><label>Account Type</label></div>
              <div style={{display:'flex',gap:10}}>
                <button type="button" className={`btn outline ${accountType==='consumer' ? 'selected' : ''}`} onClick={() => setAccountType('consumer')} style={{flex:1}}>Energy Consumer</button>
                <button type="button" className={`btn outline ${accountType==='producer' ? 'selected' : ''}`} onClick={() => setAccountType('producer')} style={{flex:1}}>Energy Producer</button>
              </div>
              <div style={{marginTop:10}}>
                <label style={{display:'flex',alignItems:'center',gap:8}}><input type="checkbox"/> I agree to the Terms of Service and Privacy Policy</label>
                <label style={{display:'flex',alignItems:'center',gap:8}}><input type="checkbox"/> Subscribe to our newsletter for energy market updates</label>
              </div>
            </>
          ) : (
            <>
              <div className="form-row">
                <label>Email Address</label>
                <input type="email" placeholder="Enter your email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div className="form-row">
                <label>Password</label>
                <input type="password" placeholder="Enter your password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
            </>
          )}
          <div className="row-between" style={{marginBottom:12}}>
            <label style={{display:'flex',alignItems:'center',gap:8}}><input type="checkbox"/> Remember me</label>
            <a href="#" style={{color:'#6b4af0'}}>Forgot password?</a>
          </div>

          <button className="btn gradient" onClick={showRegister ? handleRegister : handleEmailLogin} disabled={loading} style={{width:'100%', padding:12, marginBottom:12}}>{loading ? (showRegister ? 'Creating...' : 'Signing in...') : (showRegister ? 'Create account' : 'Sign In to Dashboard')}</button>

          <div className="or-sep"><span>or</span></div>

          {backendOk === false && <div style={{color:'crimson',marginBottom:10}}>Backend API unreachable at {API_BASE}. Make sure the backend is running.</div>}

          {/* Wallet connect removed from login screen per UX: users must register/login first. */}
          <div style={{textAlign:'center',color:'var(--muted)',marginBottom:8}}>Wallet linking is available after you sign in.</div>

          <div style={{textAlign:'center',marginTop:12,fontSize:13,color:'#717582'}}> {showRegister ? 'Already have an account?' : "Don't have an account?"} <a href="#" style={{color:'#6b4af0'}} onClick={(e)=>{e.preventDefault(); setShowRegister(!showRegister);}}>{showRegister ? 'Sign in' : 'Sign up for free'}</a></div>
        </div>
      </div>
    </div>
  );
}
