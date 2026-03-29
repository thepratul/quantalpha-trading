"""
FastAPI Backend for QuantAlpha Trading Bot Web App
"""
import os
import sys
import uuid
import asyncio
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Optional
from dataclasses import dataclass, asdict
from contextlib import asynccontextmanager

import pandas as pd
import numpy as np
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.responses import JSONResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
import sqlite3
import json

# Add project root to path
sys.path.insert(0, str(Path(__file__).parent.parent.parent))

# Determine frontend directory (support both local and Docker structures)
BACKEND_DIR = Path(__file__).parent.resolve()
FRONTEND_DIR = (BACKEND_DIR / "../frontend").resolve()
if not FRONTEND_DIR.exists():
    FRONTEND_DIR = BACKEND_DIR / "frontend"
    if not FRONTEND_DIR.exists():
        raise RuntimeError(f"Frontend directory not found at {FRONTEND_DIR}")

from config.settings import Config, BacktestConfig
from data.loaders import DataLoader, OHLCV
from indicators.technical import calculate_all_indicators
from strategies.ensemble import EnsembleStrategy
from backtest.engine import BacktestEngine
from risk.position_sizing import PositionSizer, RiskParameters
from utils.plotting import Visualizer

# ============ Database Setup ============
DB_PATH = "webapp/backtest_results.db"

def init_db():
    """Initialize SQLite database"""
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute('''
        CREATE TABLE IF NOT EXISTS backtests (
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
    ''')
    conn.commit()
    conn.close()

init_db()

# ============ Models ============
class BacktestRequest(BaseModel):
    name: str = Field("Backtest", description="Name for this backtest")
    symbol: str = Field("BTC/USDT", description="Trading symbol")
    start_date: str = Field("2024-01-01", description="Start date (YYYY-MM-DD)")
    end_date: str = Field("2024-12-31", description="End date (YYYY-MM-DD)")
    timeframe: str = Field("1h", description="Timeframe: 1m, 5m, 15m, 1h, 4h, 1d")

    # Strategy weights
    weight_volume_profile: float = Field(0.20, ge=0, le=1)
    weight_orderflow: float = Field(0.25, ge=0, le=1)
    weight_fvg: float = Field(0.15, ge=0, le=1)
    weight_technical: float = Field(0.20, ge=0, le=1)
    weight_ml_patterns: float = Field(0.10, ge=0, le=1)
    weight_news: float = Field(0.10, ge=0, le=1)

    # Risk parameters
    max_position_size_pct: float = Field(0.02, ge=0.01, le=0.1)
    max_drawdown_pct: float = Field(0.15, ge=0.05, le=0.5)

    # Backtest settings
    initial_capital: float = Field(10000.0, gt=0)
    commission: float = Field(0.001, ge=0, le=0.05)
    slippage: float = Field(0.0005, ge=0, le=0.01)
    spread: float = Field(0.0002, ge=0, le=0.01)

class BacktestStatus:
    PENDING = "pending"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"

@dataclass
class BacktestTask:
    """Container for a running backtest task"""
    id: str
    request: BacktestRequest
    status: str
    progress: float = 0.0
    message: str = ""
    results: Optional[Dict] = None
    error: Optional[str] = None
    created_at: datetime = None
    completed_at: datetime = None

    def __post_init__(self):
        if self.created_at is None:
            self.created_at = datetime.now()

