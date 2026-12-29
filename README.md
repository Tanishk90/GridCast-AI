# GridCast AI – Electricity Demand Forecasting

GridCast AI is a full-stack machine learning dashboard that predicts hourly electricity demand (MW) for the next 24 hours, flags abnormal consumption spikes and drops, and evaluates an **XGBoost Regressor** against a **Same-Hour-Yesterday** baseline using leak-free chronological splits.

---

## Tech Stack

- **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS, Recharts (`frontend/`)
- **Backend:** Python, FastAPI, Pandas, NumPy, scikit-learn, XGBoost (`backend/`)
- **Testing:** `pytest` + `httpx` / FastAPI `TestClient`
- **Deployment:** Vercel (frontend) & Render (backend)

---

## Key Features

1. **24-Hour Forecast Dashboard (`/`)**
   - KPI summary cards for Latest Observed Demand, Predicted Peak Demand, Expected Peak Hour, and Last Data Update.
   - Interactive chart toggling between **History + Forecast Overlay**, **Next 24h Forecast**, and **Historical Only**, with optional **Same-Hour-Yesterday Baseline** overlay.
   - Ships with a reproducible 90-day synthetic hourly demo dataset (`Demo Data` badge) so it works immediately with zero API keys.

2. **Validated CSV Upload & Sample Export**
   - Accepts CSV files with `timestamp`, `demand_mw`, and optional `temperature_c`.
   - Validates missing values, unparseable timestamps, duplicate timestamps, continuous 1-hour intervals, unit formatting/bounds, and minimum history length (168 hours / 7 days).
   - Displays itemized, actionable validation errors on invalid files.

3. **Leak-Free Forecasting & Weather Fallback**
   - Splits data strictly chronologically: **70% Train / 15% Validation / 15% Test**.
   - Engineers strictly causal features (`hour`, `day_of_week`, `is_weekend`, cyclical hour sine/cosine, `lag_1`, `lag_2`, `lag_24`, `lag_48`, `rolling_mean_24`, and optional `temperature_c`).
   - Evaluates both the Baseline and XGBoost in **24-hour recursive blocks** so future demand and future observed weather never leak into training or evaluation.
   - When future weather forecasts are unavailable, uses a clearly labeled **trailing 7-day same-hour historical temperature fallback**.

4. **Contextual Anomaly Detection (`/anomalies`)**
   - Computes expected demand ranges per `(hour, Weekday/Weekend)` using robust Median ± 2.8×MAD statistics.
   - Lists timestamp, observed demand, expected range, percentage deviation, and a clear explanation for every high spike or low drop.

5. **Historical Explorer (`/history`) & Model Performance (`/model`)**
   - Inspect historical demand across 48h, 7d, 30d, or full-dataset windows.
   - Compare Validation and Held-Out Test MAE & RMSE for XGBoost vs Baseline transparently (always reporting whichever model performs better).

---

## Project Structure

```text
GridCast AI/
├── backend/
│   ├── app/
│   │   ├── data/demo_data.py        # Reproducible synthetic hourly generator
│   │   ├── services/
│   │   │   ├── validation.py        # CSV schema, timestamp, unit & duplicate checks
│   │   │   ├── forecasting.py       # Chronological split, XGBoost + recursive eval
│   │   │   └── anomaly.py           # Contextual Median/MAD anomaly detection
│   │   ├── config.py                # Env settings (CORS, horizon, demo days)
│   │   ├── schemas.py               # Pydantic response models
│   │   ├── state.py                 # Active dataset & model container
│   │   └── main.py                  # FastAPI endpoints & CORS middleware
│   ├── tests/                       # pytest unit & integration tests
│   ├── train.py                     # Standalone CLI training & evaluation script
│   ├── pyproject.toml               # pytest configuration
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── app/                     # Next.js routes: /, /history, /anomalies, /model
│   │   ├── components/              # Navbar, ForecastChart, CsvUploadModal, StateViews
│   │   └── lib/                     # Typed API client, formatters, TypeScript types
│   ├── package.json
│   ├── vercel.json
│   └── .env.example
├── .env.example
├── render.yaml
└── README.md
```

---

## Local Setup & Commands

### 1. Configure Environment Variables

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

### 2. Backend Setup & Run

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Interactive API documentation is available at `http://localhost:8000/docs`.

### 3. Frontend Setup & Run

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

---

## Standalone Model Training (CLI)

To train and inspect evaluation metrics directly from the terminal:

```bash
cd backend
.venv/bin/python train.py
# Or evaluate on your own CSV:
.venv/bin/python train.py --csv /path/to/demand.csv
```

---

## Testing & Build Verification

### Backend Tests (`pytest`)

```bash
cd backend
.venv/bin/pytest -v
```

### Frontend Typecheck, Lint & Production Build

```bash
cd frontend
npm run lint
npm run build
```

---

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/health` | Service status, active data source, row count, model readiness |
| `GET` | `/api/forecast` | Summary KPIs, trailing history, and next 24h predicted demand |
| `GET` | `/api/history` | Historical observations and summary statistics |
| `GET` | `/api/anomalies` | Flagged high/low demand events with expected ranges and reasons |
| `GET` | `/api/metrics` | Chronological split info, MAE/RMSE vs baseline, feature importances |
| `POST` | `/api/upload` | Validate CSV upload, retrain model, and refresh forecasts |
| `POST` | `/api/demo/reset` | Restore synthetic demo dataset and retrain |
| `GET` | `/api/demo/csv` | Download the synthetic demo dataset as a CSV template |

---

## Deployment (Render + Vercel)

### Step 1: Deploy Backend on Render

1. Push this repository to GitHub.
2. In the Render dashboard, click **New + → Blueprint** (uses `render.yaml`) or **New + → Web Service** pointing to your repo with:
   - **Root Directory:** `backend`
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - **Health Check Path:** `/health`
3. Set `ALLOWED_ORIGINS` initially to `http://localhost:3000` (you will update it with your Vercel URL after Step 2).
4. Copy your deployed Render URL (e.g., `https://gridcast-ai-backend.onrender.com`).

### Step 2: Deploy Frontend on Vercel

1. In the Vercel dashboard, click **Add New → Project** and import your GitHub repo.
2. Set **Root Directory** to `frontend`.
3. Add environment variable:
   - `NEXT_PUBLIC_API_URL` = `https://gridcast-ai-backend.onrender.com` (no trailing slash)
4. Click **Deploy** and copy your Vercel URL (e.g., `https://gridcast-ai.vercel.app`).

### Step 3: Connect CORS

1. Go back to your Render Web Service → **Environment**.
2. Set `ALLOWED_ORIGINS` to `https://gridcast-ai.vercel.app,http://localhost:3000`.
3. Save changes so Render restarts with your Vercel origin allowed.
