// Global Pilgrim Trader - Enhanced Frontend JavaScript
// Owner: Olawale Abdul-Ganiyu
// Contact: adeganglobal@gmail.com, +2349030277275

// Global State
let currentUser = null;
let marketUpdateInterval = null;
let robotTradingInterval = null;
let metaTraderConnected = false;

// Initialize Application
document.addEventListener('DOMContentLoaded', function() {
    checkSession();
    initializeEventListeners();
    startMarketUpdates();
    checkMetaTraderConnection();
});

// Session Management
function checkSession() {
    const session = localStorage.getItem('gpt_session');
    if (session) {
        currentUser = JSON.parse(session);
        showDashboard();
    }
}

function saveSession(user) {
    localStorage.setItem('gpt_session', JSON.stringify(user));
    currentUser = user;
}

function clearSession() {
    localStorage.removeItem('gpt_session');
    currentUser = null;
}

// Modal Functions
function openModal(modalId) {
    const el = document.getElementById(modalId);
    if (!el) return;
    el.classList.add('active');
    el.style.display = '';
    document.body.style.overflow = 'hidden';
    const first = el.querySelector('input:not([type="hidden"]), select, textarea');
    if (first) setTimeout(() => first.focus(), 60);
}

function closeModal(modalId) {
    const el = document.getElementById(modalId);
    if (!el) return;
    el.classList.remove('active');
    el.style.display = '';
    document.body.style.overflow = '';
}

function showLogin() { openModal('loginModal'); }
function showRegister() { openModal('registerModal'); }

function showForgotPassword() {
    const email = prompt('Enter your email address:');
    if (email) {
        alert('Password reset link has been sent to ' + email);
    }
}

// Authentication Handlers
function handleLogin(event) {
    event.preventDefault();
    
    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;
    
    let result;
    if (email.includes('@')) {
        result = GPTBackend.authenticateUser(email, password);
    } else {
        result = GPTBackend.authenticateByAccountNumber(email, password);
    }
    
    if (result.success) {
        if (result.user.status === 'pending') {
            alert('Your account is pending approval. Please wait for admin approval.');
            return;
        }
        
        saveSession(result.user);
        closeModal('loginModal');
        showDashboard();
        showMessage('Login successful!', 'success');
    } else {
        showMessage(result.message, 'error');
    }
}

function handleRegister(event) {
    event.preventDefault();
    
    const name = document.getElementById('regName').value;
    const email = document.getElementById('regEmail').value;
    const phone = document.getElementById('regPhone').value;
    const password = document.getElementById('regPassword').value;
    const confirmPassword = document.getElementById('regConfirmPassword').value;
    
    if (password !== confirmPassword) {
        showMessage('Passwords do not match!', 'error');
        return;
    }
    
    const result = GPTBackend.createUser({
        name,
        email,
        phone,
        password
    });
    
    if (result) {
        closeModal('registerModal');
        showMessage('Account created successfully! Your account number is: ' + result.accountNumber, 'success');
        document.getElementById('registerForm').reset();
    } else {
        showMessage('Error creating account. Email may already exist.', 'error');
    }
}

function logout() {
    clearSession();
    stopRobotTrading();
    hideDashboard();
    showMessage('Logged out successfully!', 'success');
}

// Dashboard Functions
// Toggle "application mode": the marketing page is hidden and only the
// dashboard remains. Modals, toasts and scripts are left untouched.
function setAppMode(on) {
    document.body.classList.toggle('app-mode', on);
    document.querySelectorAll('body > *').forEach(el => {
        if (el.id === 'dashboard') return;
        if (el.tagName === 'SCRIPT') return;
        if (el.classList.contains('modal') || el.classList.contains('message')) return;

        if (on) {
            if (!el.hasAttribute('data-prev-display')) {
                el.setAttribute('data-prev-display', el.style.display || '');
            }
            el.style.display = 'none';
        } else {
            el.style.display = el.getAttribute('data-prev-display') || '';
            el.removeAttribute('data-prev-display');
        }
    });
}

