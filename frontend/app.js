/**
 * QuantAlpha Web App - Main Application Logic
 */

// Global state
let currentTaskId = null;
let currentResults = null;
let ws = null;
let backtestsCache = [];
let selectedBacktests = new Set(); // Track selected backtests for comparison

// DOM elements
const form = document.getElementById('backtestForm');
const progressCard = document.getElementById('progressCard');
const progressBar = document.getElementById('progressBar');
const progressMessage = document.getElementById('progressMessage');
const progressTitle = document.getElementById('progressTitle');
const resultsDashboard = document.getElementById('resultsDashboard');
const chartsCard = document.getElementById('chartsCard');
const actionsCard = document.getElementById('actionsCard');
const comparisonCard = document.getElementById('comparisonCard');
const chartContainer = document.getElementById('chartContainer');

// Current chart type
let currentChart = 'equity';

// Initialize on page load
document.addEventListener('DOMContentLoaded', () => {
    initializeForm();
    updateWeightTotal();
    loadBacktestList();

    // Form submission
    form.addEventListener('submit', handleSubmit);

    // Weight sliders update
    const sliders = form.querySelectorAll('input[type="range"]');
    sliders.forEach(slider => {
        slider.addEventListener('input', updateWeightTotal);
    });

    // Chart tabs
    document.querySelectorAll('.nav-link[data-chart]').forEach(tab => {
        tab.addEventListener('click', (e) => {
            e.preventDefault();
            const chartType = tab.getAttribute('data-chart');
            switchChart(chartType);

            // Update active tab
            document.querySelectorAll('.nav-link').forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
        });
    });
});

function initializeForm() {
    // Set default dates
    const today = new Date();
    const lastYear = new Date(today.getFullYear() - 1, today.getMonth(), today.getDate());

    const startInput = form.querySelector('[name="start_date"]');
    const endInput = form.querySelector('[name="end_date"]');

    if (!startInput.value) startInput.value = formatDate(lastYear);
    if (!endInput.value) endInput.value = formatDate(today);
}

function formatDate(date) {
    return date.toISOString().split('T')[0];
}

function updateWeightTotal() {
    const weightInputs = form.querySelectorAll('input[type="range"][name^="weight_"]');
    let total = 0;
    weightInputs.forEach(input => {
        const val = parseFloat(input.value);
        total += val;
        // Update display
        const displayId = 'val-' + input.name;
        const display = document.getElementById(displayId);
        if (display) {
            display.textContent = Math.round(val * 100) + '%';
        }
    });

    const totalDisplay = document.getElementById('total-weight');
    totalDisplay.textContent = `Total: ${Math.round(total * 100)}%`;

    // Visual feedback
    if (Math.abs(total - 1.0) > 0.01) {
        totalDisplay.classList.add('text-danger');
        totalDisplay.classList.remove('text-muted');
    } else {
        totalDisplay.classList.remove('text-danger');
        totalDisplay.classList.add('text-muted');
    }
}

