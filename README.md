# QuantAlpha Trading Bot - Web Interface

Modern web-based interface for the QuantAlpha algorithmic trading bot. Run backtests, visualize results, and compare strategies through an interactive dashboard.

![Status](https://img.shields.io/badge/status-beta-yellow)
![Python](https://img.shields.io/badge/python-3.11+-blue)
![FastAPI](https://img.shields.io/badge/FastAPI-0.109-green)

## Features

- **Interactive Configuration**: Configure backtest parameters, strategy weights, and risk settings through web forms
- **Real-time Progress**: Watch backtests run with live progress updates via WebSocket
- **Interactive Charts**: View results with Plotly-powered interactive visualizations (no more static PNGs!)
- **Results Comparison**: Compare multiple backtest side-by-side
- **Strategy Management**: Adjust weights for Volume Profile, Orderflow, FVG, Technical Analysis, ML Patterns, and News Sentiment
- **Data Export**: Export results as JSON or CSV for further analysis
- **Persistent Storage**: All backtest results saved to SQLite database for history
- **Docker Ready**: Deploy with a single command using Docker Compose

## Quick Start

### Option 1: Docker (Recommended)

```bash
cd trading_bot/webapp
docker-compose up -d
```

Then open browser to: **http://localhost:8000/app**

### Option 2: Python Virtual Environment

```bash
cd trading_bot/webapp

# Create virtual environment
python -m venv venv

# Activate (Windows)
venv\Scripts\activate
# (or on Linux/Mac)
# source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Run the backend
python backend/main.py
```

Open browser to: **http://localhost:8000/app**

### Option 3: Deploy Online (Cloud)

Want to host this online? See **DEPLOY.md** for step-by-step instructions to deploy to Render.com (free tier available).

Quick summary:
- **Render.com** (all-in-one): Deploy single service hosting both frontend + backend
- **Split**: Frontend on Netlify + Backend on Render.com

Run `DEPLOY.bat` for interactive guidance.

## Architecture

```
webapp/
├── backend/
│   ├── main.py           # FastAPI application
│   └── (uses existing trading_bot modules)
├── frontend/
│   ├── index.html        # Main HTML structure
│   ├── app.js           # JavaScript application logic
│   └── styles.css       # Custom styling
├── data/                # Cached data (persisted)
├── reports/             # Generated reports
├── logs/               # Application logs
├── requirements.txt    # Python dependencies
├── Dockerfile          # Container image definition
└── docker-compose.yml  # Orchestration
```

## Technology Stack

- **Backend**: FastAPI (async), SQLite
- **Frontend**: Bootstrap 5, Plotly.js, Vanilla JavaScript
- **Data**: Pandas, NumPy
- **Trading Engine**: Existing QuantAlpha modules (backtest, strategies, indicators, etc.)

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/` | GET | Health check |
| `/api/backtests` | GET | List all backtests |
| `/api/backtests` | POST | Create and run new backtest |
| `/api/backtests/{id}` | GET | Get specific backtest results |
| `/api/backtests/compare` | POST | Compare multiple backtests |
| `/api/config/default` | GET | Get default configuration |
| `/ws/backtest/{id}` | WS | WebSocket for real-time progress |
| `/app` | GET | Serve web interface |
| `/static/*` | GET | Serve static assets |

## Usage Guide

### Running a Backtest

1. Configure parameters in the left sidebar:
   - **Symbol**: Any Yahoo Finance or CCXT symbol (e.g., BTC/USDT, AAPL, SPY)
   - **Date Range**: Start and end dates
   - **Timeframe**: 1m, 5m, 15m, 1h, 4h, 1d
   - **Strategy Weights**: Adjust the sliders (must sum to 100%)
   - **Risk Settings**: Position size, max drawdown limit
   - **Backtest Settings**: Initial capital, commission, slippage

2. Click **"Run Backtest"**

3. Watch the progress bar update in real-time

4. View results in interactive charts:

   - **Equity Curve**: Portfolio value over time with drawdown
   - **Signals**: Price chart with buy/sell markers
   - **Drawdown**: Detailed drawdown analysis
   - **Trades**: P&L distribution and trade statistics
   - **Monthly Returns**: Heatmap of monthly performance

### Understanding Metrics

- **Total Return**: Overall percentage gain/loss
- **Sharpe Ratio**: Risk-adjusted returns (higher is better, >1 is good)
- **Max Drawdown**: Worst peak-to-trough decline
- **Win Rate**: Percentage of winning trades
- **Profit Factor**: Gross profit / gross loss (should be >1.5)
- **Total Trades**: Number of executed trades (need >30 for statistical significance)

### Comparing Results

1. View "Previous Backtests" in sidebar
2. Click on any previous backtest to reload results
3. To compare multiple, use the Comparison feature (coming soon)

## Configuration

The web app uses the existing `config/settings.py` structure. All defaults are loaded automatically.

You can edit `/trading_bot/config/settings.py` to change default parameters for indicators, risk management, etc.

## Database Schema

Results are stored in `webapp/backtest_results.db` (SQLite):

```sql
CREATE TABLE backtests (
    id TEXT PRIMARY KEY,
    name TEXT,
    symbol TEXT,
    start_date TEXT,
    end_date TEXT,
    timeframe TEXT,
    config_json TEXT,
    status TEXT,
    created_at TEXT,
    completed_at TEXT,
    results_json TEXT,
    error TEXT
)
```

## Docker Deployment

### Build and Run

```bash
# Build image
docker build -t quantalpha-web .

# Run
docker run -p 8000:8000 -v $(pwd)/data:/app/data quantalpha-web
```

### With Docker Compose

```bash
# Development (with live reload)
docker-compose up -d
docker-compose logs -f

# Stop
docker-compose down

# Stop and remove volumes
docker-compose down -v
```

Volumes:
- `./data:/app/data` - Cached data
- `./reports:/app/reports` - Generated reports
- `./logs:/app/logs` - Application logs

## Production Considerations

For production deployment, consider:

1. **Reverse Proxy**: Use nginx or Traefik for TLS termination
2. **Database**: Replace SQLite with PostgreSQL for better concurrency
3. **Task Queue**: Add Redis + Celery for distributed backtest processing
4. **Authentication**: Add user accounts and API keys
5. **Monitoring**: Add Prometheus metrics and logging
6. **Scaling**: Multiple backend workers behind load balancer

## Troubleshooting

### "Module Not Found" errors
Make sure you've installed all dependencies from `requirements.txt`

### No data loaded
Check internet connection. The bot uses Yahoo Finance or CCXT APIs. Binance requires API key for historical data.

### Slow backtests
- Reduce date range
- Use higher timeframe (1d vs 1h)
- Consider that some indicators need warmup period (200 bars)

### Charts not showing
Check browser console for errors. Ensure WebSocket connection is established.

### Port already in use
Change port in `docker-compose.yml` or when running uvicorn: `python backend/main.py --port 8001`

## Development

### Adding New Charts

1. Add plotting function in `backend/main.py` or `utils/plotting.py`
2. Add case in `switchChart()` in `frontend/app.js`
3. Create new tab in `index.html`

### Extending API

1. Add new endpoint in `backend/main.py`
2. Call from frontend using `fetch()`
3. Update error handling as needed

## License

Educational purposes only. See main trading_bot README for full disclaimer.

## Support

- Check existing issues in the repository
- Review the main trading bot documentation
- Ensure all dependencies are properly installed

---

Built with **FastAPI** and **Plotly.js** for QuantAlpha Trading Bot.