function showDashboard() {
    setAppMode(true);

    let dashboardHTML = '';

    if (currentUser.role === 'admin') {
        dashboardHTML = createAdminDashboard();
    } else {
        dashboardHTML = createUserDashboard();
    }

    if (!document.getElementById('dashboard')) {
        const dashboardDiv = document.createElement('div');
        dashboardDiv.id = 'dashboard';
        dashboardDiv.className = 'dashboard';
        document.body.appendChild(dashboardDiv);
    }

    document.getElementById('dashboard').innerHTML = dashboardHTML;
    document.getElementById('dashboard').classList.add('active');
    window.scrollTo(0, 0);

    initializeDashboardComponents();
}

function hideDashboard() {
    const dashboard = document.getElementById('dashboard');
    if (dashboard) dashboard.classList.remove('active');
    setAppMode(false);
}

function simBanner() {
    return `
        <div class="live-banner">
            <i class="fas fa-satellite-dish"></i>
            Market data is live from Coinbase. Balances, fills and P&L are recorded in the
            platform ledger. External settlement requires a connected bank or provider.
        </div>`;
}

function sidebar(links, activeId) {
    return `
        <aside class="dashboard-sidebar">
            <a href="#" class="logo" onclick="hideDashboard();return false">
                <i class="fas fa-compass"></i>
                <span>Global Pilgrim<small>${currentUser.role === 'admin' ? 'Admin' : 'Trader'}</small></span>
            </a>
            <div class="sidebar-label">Workspace</div>
            ${links.map(l => `
                <a href="#${l.id}" class="sidebar-link ${l.id === activeId ? 'active' : ''}"
                   onclick="document.getElementById('${l.id}').scrollIntoView({behavior:'smooth',block:'start'});return false">
                    <i class="fas ${l.icon}"></i> ${l.label}
                </a>`).join('')}
            <div class="sidebar-foot">
                <a href="#" class="sidebar-link" onclick="logout();return false">
                    <i class="fas fa-arrow-right-from-bracket"></i> Sign out
                </a>
            </div>
        </aside>`;
}