async function handleSubmit(e) {
    e.preventDefault();

    // Validate weights sum to 1
    const weightInputs = form.querySelectorAll('input[type="range"][name^="weight_"]');
    let total = 0;
    weightInputs.forEach(input => total += parseFloat(input.value));

    if (Math.abs(total - 1.0) > 0.05) {
        alert('Weights must sum to 100% (currently ' + Math.round(total * 100) + '%). Please adjust.');
        return;
    }

    // Collect form data
    const formData = new FormData(form);
    const request = {};
    for (let [key, value] of formData.entries()) {
        // Convert numbers appropriately
        if (key.includes('weight_') || key.includes('pct') || key.includes('commission') ||
            key.includes('slippage') || key.includes('spread') || key.includes('capital')) {
            request[key] = parseFloat(value);
        } else {
            request[key] = value;
        }
    }

    // Set default name if empty
    if (!request.name || request.name.trim() === '') {
        request.name = `${request.symbol} ${request.start_date} to ${request.end_date}`;
    }

    // Disable form
    form.querySelector('button[type="submit"]').disabled = true;
    form.querySelector('button[type="submit"]').innerHTML = '<i class="fas fa-spinner fa-spin me-1"></i>Running...';

    try {
        // Connect WebSocket and create backtest
        await connectWebSocket();
        const response = await fetch('/api/backtests', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(request)
        });

        if (!response.ok) {
            throw new Error('Failed to create backtest: ' + response.statusText);
        }

        const data = await response.json();
        currentTaskId = data.task_id;

        // Show progress
        progressCard.style.display = 'block';
        progressTitle.textContent = `Running: ${request.name}`;
        progressBar.style.width = '0%';
        progressBar.textContent = '0%';
        progressMessage.textContent = 'Queued...';

        resultsDashboard.style.display = 'none';
        chartsCard.style.display = 'none';
        actionsCard.style.display = 'none';

        // Load backtest list after a delay
        setTimeout(loadBacktestList, 2000);

    } catch (error) {
        alert('Error: ' + error.message);
        form.querySelector('button[type="submit"]').disabled = false;
        form.querySelector('button[type="submit"]').innerHTML = '<i class="fas fa-play me-1"></i>Run Backtest';
    }
}

async function connectWebSocket() {
    if (ws && ws.readyState === WebSocket.OPEN) {
        return;
    }

    if (currentTaskId) {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const host = window.location.host;
        ws = new WebSocket(`${protocol}//${host}/ws/backtest/${currentTaskId}`);

        ws.onmessage = (event) => {
            const data = JSON.parse(event.data);
            updateProgress(data);

            if (data.status === 'completed') {
                ws.close();
                currentResults = data;
                displayResults(data);
                form.querySelector('button[type="submit"]').disabled = false;
                form.querySelector('button[type="submit"]').innerContent = '<i class="fas fa-play me-1"></i>Run Backtest';
                loadBacktestList();

        // Expose toggle function globally
        window.toggleBacktestSelection = toggleBacktestSelection;
        window.compareSelected = compareSelected;
            } else if (data.status === 'failed') {
                progressMessage.textContent = data.message;
                progressTitle.textContent = 'Error';
                ws.close();
                alert('Backtest failed: ' + data.message);
                form.querySelector('button[type="submit"]').disabled = false;
                form.querySelector('button[type="submit"]').innerHTML = '<i class="fas fa-play me-1"></i>Run Backtest';
            }
        };

        ws.onerror = (error) => {
            console.error('WebSocket error:', error);
        };

        ws.onclose = () => {
            console.log('WebSocket closed');
        };
    }
}

function updateProgress(data) {
    progressBar.style.width = data.progress + '%';
    progressBar.textContent = Math.round(data.progress) + '%';
    progressMessage.textContent = data.message;
}

function displayResults(data) {
    if (!data || !data.results) return;

    const results = data.results;

    // Show dashboard
    resultsDashboard.style.display = 'flex';
    chartsCard.style.display = 'block';
    actionsCard.style.display = 'block';

    // Update metric cards
    const totalReturn = results.total_return * 100;
    const maxDrawdown = results.max_drawdown * 100;
    const winRate = results.win_rate * 100;
    const sharpe = results.sharpe_ratio;

    document.getElementById('metric-return').textContent = totalReturn.toFixed(2) + '%';
    document.getElementById('metric-return').className = 'card-text display-4 ' +
        (totalReturn >= 0 ? 'text-success' : 'text-danger');

    document.getElementById('metric-sharpe').textContent = sharpe.toFixed(3);
    document.getElementById('metric-sharpe').className = 'card-text display-4 ' +
        (sharpe >= 1 ? 'text-success' : sharpe >= 0.5 ? 'text-warning' : 'text-danger');

    document.getElementById('metric-drawdown').textContent = maxDrawdown.toFixed(2) + '%';
    document.getElementById('metric-drawdown').className = 'card-text display-4 ' +
        (maxDrawdown <= 10 ? 'text-success' : maxDrawdown <= 20 ? 'text-warning' : 'text-danger');

    document.getElementById('metric-winrate').textContent = winRate.toFixed(1) + '%';

    document.getElementById('metric-trades').textContent = results.total_trades;

    const profitFactor = results.metrics.profit_factor;
    document.getElementById('metric-pf').textContent = profitFactor.toFixed(3);
    document.getElementById('metric-pf').className = 'card-text display-4 ' +
        (profitFactor >= 1.5 ? 'text-success' : profitFactor >= 1.0 ? 'text-warning' : 'text-danger');

    // Show first chart
    switchChart('equity', results);
}