class BacktestManager:
    """Manages running backtests with progress tracking"""

    def __init__(self):
        self.tasks: Dict[str, BacktestTask] = {}
        self.active_connections: Dict[str, List[WebSocket]] = {}

    async def create_backtest(self, request: BacktestRequest) -> str:
        """Create a new backtest task and return its ID"""
        task_id = str(uuid.uuid4())[:8]
        task = BacktestTask(
            id=task_id,
            request=request,
            status=BacktestStatus.PENDING,
            message="Task queued"
        )
        self.tasks[task_id] = task
        return task_id

    async def run_backtest(self, task_id: str):
        """Run backtest in background and update progress"""
        task = self.tasks[task_id]
        task.status = BacktestStatus.RUNNING

        try:
            # Update config from request
            config = Config()
            config.strategy.weight_volume_profile = request.weight_volume_profile
            config.strategy.weight_orderflow = request.weight_orderflow
            config.strategy.weight_fvg = request.weight_fvg
            config.strategy.weight_technical = request.weight_technical
            config.strategy.weight_ml_patterns = request.weight_ml_patterns
            config.strategy.weight_news = request.weight_news

            config.risk.max_position_size_pct = request.max_position_size_pct
            config.risk.max_drawdown_pct = request.max_drawdown_pct

            config.backtest.initial_capital = request.initial_capital
            config.backtest.commission = request.commission
            config.backtest.slippage = request.slippage
            config.backtest.spread = request.spread

            await self._send_progress(task_id, 5, "Loading configuration...")

            # Load data
            loader = DataLoader(cache_dir=config.data.cache_dir)
            task.message = "Loading market data..."
            await self._send_progress(task_id, 10, task.message)

            data = loader.load_data(
                symbol=request.symbol,
                timeframe=request.timeframe,
                start_date=datetime.strptime(request.start_date, '%Y-%m-%d'),
                end_date=datetime.strptime(request.end_date, '%Y-%m-%d'),
                source=config.data.default_source
            )

            df = data.to_dataframe()
            await self._send_progress(task_id, 20, f"Loaded {len(df)} bars of data")

            # Calculate indicators
            task.message = "Calculating technical indicators..."
            await self._send_progress(task_id, 30, task.message)

            df = calculate_all_indicators(
                df,
                sma_periods=config.indicators.sma_periods,
                ema_periods=config.indicators.ema_periods,
                rsi_period=config.indicators.rsi_period,
                macd_fast=config.indicators.macd_fast,
                macd_slow=config.indicators.macd_slow,
                macd_signal=config.indicators.macd_signal,
                bollinger_period=config.indicators.bollinger_period,
                vwap_period=config.indicators.vwap_period,
                atr_period=14
            )

            df['returns'] = df['close'].pct_change()
            df['log_returns'] = np.log(df['close'] / df['close'].shift(1))

            await self._send_progress(task_id, 40, "Indicators calculated")

            # Generate signals
            task.message = "Generating trading signals..."
            await self._send_progress(task_id, 50, task.message)

            weights = {
                'volume_profile': request.weight_volume_profile,
                'orderflow': request.weight_orderflow,
                'fvg': request.weight_fvg,
                'technical': request.weight_technical,
                'ml_patterns': request.weight_ml_patterns,
                'news': request.weight_news,
            }
            total_weight = sum(weights.values())
            if total_weight > 0:
                weights = {k: v/total_weight for k, v in weights.items()}

            ensemble = EnsembleStrategy(config={'weights': weights})
            signals = ensemble.generate_signals(df)

            # Add close price to signals for charting
            signals['close'] = df['close'].values

            await self._send_progress(task_id, 60, f"Generated signals: {len(signals[signals['entry_long'] == 1])} long, {len(signals[signals['entry_short'] == 1])} short")

            # Run backtest
            task.message = "Running backtest simulation..."
            await self._send_progress(task_id, 70, task.message)

            bt_config = BacktestConfig(
                initial_capital=request.initial_capital,
                commission=request.commission,
                slippage=request.slippage,
                spread=request.spread,
                max_position_size_pct=request.max_position_size_pct,
                allow_short=False
            )

            engine = BacktestEngine(bt_config)
            results = engine.run(df, signals)

            await self._send_progress(task_id, 80, "Backtest completed, generating reports...")

            # Generate chart data (JSON for frontend)
            visualizer = Visualizer()

            equity_data = self._series_to_dict(results.equity_curve)
            signals_data = signals.reset_index().to_dict('records')
            trades_data = results.trades.to_dict('records') if len(results.trades) > 0 else []

            # Prepare results for storage
            results_dict = {
                'metrics': results.metrics,
                'equity_curve': equity_data,
                'signals': signals_data[:1000],  # Limit to first 1000 for storage
                'trades': trades_data,
                'total_trades': len(results.trades),
                'win_rate': float(results.metrics.get('win_rate', 0)),
                'total_return': float(results.metrics.get('total_return', 0)),
                'sharpe_ratio': float(results.metrics.get('sharpe_ratio', 0)),
                'max_drawdown': float(results.metrics.get('max_drawdown', 0)),
            }

            await self._send_progress(task_id, 95, "Saving results...")

            # Save to database
            self._save_results(task_id, request, results_dict)

            # Update task
            task.status = BacktestStatus.COMPLETED
            task.results = results_dict
            task.completed_at = datetime.now()
            task.message = "Backtest completed successfully"

            await self._send_progress(task_id, 100, "Complete!", results_dict)

        except Exception as e:
            task.status = BacktestStatus.FAILED
            task.error = str(e)
            task.completed_at = datetime.now()
            await self._send_progress(task_id, 100, f"Error: {str(e)}", error=True)

    async def _send_progress(self, task_id: str, progress: float, message: str, **kwargs):
        """Send progress update via WebSocket"""
        task = self.tasks[task_id]
        task.progress = progress
        task.message = message

        update = {
            'task_id': task_id,
            'progress': progress,
            'message': message,
            'status': task.status,
            **kwargs
        }

        if task_id in self.active_connections:
            for websocket in self.active_connections[task_id]:
                try:
                    await websocket.send_json(update)
                except:
                    pass

    def _save_results(self, task_id: str, request: BacktestRequest, results: Dict):
        """Save backtest results to database"""
        conn = sqlite3.connect(DB_PATH)
        c = conn.cursor()
        c.execute('''
            INSERT OR REPLACE INTO backtests
            (id, name, symbol, start_date, end_date, timeframe, config_json, status, created_at, completed_at, results_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ''', (
            task_id,
            request.name,
            request.symbol,
            request.start_date,
            request.end_date,
            request.timeframe,
            json.dumps(asdict(request)),
            BacktestStatus.COMPLETED,
            self.tasks[task_id].created_at.isoformat(),
            self.tasks[task_id].completed_at.isoformat(),
            json.dumps(results)
        ))
        conn.commit()
        conn.close()

    def _series_to_dict(self, series: pd.Series) -> List[Dict]:
        """Convert pandas Series to list of dicts for JSON"""
        return [{'timestamp': idx.isoformat(), 'value': float(val)}
                for idx, val in series.items() if not pd.isna(val)]

    def get_backtest(self, task_id: str) -> Optional[Dict]:
        """Get backtest results from database"""
        conn = sqlite3.connect(DB_PATH)
        conn.row_factory = sqlite3.Row
        c = conn.cursor()
        c.execute('SELECT * FROM backtests WHERE id = ?', (task_id,))
        row = c.fetchone()
        conn.close()

        if row:
            data = dict(row)
            data['config'] = json.loads(data['config_json'])
            data['results'] = json.loads(data['results_json']) if data['results_json'] else None
            return data
        return None

    def list_backtests(self, limit: int = 50) -> List[Dict]:
        """List all backtests"""
        conn = sqlite3.connect(DB_PATH)
        conn.row_factory = sqlite3.Row
        c = conn.cursor()
        c.execute('''
            SELECT id, name, symbol, start_date, end_date, timeframe, status, created_at
            FROM backtests ORDER BY created_at DESC LIMIT ?
        ''', (limit,))
        rows = c.fetchall()
        conn.close()

        return [dict(row) for row in rows]

    def compare_backtests(self, task_ids: List[str]) -> Dict:
        """Compare multiple backtest results"""
        results = []
        for task_id in task_ids:
            data = self.get_backtest(task_id)
            if data and data['results']:
                results.append({
                    'id': task_id,
                    'name': data['name'],
                    'symbol': data['symbol'],
                    'metrics': data['results']['metrics'],
                    'total_return': data['results']['total_return'],
                    'sharpe_ratio': data['results']['sharpe_ratio'],
                    'max_drawdown': data['results']['max_drawdown'],
                    'win_rate': data['results']['win_rate'],
                    'total_trades': data['results']['total_trades']
                })

        return {'comparisons': results}