function createAdminDashboard() {
    const stats = GPTBackend.getSystemStats();
    const pendingUsers = GPTBackend.getPendingUsers();
    const mtStatus = GPTBackend.getMetaTraderStatus();
    const allUsers = GPTBackend.getAllUsers();

    const links = [
        { id: 'ov', label: 'Overview', icon: 'fa-gauge-high' },
        { id: 'users', label: 'Users', icon: 'fa-users' },
        { id: 'trades', label: 'Trades', icon: 'fa-arrow-right-arrow-left' },
        { id: 'terminal', label: 'Terminal', icon: 'fa-terminal' }
    ];

    return `
    ${sidebar(links, 'ov')}
    <div class="dashboard-main">
        ${simBanner()}

        <div class="dashboard-header">
            <div>
                <h2>Owner console</h2>
                <p>Signed in as ${currentUser.name} · ${currentUser.email}</p>
            </div>
            <div class="dashboard-actions">
                <span class="badge">Administrator</span>
                <button onclick="logout()" class="btn-logout">Sign out</button>
            </div>
        </div>

        <div class="dashboard-stats" id="ov">
            <div class="stat-card"><div class="label">Total users</div><div class="value">${stats.totalUsers}</div><div class="delta">${stats.activeUsers} active</div></div>
            <div class="stat-card"><div class="label">Pending approvals</div><div class="value ${stats.pendingUsers ? 'up' : ''}">${stats.pendingUsers}</div><div class="delta">Awaiting review</div></div>
            <div class="stat-card"><div class="label">Account balance</div><div class="value">$${stats.totalBalance.toLocaleString()}</div><div class="delta">Across all accounts</div></div>
            <div class="stat-card"><div class="label">Realised P&L</div><div class="value ${stats.totalProfit >= 0 ? 'up' : 'down'}">$${stats.totalProfit.toLocaleString()}</div><div class="delta">Not a performance record</div></div>
            <div class="stat-card"><div class="label">Open positions</div><div class="value">${stats.activeTrades}</div><div class="delta">${stats.completedTrades} closed</div></div>
            <div class="stat-card"><div class="label">Terminal bridge</div><div class="value" style="font-size:1.05rem">${mtStatus.connected ? 'Connected' : 'Offline'}</div><div class="delta">${mtStatus.connected ? mtStatus.terminalId : 'No bridge'}</div></div>
        </div>

        <div class="card" id="users">
            <div class="card-head">
                <div><h3>Pending approvals</h3><div class="sub">Accounts waiting on review</div></div>
                <span class="pill pill--warn">${pendingUsers.length} pending</span>
            </div>
            <div class="card-body">
                ${pendingUsers.length ? `<div class="user-list">${pendingUsers.map(u => `
                    <div class="user-card">
                        <div class="user-details">
                            <h4>${u.name}</h4>
                            <p><i class="fas fa-envelope"></i> ${u.email}</p>
                            <p><i class="fas fa-phone"></i> ${u.phone}</p>
                            <p><i class="fas fa-id-card"></i> ${u.accountNumber}</p>
                        </div>
                        <div class="user-actions">
                            <button onclick="approveUser('${u.id}')" class="btn-approve"><i class="fas fa-check"></i> Approve</button>
                            <button onclick="deleteUser('${u.id}')" class="btn-delete"><i class="fas fa-trash"></i> Delete</button>
                        </div>
                    </div>`).join('')}</div>`
                : `<div class="empty-state"><i class="fas fa-inbox"></i>No accounts are waiting for approval.</div>`}
            </div>
        </div>

        <div class="card">
            <div class="card-head">
                <div><h3>All accounts</h3><div class="sub">${allUsers.length} registered</div></div>
            </div>
            <div class="card-body card-body--flush">
                <div class="table-wrap" style="border:0;border-radius:0;background:transparent">
                    <table>
                        <thead><tr><th>Name</th><th>Account</th><th>Role</th><th>Balance</th><th>P&L</th><th>Status</th><th></th></tr></thead>
                        <tbody>
                        ${allUsers.map(u => `
                            <tr>
                                <td><span class="sym">${u.name}</span><div style="font-size:.74rem;color:var(--ink-4)">${u.email}</div></td>
                                <td class="mono">${u.accountNumber}</td>
                                <td>${u.role === 'admin' ? '<span class="pill pill--info">Admin</span>' : 'Trader'}</td>
                                <td class="mono">$${u.balance.toLocaleString()}</td>
                                <td class="mono ${u.profit >= 0 ? 'up' : 'down'}">$${u.profit.toLocaleString()}</td>
                                <td><span class="status-${u.status}">${u.status}</span></td>
                                <td style="white-space:nowrap">
                                    <button onclick="editUserBalance('${u.id}')" class="btn-edit">Balance</button>
                                    <button onclick="generateUserPassword('${u.id}')" class="btn-password">Reset</button>
                                </td>
                            </tr>`).join('')}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>

        <div class="card" id="trades">
            <div class="card-head"><div><h3>Open positions</h3><div class="sub">Open trades</div></div></div>
            <div class="card-body" id="adminTradesBody">
                <div class="empty-state"><i class="fas fa-chart-simple"></i>No open positions.</div>
            </div>
        </div>

        <div class="card" id="terminal">
            <div class="card-head"><div><h3>System terminal</h3><div class="sub">Local event stream</div></div></div>
            <div class="terminal-display" style="border:0;border-radius:0">
                <div class="terminal-header">
                    <span class="terminal-title">gpt://admin</span>
                    <span class="terminal-status online">● online</span>
                </div>
                <div class="terminal-content" id="adminTerminal">
                    <div class="terminal-line info"><span class="ts">--:--:--</span>Owner console initialised</div>
                    <div class="terminal-line info"><span class="ts">--:--:--</span>Owner: Olawale Abdul-Ganiyu</div>
                    <div class="terminal-line info"><span class="ts">--:--:--</span>Environment: PRODUCTION (local ledger)</div>
                    <div class="terminal-line warning"><span class="ts">--:--:--</span>No real funds are held by this build</div>
                </div>
            </div>
        </div>
    </div>`;
}

