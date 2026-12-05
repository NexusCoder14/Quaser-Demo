# RecoverIQ — Loan Recovery Demo (India)

Hackathon demo web app for loan recovery in India.
**Demo - synthetic data**: All borrowers, agents, transcripts, messages, and payments are synthetic.

## Stack
- **Frontend**: React + Vite + Tailwind CSS (`frontend/`)
- **Backend**: Python FastAPI (`backend/`)
- **Database**: SQLite with SQLAlchemy (`backend/recoveriq.db`)
- **Single Deployable Service**: FastAPI serves the built React app from `frontend/dist`

## Local Run Steps
1. Install backend dependencies:
   ```powershell
   python -m pip install -r backend/requirements.txt
   ```
2. Install frontend dependencies & build:
   ```powershell
   cd frontend
   npm.cmd install
   npm.cmd run build
   cd ..
   ```
3. Run the unified FastAPI server:
   ```powershell
   python -m uvicorn main:app --app-dir backend --host 127.0.0.1 --port 8000
   ```
4. Open `http://127.0.0.1:8000` in your browser.

## Automated Tests
```powershell
python -m pytest backend/test_recoveriq.py -v
```

## Render Deployment Steps
1. Create a new **Web Service** on Render connected to this repository.
2. **Build Command**:
   ```bash
   pip install -r backend/requirements.txt && cd frontend && npm install && npm run build
   ```
3. **Start Command**:
   ```bash
   uvicorn main:app --app-dir backend --host 0.0.0.0 --port $PORT
   ```
4. Optional environment variables:
   - `WEBHOOK_SECRET`: HMAC secret for payment webhooks (defaults to `recoveriq-demo-secret-key`).

## What Is Simulated
- **Seed Data**: 20 fictional borrowers in Mumbai & Pune (`LN-1001` and `LN-1002` have identical overdue amount and DPD) and 4 agents.
- **Role Switcher**: Demo-only role switcher (`Agent`, `L2 Manager`, `L1 Manager`, `Executive`) without passwords; backend enforces permissions via `X-Role` header.
- **Voice Transcripts**: Sample Hindi and Marathi transcript buttons (no external speech-to-text API).
- **Time & Next-Day Simulation**: `Simulate time` control (IST hour) and `Simulate next day` button for testing contact guard and promise escalation.
- **Outbox & Payment Gateway**: Simulated SMS/WhatsApp/Email outbox and mock payment gateway sending HMAC-SHA256 signed webhooks.
- **Assumed Costs**: Dashboard cost per ₹100 recovered uses assumed unit costs (₹15/call, ₹250/visit, ₹2/message).