function switchChart(chartType, results = currentResults) {
    if (!results || !results.results) return;

    currentChart = chartType;

    const data = results.results;

    // Clear chart
    chartContainer.innerHTML = '';

    switch(chartType) {
        case 'equity':
            plotEquityCurve(data);
            break;
        case 'signals':
            plotSignals(data);
            break;
        case 'drawdown':
            plotDrawdownAnalysis(data);
            break;
        case 'trades':
            plotTradeAnalysis(data);
            break;
        case 'monthly':
            plotMonthlyReturns(data);
            break;
    }
}

function plotEquityCurve(data) {
    const equityData = data.equity_curve;
    if (!equityData || equityData.length === 0) {
        chartContainer.innerHTML = '<p class="text-muted">No equity data available</p>';
        return;
    }

    const dates = equityData.map(d => new Date(d.timestamp));
    const values = equityData.map(d => d.value);

    const initialCapital = data.metrics.initial_capital;

    const trace1 = {
        x: dates,
        y: values,
        type: 'scatter',
        mode: 'lines',
        name: 'Equity',
        line: { color: '#0d6efd', width: 2 },
        fill: 'tozeroy',
        fillcolor: 'rgba(13, 110, 253, 0.1)'
    };

    const trace2 = {
        x: dates,
        y: Array(dates.length).fill(initialCapital),
        type: 'scatter',
        mode: 'lines',
        name: 'Initial Capital',
        line: { color: '#dc3545', width: 2, dash: 'dash' }
    };

    const layout = {
        title: 'Equity Curve',
        xaxis: { title: 'Date' },
        yaxis: { title: 'Equity ($)' },
        hovermode: 'x unified',
        showlegend: true,
        plot_bgcolor: '#ffffff',
        paper_bgcolor: '#ffffff'
    };

    Plotly.newPlot(chartContainer, [trace1, trace2], layout, { responsive: true, displayModeBar: true });
}

function plotSignals(data) {
    const signals = data.signals;
    if (!signals || signals.length === 0) {
        chartContainer.innerHTML = '<p class="text-muted">No signal data available</p>';
        return;
    }

    // Extract price data (we'll need to combine from signals)
    const dates = signals.map(s => new Date(s.timestamp));
    const prices = signals.map(s => s.close || s.price || null);
    const signalsLong = signals.filter(s => s.entry_long === 1);
    const signalsShort = signals.filter(s => s.entry_short === 1);

    const priceTrace = {
        x: dates,
        y: prices,
        type: 'scatter',
        mode: 'lines',
        name: 'Price',
        line: { color: '#333', width: 1 },
        yaxis: 'y'
    };

    const buyTrace = {
        x: signalsLong.map(s => new Date(s.timestamp)),
        y: signalsLong.map(s => s.close || s.price),
        type: 'scatter',
        mode: 'markers',
        name: 'Buy',
        marker: { symbol: 'triangle-up', size: 12, color: '#198754' },
        yaxis: 'y'
    };

    const sellTrace = {
        x: signalsShort.map(s => new Date(s.timestamp)),
        y: signalsShort.map(s => s.close || s.price),
        type: 'scatter',
        mode: 'markers',
        name: 'Sell',
        marker: { symbol: 'triangle-down', size: 12, color: '#dc3545' },
        yaxis: 'y'
    };

    const layout = {
        title: 'Price Chart with Trading Signals',
        xaxis: { title: 'Date' },
        yaxis: { title: 'Price ($)' },
        hovermode: 'x unified',
        showlegend: true,
        plot_bgcolor: '#ffffff',
        paper_bgcolor: '#ffffff'
    };

    Plotly.newPlot(chartContainer, [priceTrace, buyTrace, sellTrace], layout, { responsive: true });
}