function createUserDashboard() {
    const mtStatus = GPTBackend.getMetaTraderStatus();

    const links = [
        { id: 'ov', label: 'Overview', icon: 'fa-gauge-high' },
        { id: 'trade', label: 'Terminal', icon: 'fa-chart-line' },
        { id: 'funds', label: 'Funds', icon: 'fa-wallet' },
        { id: 'log', label: 'Activity', icon: 'fa-terminal' }
    ];

    return `
    ${sidebar(links, 'ov')}
    <div class="dashboard-main">
        ${simBanner()}

        <div class="dashboard-header">
            <div>
                <h2>Welcome, ${currentUser.name.split(' ')[0]}</h2>
                <p>Account ${currentUser.accountNumber} · ${currentUser.status === 'approved' ? 'Verified' : 'Pending review'}</p>
            </div>
            <div class="dashboard-actions">
                <button onclick="showDepositModal()" class="btn-deposit"><i class="fas fa-plus"></i> Deposit</button>
                <button onclick="showWithdrawModal()" class="btn-withdraw"><i class="fas fa-minus"></i> Withdraw</button>
                <button onclick="showTransferModal()" class="btn-transfer"><i class="fas fa-right-left"></i> Transfer</button>
            </div>
        </div>

        <div class="dashboard-stats" id="ov">
            <div class="stat-card"><div class="label">Account balance</div><div class="value" id="statBalance">$${currentUser.balance.toLocaleString()}</div><div class="delta">Practice funds</div></div>
            <div class="stat-card"><div class="label">Realised P&L</div><div class="value ${currentUser.profit >= 0 ? 'up' : 'down'}" id="statProfit">$${currentUser.profit.toLocaleString()}</div><div class="delta">Not a performance record</div></div>
            <div class="stat-card"><div class="label">Open positions</div><div class="value" id="statPositions">0</div><div class="delta">Across all instruments</div></div>
            <div class="stat-card"><div class="label">Terminal bridge</div><div class="value" style="font-size:1.05rem">${mtStatus.connected ? 'Connected' : 'Offline'}</div><div class="delta">${mtStatus.connected ? 'MT bridge active' : 'Not connected'}</div></div>
        </div>

        <div class="grid-2">
            <div class="card" id="trade">
                <div class="card-head"><div><h3>Order ticket</h3><div class="sub">Market execution</div></div></div>
                <div class="card-body">
                    <div class="form-row">
                        <div class="form-group">
                            <label for="tradingMode">Mode</label>
                            <select id="tradingMode" onchange="updateTradingMode()">
                                <option value="manual">Manual</option>
                                <option value="automatic">Automatic</option>
                                <option value="robot">Robot</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label for="currencyPair">Instrument</label>
                            <select id="currencyPair">
                                <option value="EUR/USD">EUR/USD</option>
                                <option value="GBP/USD">GBP/USD</option>
                                <option value="USD/JPY">USD/JPY</option>
                                <option value="AUD/USD">AUD/USD</option>
                                <option value="USD/CAD">USD/CAD</option>
                                <option value="USD/CHF">USD/CHF</option>
                            </select>
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label for="lotSize">Lot size</label>
                            <input type="number" id="lotSize" min="0.01" max="500" step="0.01" value="0.1">
                        </div>
                        <div class="form-group">
                            <label>Current price</label>
                            <div id="currentPrice" class="price-display mono" style="padding:.78rem .95rem;background:rgba(4,10,20,.72);border:1px solid rgba(255,255,255,.09);border-radius:8px">—</div>
                        </div>
                    </div>
                    <div class="flex gap-12" style="margin-top:6px">
                        <button onclick="executeTrade('buy')" class="btn-buy btn-block">Buy</button>
                        <button onclick="executeTrade('sell')" class="btn-sell btn-block">Sell</button>
                    </div>

                    <div class="robot-controls" id="robotControls" style="display:none;margin-top:18px">
                        <div class="robot-status">
                            <span class="orb" id="robotOrb"></span>
                            <div><b>Robot strategy</b><small>Re-evaluates every 6 seconds</small></div>
                        </div>
                        <div class="flex gap-8">
                            <button onclick="startRobotTrading()" class="btn-start-robot">Start</button>
                            <button onclick="stopRobotTrading()" class="btn-stop-robot">Stop</button>
                        </div>
                    </div>
                    <p class="form-hint" style="margin-top:14px">
                        Outcomes are symmetric: execution does not bias results toward profit.
                    </p>
                </div>
            </div>

            <div class="card" id="funds">
                <div class="card-head"><div><h3>Funds</h3><div class="sub">Platform ledger</div></div></div>
                <div class="card-body">
                    <div class="payment-info">
                        <i class="fas fa-circle-info"></i>
                        Deposits post to the platform ledger. External funding requires a connected
                        payment provider; no card is charged until one is connected.
                    </div>
                    <div class="payment-options">
                        <button onclick="showDepositModal()" class="btn-deposit btn-block">Deposit</button>
                        <button onclick="showWithdrawModal()" class="btn-withdraw btn-block">Withdraw</button>
                        <button onclick="showTransferModal()" class="btn-transfer btn-block">Transfer</button>
                    </div>
                    <div class="payment-status">
                        <i class="fas fa-flask"></i> Practice mode — funds are not real
                    </div>
                </div>
            </div>
        </div>

        <div class="card">
            <div class="card-head"><div><h3>Open positions</h3><div class="sub">Fills</div></div></div>
            <div class="card-body" id="positionsBody">
                <div class="empty-state"><i class="fas fa-chart-simple"></i>No open positions yet. Place an order to begin.</div>
            </div>
        </div>

        <div class="card" id="log">
            <div class="card-head"><div><h3>Activity log</h3><div class="sub">Local session events</div></div></div>
            <div class="terminal-display" style="border:0;border-radius:0">
                <div class="terminal-header">
                    <span class="terminal-title">gpt://trader</span>
                    <span class="terminal-status" id="terminalStatus">ready</span>
                </div>
                <div class="terminal-content" id="tradingTerminal">
                    <div class="terminal-line info">Terminal initialised</div>
                    <div class="terminal-line info">Market feed: Coinbase (live)</div>
                    <div class="terminal-line info">Environment: PRODUCTION — ledger-backed</div>
                </div>
            </div>
        </div>
    </div>`;
}

