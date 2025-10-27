# EnergyChain — BlockChain-with-Energy-Trade-

This repository contains a demo energy trading dApp (frontend + backend) and Solidity contracts used for local development and testing. It includes a simple Express backend (with a small file-backed user store for demo purposes), a React frontend (Vite), and smart contracts intended to run on a local Hardhat node.

WARNING: This project uses a JSON file for user persistence and an in-memory session map. These are demonstration conveniences only — do NOT use this setup in production.

## Quick start (Windows)

Prerequisites
- Node.js 18+ and npm
- Git
- Optional: MetaMask (browser extension) for wallet testing

1. Clone the repository

   git clone https://github.com/Rakesh-Srikar/BlockChain-with-Energy-Trade-.git
   cd "BlockChain-with-Energy-Trade-/BlockChain"

2. Install dependencies

   # Backend
   cd backend
   npm install

   # Frontend
   cd ../frontend
   npm install

3. Start a local blockchain (Hardhat)

   # from the repository root
   npx hardhat node

4. (Optional) Deploy contracts to local node

   # adjust script path if needed
   npx hardhat run --network localhost scripts/deploy.js

   If deployed, update `frontend/src/contractAddress.json` or `backend/.env` with the deployed contract address.

5. Start the backend

   cd backend
   # create .env from example if needed
   copy .env.example .env
   # edit .env to set RPC_URL and CONTRACT_ADDRESS if required
   node index.js

   Backend health: http://localhost:4000/api/health

6. Start the frontend

   cd ../frontend
   npm run dev

   Open http://localhost:5173

## Features
- Email/password registration and login (demo, bcrypt hashed). Users are persisted to `backend/data/users.json`.
- Wallet linking: after login users can Connect their MetaMask wallet; the app will POST to `/api/link-wallet` to save the address in the user's profile.
- Dashboard shows energy balance, token balance (approx), buy/sell forms and recent transactions (mix of on-chain reads and UI state).

## Important files
- `backend/index.js` — Express API, registration/login, link-wallet, account aggregation
- `backend/data/users.json` — demo user store (email -> passwordHash + profile)
- `frontend/src/App.jsx` — top-level app and wallet connect logic
- `frontend/src/components/Login.jsx` — login and registration UI
- `frontend/src/components/Dashboard.jsx` — dashboard UI and offers
- `frontend/src/App.css` — global styles and spacing (uses CSS variables)
- `contracts/` — solidity contracts (Lock.sol, EnergyTrade.sol)

## Dev notes & security
- Sessions are kept in-memory in the backend (Map). Restarting the server will invalidate sessions.
- Passwords are hashed with bcrypt but storing them in a JSON file is for local development only.
- For production: use a real database, persistent sessions/JWT, and secure secrets handling.

## Tests
- If you need to run smart-contract tests:

  npx hardhat test

Make sure a local node is running or the test runner will start one.

## Git workflow recommendation
- Create feature branches (feature/..., fix/...), push them and open PRs into `main` for review.

## Troubleshooting
- `fatal: not a git repository`: make sure you're inside the repo root (folder containing `.git`). Use `git -C "<path>" status` from any location to target a repo path.
- MetaMask doesn't prompt: ensure the extension is installed and unlocked. The app only prompts on a user gesture (Connect button).

## Contributors
If you want to contribute, create a branch, make your changes, and open a PR. Ping the maintainer for review.

---
Generated README — includes setup steps for Windows and quick developer guidance; update it as your project evolves.
# Sample Hardhat Project

This project demonstrates a basic Hardhat use case. It comes with a sample contract, a test for that contract, and a Hardhat Ignition module that deploys that contract.

Try running some of the following tasks:

```shell
npx hardhat help
npx hardhat test
REPORT_GAS=true npx hardhat test
npx hardhat node
npx hardhat ignition deploy ./ignition/modules/Lock.js
```