function plotDrawdownAnalysis(data) {
    const equityData = data.equity_curve;
    if (!equityData || equityData.length === 0) return;

    const dates = equityData.map(d => new Date(d.timestamp));
    const values = equityData.map(d => d.value);

    const runningMax = [];
    let max = values[0];
    for (const v of values) {
        max = Math.max(max, v);
        runningMax.push(max);
    }

    const drawdowns = values.map((v, i) => ((v - runningMax[i]) / runningMax[i]) * 100);

    const trace = {
        x: dates,
        y: drawdowns,
        type: 'scatter',
        mode: 'lines',
        name: 'Drawdown',
        line: { color: '#dc3545', width: 2 },
        fill: 'tozeroy',
        fillcolor: 'rgba(220, 53, 69, 0.3)'
    };

    const layout = {
        title: 'Drawdown Analysis (%)',
        xaxis: { title: 'Date' },
        yaxis: { title: 'Drawdown (%)' },
        hovermode: 'x unified',
        showlegend: false,
        plot_bgcolor: '#ffffff',
        paper_bgcolor: '#ffffff'
    };

    Plotly.newPlot(chartContainer, [trace], layout, { responsive: true });
}

function plotTradeAnalysis(data) {
    const trades = data.trades;
    if (!trades || trades.length === 0) {
        chartContainer.innerHTML = '<p class="text-muted">No trades to analyze</p>';
        return;
    }

    // P&L distribution
    const pnl = trades.map(t => t.pnl);
    const wins = pnl.filter(p => p > 0);
    const losses = pnl.filter(p => p < 0);

    const trace1 = {
        x: pnl,
        type: 'histogram',
        name: 'P&L Distribution',
        marker: { color: '#6c757d' },
        nbinsx: 30
    };

    const layout = {
        title: 'Trade P&L Distribution',
        xaxis: { title: 'P&L ($)' },
        yaxis: { title: 'Frequency' },
        showlegend: false,
        plot_bgcolor: '#ffffff',
        paper_bgcolor: '#ffffff'
    };

    Plotly.newPlot(chartContainer, [trace1], layout, { responsive: true });
}

function plotMonthlyReturns(data) {
    const equityData = data.equity_curve;
    if (!equityData || equityData.length === 0) return;

    // Calculate monthly returns
    const returns = [];
    for (let i = 1; i < equityData.length; i++) {
        const prev = equityData[i-1].value;
        const curr = equityData[i].value;
        returns.push({
            date: new Date(equityData[i].timestamp),
            return_pct: ((curr - prev) / prev) * 100
        });
    }

    // Group by month/year
    const monthly = {};
    returns.forEach(r => {
        const key = r.date.toISOString().slice(0, 7); // YYYY-MM
        if (!monthly[key]) monthly[key] = [];
        monthly[key].push(r.return_pct);
    });

    const heatmapData = [];
    const years = new Set();
    const months = Array.from({length: 12}, (_, i) => i + 1);

    Object.keys(monthly).forEach(key => {
        const year = key.slice(0, 4);
        const month = parseInt(key.slice(5, 7));
        years.add(year);
        const avgReturn = monthly[key].reduce((a, b) => a + b, 0) / monthly[key].length;
        heatmapData.push({ year, month, return: avgReturn });
    });

    const sortedYears = Array.from(years).sort();

    const z = sortedYears.map(year => {
        return months.map(month => {
            const found = heatmapData.find(d => d.year === year && d.month === month);
            return found ? found.return : null;
        });
    });

    const trace = {
        x: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
        y: sortedYears,
        z: z,
        type: 'heatmap',
        colorscale: 'RdYlGn',
        zmid: 0,
        colorbar: { title: 'Return (%)' }
    };

    const layout = {
        title: 'Monthly Returns Heatmap (%)',
        xaxis: { title: 'Month' },
        yaxis: { title: 'Year' },
        plot_bgcolor: '#ffffff',
        paper_bgcolor: '#ffffff'
    };

    Plotly.newPlot(chartContainer, [trace], layout, { responsive: true });
}