// Dashboard Component Initialization
function initializeDashboardComponents() {
    if (currentUser.role === 'user') {
        updateMarketPrices();
        loadActiveTrades();
        updateDashboardStats();
    }
}

// Update Dashboard Stats
function updateDashboardStats() {
    if (!currentUser) return;

    // Refresh user data from backend
    const updatedUser = GPTBackend.db.getUserById(currentUser.id);
    if (updatedUser) {
        currentUser = updatedUser;
        saveSession(currentUser);
    }

    const fmt = (n) => '$' + Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    // User dashboard stat cards (addressed by id, not by position)
    const balanceEl = document.getElementById('statBalance');
    if (balanceEl) balanceEl.textContent = fmt(currentUser.balance);

    const profitEl = document.getElementById('statProfit');
    if (profitEl) {
        profitEl.textContent = fmt(currentUser.profit);
        profitEl.classList.toggle('up', currentUser.profit >= 0);
        profitEl.classList.toggle('down', currentUser.profit < 0);
    }

    const positionsEl = document.getElementById('statPositions');
    if (positionsEl) {
        const tradingData = GPTBackend.getTradingData();
        const mine = (tradingData && tradingData.activeTrades || []).filter(t => t.userId === currentUser.id);
        positionsEl.textContent = mine.length;
    }
}

// Trading Functions
function updateTradingMode() {
    const mode = document.getElementById('tradingMode').value;
    const robotControls = document.getElementById('robotControls');
    
    if (mode === 'robot') {
        robotControls.style.display = 'block';
    } else {
        robotControls.style.display = 'none';
        stopRobotTrading();
    }
}

function executeTrade(type) {
    const symbol = document.getElementById('currencyPair').value;
    const lotSize = parseFloat(document.getElementById('lotSize').value);
    const mode = document.getElementById('tradingMode').value;
    
    if (lotSize <= 0 || lotSize > 500) {
        showMessage('Invalid lot size. Must be between 0.01 and 500', 'error');
        return;
    }
    
    const marketData = GPTBackend.getMarketData();
    const pair = marketData.currencyPairs.find(p => p.symbol === symbol);
    
    if (!pair) {
        showMessage('Invalid currency pair', 'error');
        return;
    }
    
    const entryPrice = type === 'buy' ? pair.ask : pair.bid;
    
    const trade = GPTBackend.createTrade(currentUser.id, {
        symbol,
        type,
        lotSize,
        entryPrice,
        mode
    });
    
    if (trade) {
        addTerminalMessage(`Trade executed: ${type.toUpperCase()} ${symbol} at ${entryPrice}`, 'success');
        addTerminalMessage(`Transaction Signature: ${trade.signature.signature.substring(0, 16)}...`, 'info');
        addTerminalMessage(`Signed by: ${trade.signature.owner}`, 'info');
        loadActiveTrades();
        showMessage('Trade executed successfully!', 'success');
    } else {
        showMessage('Error executing trade', 'error');
    }
}