# Global manager instance
manager = BacktestManager()

# ============ FastAPI App ============
@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan"""
    # Startup
    print("[Backend] Starting QuantAlpha Web API...")
    yield
    # Shutdown
    print("[Backend] Shutting down...")

app = FastAPI(
    title="QuantAlpha Trading Bot API",
    description="Web API for running and managing trading bot backtests",
    version="1.0.0",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ============ API Endpoints ============
@app.get("/")
async def root():
    """API health check"""
    return {"status": "ok", "service": "QuantAlpha Web API"}

@app.get("/api/backtests")
async def list_backtests(limit: int = 50):
    """List all backtests"""
    return {"backtests": manager.list_backtests(limit)}

@app.get("/api/backtests/{task_id}")
async def get_backtest(task_id: str):
    """Get specific backtest results"""
    data = manager.get_backtest(task_id)
    if not data:
        raise HTTPException(status_code=404, detail="Backtest not found")
    return data

@app.post("/api/backtests")
async def create_backtest(request: BacktestRequest):
    """Create and run a new backtest"""
    task_id = await manager.create_backtest(request)

    # Start backtest in background
    asyncio.create_task(manager.run_backtest(task_id))

    return {"task_id": task_id, "status": "queued", "message": "Backtest started"}

@app.websocket("/ws/backtest/{task_id}")
async def websocket_backtest(websocket: WebSocket, task_id: str):
    """WebSocket for real-time backtest progress"""
    await websocket.accept()

    if task_id not in manager.active_connections:
        manager.active_connections[task_id] = []
    manager.active_connections[task_id].append(websocket)

    try:
        # Send current state immediately
        if task_id in manager.tasks:
            task = manager.tasks[task_id]
            await websocket.send_json({
                'task_id': task_id,
                'progress': task.progress,
                'message': task.message,
                'status': task.status
            })

        # Keep connection alive and listen for any messages
        while True:
            data = await websocket.receive_text()
            # Could handle client commands here
    except WebSocketDisconnect:
        if task_id in manager.active_connections and websocket in manager.active_connections[task_id]:
            manager.active_connections[task_id].remove(websocket)
    except Exception as e:
        print(f"WebSocket error: {e}")

@app.post("/api/backtests/compare")
async def compare_backtests(task_ids: List[str]):
    """Compare multiple backtest results"""
    return manager.compare_backtest(task_ids)

@app.get("/api/config/default")
async def get_default_config():
    """Get default configuration"""
    config = Config()
    return {
        'strategy': {
            'weight_volume_profile': config.strategy.weight_volume_profile,
            'weight_orderflow': config.strategy.weight_orderflow,
            'weight_fvg': config.strategy.weight_fvg,
            'weight_technical': config.strategy.weight_technical,
            'weight_ml_patterns': config.strategy.weight_ml_patterns,
            'weight_news': config.strategy.weight_news,
        },
        'risk': {
            'max_position_size_pct': config.risk.max_position_size_pct,
            'max_drawdown_pct': config.risk.max_drawdown_pct,
        },
        'backtest': {
            'initial_capital': config.backtest.initial_capital,
            'commission': config.backtest.commission,
            'slippage': config.backtest.slippage,
            'spread': config.backtest.spread,
        }
    }

# ============ Static Files ============
# Mount the frontend directory
app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="static")

# Serve index.html at root
@app.get("/app")
async def serve_app():
    """Serve the main app HTML"""
    return FileResponse(str(FRONTEND_DIR / "index.html"))

if __name__ == "__main__":
    import uvicorn
    import os
    port = int(os.getenv("PORT", 8000))
    uvicorn.run(app, host="0.0.0.0", port=port)