async function loadBacktestList() {
    try {
        const response = await fetch('/api/backtests?limit=20');
        if (!response.ok) return;

        const data = await response.json();
        backtestsCache = data.backtests;

        const listContainer = document.getElementById('backtestList');
        listContainer.innerHTML = '';

        if (backtestsCache.length === 0) {
            listContainer.innerHTML = '<div class="list-group-item text-muted">No backtests yet</div>';
            return;
        }

        backtestsCache.forEach(backtest => {
            const item = document.createElement('div');
            item.className = 'list-group-item backtest-item d-flex justify-content-between align-items-center';
            item.dataset.id = backtest.id;

            const isSelected = selectedBacktests.has(backtest.id);
            if (isSelected) {
                item.classList.add('active');
            }

            item.innerHTML = `
                <div class="form-check d-flex align-items-center flex-grow-1">
                    <input class="form-check-input me-2" type="checkbox" ${isSelected ? 'checked' : ''}
                           data-id="${backtest.id}" onchange="toggleBacktestSelection('${backtest.id}')">
                    <div class="d-flex flex-column">
                        <div><strong>${escapeHtml(backtest.name)}</strong></div>
                        <small class="text-muted">${backtest.symbol} | ${backtest.start_date} → ${backtest.end_date}</small>
                    </div>
                </div>
                <span class="badge bg-${getStatusColor(backtest.status)} ms-2">${backtest.status}</span>
            `;

            // Click on the row (not checkbox) to load the backtest
            item.addEventListener('click', (e) => {
                if (e.target.type !== 'checkbox') {
                    loadBacktest(backtest.id);
                }
            });

            listContainer.appendChild(item);
        });

        updateCompareButton();

    } catch (error) {
        console.error('Failed to load backtest list:', error);
    }
}

// ============ Comparison Functions ============

function toggleBacktestSelection(taskId) {
    if (selectedBacktests.has(taskId)) {
        selectedBacktests.delete(taskId);
    } else {
        selectedBacktests.add(taskId);
    }
    updateCompareButton();
}

function updateCompareButton() {
    const compareBtn = document.getElementById('compareBtn');
    const compareStatus = document.getElementById('compareStatus');

    if (selectedBacktests.size >= 2) {
        compareBtn.disabled = false;
        compareStatus.textContent = `${selectedBacktests.size} selected`;
    } else {
        compareBtn.disabled = true;
        compareStatus.textContent = selectedBacktests.size === 1 ? 'Select one more' : '';
    }
}

async function compareSelected() {
    const ids = Array.from(selectedBacktests);
    if (ids.length < 2) return;

    try {
        const response = await fetch('/api/backtests/compare', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(ids)
        });

        if (!response.ok) throw new Error('Comparison failed');

        const data = await response.json();
        displayComparison(data.comparisons);

    } catch (error) {
        alert('Error comparing backtests: ' + error.message);
    }
}