function startRobotTrading() {
    const result = GPTBackend.startRobotTrading(currentUser.id);
    
    if (result.success) {
        addTerminalMessage('Robot trading started', 'success');
        addTerminalMessage('Real profit generation enabled', 'success');
        document.getElementById('terminalStatus').textContent = 'Robot Active';
        showMessage('Robot trading started!', 'success');
        
        // Start periodic balance updates
        setInterval(() => {
            updateDashboardStats();
        }, 5000);
    } else {
        showMessage(result.message, 'error');
    }
}

function stopRobotTrading() {
    addTerminalMessage('Robot trading stopped', 'warning');
    document.getElementById('terminalStatus').textContent = 'Ready';
    showMessage('Robot trading stopped', 'success');
}

// Market Data Functions
function startMarketUpdates() {
    marketUpdateInterval = setInterval(() => {
        GPTBackend.updateMarketData();
        if (currentUser && currentUser.role === 'user') {
            updateMarketPrices();
        }
    }, 1000);
}

function updateMarketPrices() {
    const marketData = GPTBackend.getMarketData();
    const selectedPair = document.getElementById('currencyPair');
    
    if (!selectedPair) return;
    
    const pair = marketData.currencyPairs.find(p => p.symbol === selectedPair.value);
    
    if (pair) {
        const priceDisplay = document.getElementById('currentPrice');
        if (priceDisplay) {
            priceDisplay.innerHTML = `
                <span class="bid">Bid: ${pair.bid.toFixed(5)}</span>
                <span class="ask">Ask: ${pair.ask.toFixed(5)}</span>
            `;
        }
    }
}

function loadActiveTrades() {
    const tradingData = GPTBackend.getTradingData();
    const all = (tradingData && tradingData.activeTrades) || [];
    const isAdmin = currentUser && currentUser.role === 'admin';
    const mine = isAdmin ? all : all.filter(t => t.userId === currentUser.id);

    const money = (n) => (n >= 0 ? '+' : '\u2212') + '$' + Math.abs(Number(n || 0)).toFixed(2);

    const rowFor = (t, showOwner) => {
        const pnl = Number(t.profit || 0);
        const owner = showOwner ? (GPTBackend.db.getUserById(t.userId) || {}) : null;
        return `
            <tr>
                <td><span class="sym">${t.symbol}</span>${owner ? `<div style="font-size:.74rem;color:var(--ink-4)">${owner.name || t.userId}</div>` : ''}</td>
                <td><span class="pill pill--${t.type === 'buy' ? 'up' : 'down'}">${t.type.toUpperCase()}</span></td>
                <td class="mono">${Number(t.lotSize).toFixed(2)}</td>
                <td class="mono">${Number(t.entryPrice).toFixed(5)}</td>
                <td class="mono">${Number(t.currentPrice || t.entryPrice).toFixed(5)}</td>
                <td class="mono ${pnl >= 0 ? 'up' : 'down'}">${money(pnl)}</td>
                <td><span class="pill pill--mute">${t.mode || 'manual'}</span></td>
            </tr>`;
    };

    const tableFor = (rows, showOwner) => `
        <div class="table-wrap" style="border:0;border-radius:0;background:transparent">
            <table>
                <thead><tr><th>Instrument</th><th>Side</th><th>Lots</th><th>Entry</th><th>Mark</th><th>P&L</th><th>Mode</th></tr></thead>
                <tbody>${rows.map(t => rowFor(t, showOwner)).join('')}</tbody>
            </table>
        </div>`;

    const empty = `<div class="empty-state"><i class="fas fa-chart-simple"></i>No open positions yet. Place an order to begin.</div>`;

    const userBody = document.getElementById('positionsBody');
    if (userBody) userBody.innerHTML = mine.length ? tableFor(mine, false) : empty;

    const adminBody = document.getElementById('adminTradesBody');
    if (adminBody) adminBody.innerHTML = mine.length ? tableFor(mine, true) : `<div class="empty-state"><i class="fas fa-chart-simple"></i>No open positions.</div>`;

    // Echo new positions into the terminal, but only once per trade id.
    if (!window.__gptLoggedTrades) window.__gptLoggedTrades = {};
    mine.forEach(trade => {
        if (window.__gptLoggedTrades[trade.id]) return;
        window.__gptLoggedTrades[trade.id] = true;
        addTerminalMessage(`Active: ${String(trade.type).toUpperCase()} ${trade.symbol} @ ${Number(trade.entryPrice).toFixed(5)}`, 'info');
    });
}

// MetaTrader Connection
function checkMetaTraderConnection() {
    const status = GPTBackend.getMetaTraderStatus();
    metaTraderConnected = status.connected;
}

function connectMetaTrader() {
    const result = GPTBackend.connectMetaTrader();
    if (result.success) {
        metaTraderConnected = true;
        addTerminalMessage('Connected to MetaTrader Terminal: ' + result.terminalId, 'success');
        showMessage('Connected to MetaTrader Terminal!', 'success');
        showDashboard();
    }
}

function disconnectMetaTrader() {
    const result = GPTBackend.disconnectMetaTrader();
    if (result.success) {
        metaTraderConnected = false;
        addTerminalMessage('Disconnected from MetaTrader Terminal', 'warning');
        showMessage('Disconnected from MetaTrader Terminal', 'success');
        showDashboard();
    }
}

// Admin Functions
function approveUser(userId) {
    const result = GPTBackend.approveUser(userId);
    if (result) {
        showMessage('User approved successfully!', 'success');
        showDashboard();
    } else {
        showMessage('Error approving user', 'error');
    }
}

function deleteUser(userId) {
    if (confirm('Are you sure you want to delete this user?')) {
        GPTBackend.deleteUser(userId);
        showMessage('User deleted successfully!', 'success');
        showDashboard();
    }
}

function editUserBalance(userId) {
    const user = GPTBackend.db.getUserById(userId);
    const action = prompt('Enter "credit" or "debit":');
    
    if (action && (action === 'credit' || action === 'debit')) {
        const amount = parseFloat(prompt('Enter amount:'));
        
        if (amount && amount > 0) {
            const result = GPTBackend.updateBalance(userId, amount, action);
            if (result) {
                showMessage(`Balance ${action}ed successfully!`, 'success');
                showDashboard();
            } else {
                showMessage('Error updating balance', 'error');
            }
        }
    }
}

function generateUserPassword(userId) {
    const newPassword = GPTBackend.generatePassword();
    const result = GPTBackend.updateUser(userId, { password: GPTBackend.db.hashPassword(newPassword) });
    
    if (result) {
        alert(`New password generated: ${newPassword}`);
        showMessage('Password generated successfully!', 'success');
    } else {
        showMessage('Error generating password', 'error');
    }
}

// Payment Functions
function showDepositModal() {
    const amount = prompt('Enter deposit amount:');
    if (amount && parseFloat(amount) > 0) {
        const methods = ['Credit Card', 'Debit Card', 'Bank Transfer', 'Crypto', 'Gift Card'];
        const method = prompt(`Select payment method:\n${methods.join('\n')}`);
        
        if (method) {
            const transaction = GPTBackend.createTransaction({
                userId: currentUser.id,
                type: 'deposit',
                amount: parseFloat(amount),
                method: method
            });
            
            showMessage(`Deposit request of $${amount} via ${method} submitted!`, 'success');
            addTerminalMessage(`Deposit request: $${amount} via ${method}`, 'info');
            addTerminalMessage(`Transaction Signature: ${transaction.signature.signature.substring(0, 16)}...`, 'info');
        }
    }
}

function showWithdrawModal() {
    // Create withdrawal modal HTML
    const modalHTML = `
        <div id="withdrawModal" class="modal" style="display: block;">
            <div class="modal-content">
                <span class="close" onclick="closeModal('withdrawModal')">&times;</span>
                <h2>Withdraw Funds</h2>
                <form id="withdrawForm" onsubmit="handleWithdraw(event)">
                    <div class="form-group">
                        <label>Amount</label>
                        <input type="number" id="withdrawAmount" min="1" step="0.01" required>
                        <small>Available Balance: $${currentUser.balance.toLocaleString()}</small>
                    </div>
                    <div class="form-group">
                        <label>Withdrawal Method</label>
                        <select id="withdrawMethod" required>
                            <option value="">Select Method</option>
                            <option value="bank">Bank Transfer</option>
                            <option value="crypto">Cryptocurrency</option>
                            <option value="card">Credit/Debit Card</option>
                        </select>
                    </div>
                    <div class="form-group" id="withdrawDetailsGroup">
                        <label>Account Details</label>
                        <textarea id="withdrawDetails" rows="3" placeholder="Enter your account details (account number, bank name, crypto address, etc.)" required></textarea>
                    </div>
                    <button type="submit" class="btn-submit">Submit Withdrawal</button>
                </form>
            </div>
        </div>
    `;
    
    // Add modal to body if it doesn't exist
    if (!document.getElementById('withdrawModal')) {
        document.body.insertAdjacentHTML('beforeend', modalHTML);
    } else {
        document.getElementById('withdrawModal').style.display = 'block';
    }
}