function displayComparison(comparisons) {
    const comparisonCard = document.getElementById('comparisonCard');
    const table = document.getElementById('comparisonTable');

    if (!comparisonCard || !table) return;

    comparisonCard.style.display = 'block';

    // Build table HTML
    const headers = comparisons.map(c =>
        `<th>${escapeHtml(c.name)}<br><small>${c.symbol}</small></th>`
    ).join('');

    const metrics = [
        { key: 'total_return', label: 'Total Return', format: v => (v*100).toFixed(2) + '%', good: v => v > 0 },
        { key: 'sharpe_ratio', label: 'Sharpe Ratio', format: v => v.toFixed(3), good: v => v >= 1 },
        { key: 'sortino_ratio', label: 'Sortino', format: v => v.toFixed(3), good: v => v >= 1 },
        { key: 'max_drawdown', label: 'Max Drawdown', format: v => (v*100).toFixed(2) + '%', good: v => v < 0.2 },
        { key: 'win_rate', label: 'Win Rate', format: v => (v*100).toFixed(1) + '%', good: v => v > 0.4 },
        { key: 'profit_factor', label: 'Profit Factor', format: v => v.toFixed(3), good: v => v > 1.5 },
        { key: 'total_trades', label: 'Trades', format: v => v, good: v => v > 30 },
        { key: 'avg_trade_pnl', label: 'Avg P&L', format: v => '$' + v.toFixed(2), good: null },
    ];

    const rows = metrics.map(metric => {
        const cells = `<td><strong>${metric.label}</strong></td>` +
            comparisons.map(c => {
                const val = c[metric.key];
                const formatted = metric.format(val);
                let className = '';
                if (metric.good) {
                    className = metric.good(val) ? 'text-success' : metric.good(val) === false ? 'text-danger' : '';
                }
                return `<td class="${className}">${formatted}</td>`;
            }).join('');
        return `<tr>${cells}</tr>`;
    });

    table.innerHTML = `
        <thead class="table-dark">
            <tr><th>Metric</th>${headers}</tr>
        </thead>
        <tbody>
            ${rows.join('')}
        </tbody>
    `;

    // Scroll to comparison card
    comparisonCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function loadBacktest(taskId) {
    if (!taskId) return;

    try {
        const response = await fetch(`/api/backtests/${taskId}`);
        if (!response.ok) {
            alert('Failed to load backtest: ' + response.statusText);
            return;
        }

        const data = await response.json();
        currentTaskId = taskId;
        currentResults = data;

        // Hide comparison view when viewing single backtest
        document.getElementById('comparisonCard').style.display = 'none';

        // Display results
        displayResults(data);

        // Highlight in list
        document.querySelectorAll('.backtest-item').forEach(item => {
            item.classList.remove('active');
            if (item.dataset.id === taskId) {
                item.classList.add('active');
            }
        });

    } catch (error) {
        alert('Error loading backtest: ' + error.message);
    }
}

function exportJSON() {
    if (!currentResults || !currentResults.results) {
        alert('No results to export');
        return;
    }

    const dataStr = JSON.stringify(currentResults.results, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = `backtest_${currentTaskId}_results.json`;
    a.click();
    URL.revokeObjectURL(url);
}

function exportCSV() {
    if (!currentResults || !currentResults.results) {
        alert('No results to export');
        return;
    }

    const results = currentResults.results;

    // Export trades CSV
    if (results.trades && results.trades.length > 0) {
        const headers = Object.keys(results.trades[0]);
        const csvContent = [
            headers.join(','),
            ...results.trades.map(row => headers.map(h => row[h]).join(','))
        ].join('\n');

        const blob = new Blob([csvContent], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);

        const a = document.createElement('a');
        a.href = url;
        a.download = `backtest_${currentTaskId}_trades.csv`;
        a.click();
        URL.revokeObjectURL(url);
    } else {
        alert('No trades to export');
    }
}

function generateReport() {
    alert('PDF report generation would require server-side processing. Export JSON/CSV instead for now.');
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function getStatusColor(status) {
    switch (status) {
        case 'pending': return 'warning';
        case 'running': return 'info';
        case 'completed': return 'success';
        case 'failed': return 'danger';
        default: return 'secondary';
    }
}

// Handle page visibility changes (pause/resume could be added)
document.addEventListener('visibilitychange', () => {
    // Could implement pause/resume for long-running tasks
});

// Clean up WebSocket on page unload
window.addEventListener('beforeunload', () => {
    if (ws && ws.readyState === WebSocket.OPEN) {
        ws.close();
    }
});