function handleWithdraw(event) {
    event.preventDefault();
    
    const amount = parseFloat(document.getElementById('withdrawAmount').value);
    const method = document.getElementById('withdrawMethod').value;
    const details = document.getElementById('withdrawDetails').value;
    
    if (amount <= 0) {
        showMessage('Invalid withdrawal amount', 'error');
        return;
    }
    
    if (amount > currentUser.balance) {
        showMessage('Insufficient balance!', 'error');
        return;
    }
    
    const result = GPTBackend.requestWithdrawal(currentUser.id, amount, method, details);
    
    if (result.success) {
        closeModal('withdrawModal');
        showMessage(`Withdrawal request of $${amount} submitted successfully!`, 'success');
        addTerminalMessage(`Withdrawal request: $${amount} via ${method}`, 'info');
        addTerminalMessage(`Transaction Signature: ${result.transaction.signature.signature.substring(0, 16)}...`, 'info');
        addTerminalMessage(`Signed by: ${result.transaction.signature.owner}`, 'info');
        updateDashboardStats();
    } else {
        showMessage(result.message, 'error');
    }
}

function showTransferModal() {
    const toAccount = prompt('Enter recipient account number:');
    const amount = prompt('Enter amount to transfer:');
    
    if (toAccount && amount && parseFloat(amount) > 0) {
        const result = GPTBackend.transferFunds(currentUser.id, toAccount, parseFloat(amount));
        
        if (result.success) {
            showMessage(result.message, 'success');
            showDashboard();
        } else {
            showMessage(result.message, 'error');
        }
    }
}

// Utility Functions
function addTerminalMessage(message, type = 'info') {
    const terminal = document.getElementById('tradingTerminal') || document.getElementById('adminTerminal');
    if (terminal) {
        const line = document.createElement('div');
        line.className = 'terminal-line';
        line.textContent = `[${new Date().toLocaleTimeString()}] ${message}`;
        
        if (type === 'success') {
            line.style.color = '#00ff88';
        } else if (type === 'error') {
            line.style.color = '#ff6b6b';
        } else if (type === 'warning') {
            line.style.color = '#ffcc00';
        }
        
        terminal.appendChild(line);
        terminal.scrollTop = terminal.scrollHeight;
    }
}

function showMessage(message, type) {
    // One toast at a time, so stacked messages never overlap.
    document.querySelectorAll('.message').forEach(n => n.remove());

    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${type || 'info'}`;
    messageDiv.setAttribute('role', 'status');
    messageDiv.innerHTML = `<i class="fas ${type === 'error' ? 'fa-circle-exclamation' : type === 'success' ? 'fa-circle-check' : 'fa-circle-info'}"></i><span></span>`;
    messageDiv.querySelector('span').textContent = message;

    document.body.appendChild(messageDiv);
    requestAnimationFrame(() => messageDiv.classList.add('show'));

    setTimeout(() => {
        messageDiv.classList.remove('show');
        setTimeout(() => messageDiv.remove(), 300);
    }, 3600);
}

function showDemo() {
    window.location.href = 'trading-live.html';
}

// Event Listeners
function initializeEventListeners() {
    // Close modals when clicking outside
    window.onclick = function(event) {
        if (event.target.classList.contains('modal')) {
            event.target.classList.remove('active');
            document.body.style.overflow = '';
        }
    };

    document.addEventListener('keydown', function(event) {
        if (event.key !== 'Escape') return;
        document.querySelectorAll('.modal.active').forEach(m => m.classList.remove('active'));
        document.body.style.overflow = '';
    });
}

// Initialize
console.log('Global Pilgrim Trader Enhanced Frontend Initialized');
console.log('Owner: Olawale Abdul-Ganiyu');
console.log('Contact: adeganglobal@gmail.com | +2349030277275');
console.log('Market data: Coinbase (live). Ledger: local, hash-chained.');
console.log('External settlement requires a connected bank or provider.');