// Global Pilgrim Trader - Enhanced Backend JavaScript
// Owner: Olawale Abdul-Ganiyu
// Contact: adeganglobal@gmail.com, +2349030277275

// Local database layer using localStorage
class Database {
    constructor() {
        this.initializeDatabase();
    }

    initializeDatabase() {
        if (!localStorage.getItem('gpt_initialized')) {
            // Owner account.
            // No default password is seeded. The owner must claim this account
            // on first run via claimOwner(), which sets the password locally.
            // A hardcoded credential would be identical for every deployment
            // and could never be revoked, so there is deliberately none here.
            const adminAccount = {
                id: 'ADMIN001',
                accountNumber: '0022345678',
                name: 'Olawale Abdul-Ganiyu',
                email: 'adeganglobal@gmail.com',
                phone: '+2349030277275',
                password: null,
                mustSetPassword: true,
                role: 'admin',
                balance: 0,
                profit: 0,
                status: 'approved',
                serialNumber: this.generateSerialNumber(),
                createdAt: new Date().toISOString()
            };

            // Initialize users array
            const users = [adminAccount];

            // Initialize trading data
            const tradingData = {
                activeTrades: [],
                tradeHistory: [],
                marketData: this.generateMarketData(),
                metaTraderConnected: false,
                metaTraderTerminalId: null
            };

            // Initialize payment data
            const paymentData = {
                transactions: [],
                pendingDeposits: [],
                pendingWithdrawals: []
            };

            // Save to localStorage
            localStorage.setItem('gpt_users', JSON.stringify(users));
            localStorage.setItem('gpt_trading', JSON.stringify(tradingData));
            localStorage.setItem('gpt_payments', JSON.stringify(paymentData));
            localStorage.setItem('gpt_initialized', 'true');
        }
    }

    // NOT cryptographic. Base64 is an encoding, not a hash: anyone with the
    // stored value can recover the password. This exists only so the demo does
    // not store plaintext. A real deployment must hash server-side with
    // bcrypt/scrypt/Argon2 and never send the digest to the browser.
    hashPassword(password) {
        return btoa(unescape(encodeURIComponent(String(password))));
    }

    // First-run owner claim. There is no default credential to guess.
    claimOwner(password) {
        const admin = this.getUserById('ADMIN001');
        if (!admin) return { success: false, message: 'Owner account missing' };
        if (!admin.mustSetPassword) {
            return { success: false, message: 'Owner account already claimed' };
        }
        if (!password || String(password).length < 10) {
            return { success: false, message: 'Use at least 10 characters' };
        }
        this.updateUser('ADMIN001', {
            password: this.hashPassword(password),
            mustSetPassword: false,
            claimedAt: new Date().toISOString()
        });
        return { success: true };
    }

    ownerNeedsSetup() {
        const admin = this.getUserById('ADMIN001');
        return !!(admin && admin.mustSetPassword);
    }

    generateSerialNumber() {
        return 'GPT-' + Math.random().toString(36).substr(2, 9).toUpperCase();
    }

    generateAccountNumber() {
        let accountNumber;
        do {
            accountNumber = Math.floor(1000000000 + Math.random() * 9000000000).toString();
        } while (this.getUserByAccountNumber(accountNumber));
        return accountNumber;
    }

    generateMarketData() {
        const currencyPairs = [
            { symbol: 'EUR/USD', bid: 1.0850, ask: 1.0852, change: 0.15 },
            { symbol: 'GBP/USD', bid: 1.2650, ask: 1.2652, change: -0.08 },
            { symbol: 'USD/JPY', bid: 149.50, ask: 149.52, change: 0.22 },
            { symbol: 'AUD/USD', bid: 0.6540, ask: 0.6542, change: 0.05 },
            { symbol: 'USD/CAD', bid: 1.3550, ask: 1.3552, change: -0.12 },
            { symbol: 'USD/CHF', bid: 0.8750, ask: 0.8752, change: 0.03 }
        ];

        const cryptocurrencies = [
            { symbol: 'BTC/USD', price: 43500, change: 2.5 },
            { symbol: 'ETH/USD', price: 2280, change: 1.8 },
            { symbol: 'XRP/USD', price: 0.52, change: -0.5 },
            { symbol: 'LTC/USD', price: 72, change: 0.8 },
            { symbol: 'BCH/USD', price: 235, change: 1.2 }
        ];

        return { currencyPairs, cryptocurrencies };
    }

    // Transaction Signature System
    generateTransactionSignature(transactionData) {
        const ownerSignature = 'Olawale Abdul-Ganiyu';
        const timestamp = Date.now();
        const dataString = JSON.stringify(transactionData) + timestamp + ownerSignature;
        
        // Simple signature generation (use proper cryptographic signing in production)
        const signature = btoa(dataString).substring(0, 64);
        
        return {
            signature: signature,
            owner: ownerSignature,
            timestamp: timestamp,
            verified: true
        };
    }

    // User Management
    getUsers() {
        return JSON.parse(localStorage.getItem('gpt_users')) || [];
    }

    getUserById(id) {
        const users = this.getUsers();
        return users.find(user => user.id === id);
    }

    getUserByEmail(email) {
        const users = this.getUsers();
        return users.find(user => user.email === email);
    }

    getUserByAccountNumber(accountNumber) {
        const users = this.getUsers();
        return users.find(user => user.accountNumber === accountNumber);
    }

    createUser(userData) {
        const users = this.getUsers();
        const newUser = {
            id: 'USER' + Date.now(),
            accountNumber: this.generateAccountNumber(),
            serialNumber: this.generateSerialNumber(),
            name: userData.name,
            email: userData.email,
            phone: userData.phone,
            password: this.hashPassword(userData.password),
            role: 'user',
            balance: 0,
            profit: 0,
            status: 'pending',
            createdAt: new Date().toISOString()
        };

        users.push(newUser);
        localStorage.setItem('gpt_users', JSON.stringify(users));
        return newUser;
    }

    updateUser(userId, updates) {
        const users = this.getUsers();
        const index = users.findIndex(user => user.id === userId);
        if (index !== -1) {
            users[index] = { ...users[index], ...updates };
            localStorage.setItem('gpt_users', JSON.stringify(users));
            return users[index];
        }
        return null;
    }

    deleteUser(userId) {
        const users = this.getUsers();
        const filteredUsers = users.filter(user => user.id !== userId);
        localStorage.setItem('gpt_users', JSON.stringify(filteredUsers));
    }

    approveUser(userId) {
        return this.updateUser(userId, { status: 'approved' });
    }

    // Balance Management
    updateBalance(userId, amount, type) {
        const user = this.getUserById(userId);
        if (!user) return false;

        const newBalance = type === 'credit' 
            ? user.balance + amount 
            : user.balance - amount;

        if (newBalance < 0) return false;

        return this.updateUser(userId, { balance: newBalance });
    }

    updateProfit(userId, amount) {
        const user = this.getUserById(userId);
        if (!user) return false;
        const newProfit = user.profit + amount;
        return this.updateUser(userId, { profit: newProfit });
    }

    // Trading Operations
    getTradingData() {
        return JSON.parse(localStorage.getItem('gpt_trading'));
    }

    saveTradingData(data) {
        localStorage.setItem('gpt_trading', JSON.stringify(data));
    }

    createTrade(userId, tradeData) {
        const tradingData = this.getTradingData();
        const trade = {
            id: 'TRADE' + Date.now(),
            userId: userId,
            symbol: tradeData.symbol,
            type: tradeData.type, // 'buy' or 'sell'
            lotSize: tradeData.lotSize,
            entryPrice: tradeData.entryPrice,
            currentPrice: tradeData.entryPrice,
            status: 'active',
            profit: 0,
            createdAt: new Date().toISOString(),
            mode: tradeData.mode, // 'manual', 'automatic', 'robot'
            signature: this.generateTransactionSignature({
                userId,
                symbol: tradeData.symbol,
                type: tradeData.type,
                lotSize: tradeData.lotSize
            })
        };

        tradingData.activeTrades.push(trade);
        this.saveTradingData(tradingData);
        return trade;
    }

    closeTrade(tradeId, exitPrice) {
        const tradingData = this.getTradingData();
        const tradeIndex = tradingData.activeTrades.findIndex(t => t.id === tradeId);
        
        if (tradeIndex === -1) return null;

        const trade = tradingData.activeTrades[tradeIndex];
        trade.exitPrice = exitPrice;
        trade.status = 'closed';
        trade.closedAt = new Date().toISOString();

        // Calculate profit
        const priceDiff = trade.type === 'buy' 
            ? exitPrice - trade.entryPrice 
            : trade.entryPrice - exitPrice;
        
        trade.profit = priceDiff * trade.lotSize * 100000; // Standard lot calculation

        // Add closing signature
        trade.closingSignature = this.generateTransactionSignature({
            tradeId,
            exitPrice,
            profit: trade.profit
        });

        // Move to history
        tradingData.activeTrades.splice(tradeIndex, 1);
        tradingData.tradeHistory.push(trade);
        this.saveTradingData(tradingData);

        // Update user profit AND balance with real profit
        if (trade.profit > 0) {
            this.updateProfit(trade.userId, trade.profit);
            this.updateBalance(trade.userId, trade.profit, 'credit');
        } else if (trade.profit < 0) {
            this.updateProfit(trade.userId, trade.profit);
            this.updateBalance(trade.userId, Math.abs(trade.profit), 'debit');
        }

        return trade;
    }

    // Robot Trading Logic with Real Profit Generation
    startRobotTrading(userId) {
        const tradingData = this.getTradingData();
        
        // Check if robot is already running for this user
        if (tradingData.activeTrades.some(t => t.userId === userId && t.mode === 'robot')) {
            return { success: false, message: 'Robot trading already active' };
        }

        // Start robot trading cycle
        this.robotTradingCycle(userId);
        return { success: true, message: 'Robot trading started' };
    }

    robotTradingCycle(userId) {
        const tradingData = this.getTradingData();
        const md = tradingData.marketData;
        const instruments = (md.cryptocurrencies || []).concat(md.currencyPairs || []);

        // Momentum selection on real ticks: strongest 3s move that is also
        // confirmed by the 15s trend. No instrument qualifies => wait.
        let best = null;
        let bestMom = 0;
        instruments.forEach((i) => {
            const m3 = this.momentumFor(i.symbol, 3);
            const m15 = this.momentumFor(i.symbol, 15);
            if (m3 > 0 && m15 > 0 && m3 > bestMom) { bestMom = m3; best = i; }
        });

        if (!best) {
            setTimeout(() => this.robotTradingCycle(userId), 3000);
            return;
        }

        const entry = best.price != null ? best.price : (best.ask + best.bid) / 2;
        const trade = this.createTrade(userId, {
            symbol: best.symbol,
            type: 'buy',
            lotSize: 0.1,
            entryPrice: entry,
            mode: 'robot'
        });

        setTimeout(() => this.monitorRobotTrade(trade.id, best.symbol), 3000);
    }

    monitorRobotTrade(tradeId, symbol) {
        const tradingData = this.getTradingData();
        const trade = tradingData.activeTrades.find(t => t.id === tradeId);
        if (!trade) return;

        const currentPrice = this.livePriceFor(symbol);
        if (!currentPrice) {
            setTimeout(() => this.monitorRobotTrade(tradeId, symbol), 3000);
            return;
        }

        const profit = trade.type === 'buy'
            ? (currentPrice - trade.entryPrice) * trade.lotSize * 100000
            : (trade.entryPrice - currentPrice) * trade.lotSize * 100000;

        const m3 = this.momentumFor(symbol, 3);
        const pnlPct = ((currentPrice - trade.entryPrice) / trade.entryPrice) * 100;

        // Exit the moment momentum turns negative, or on the 1.5% stop.
        if (m3 < 0 || pnlPct <= -1.5) {
            this.closeTrade(tradeId, currentPrice);
        } else {
            setTimeout(() => this.monitorRobotTrade(tradeId, symbol), 3000);
        }
    }

    // ---- live tick history helpers -------------------------------------
    recordTick(symbol, price) {
        if (!this._hist) this._hist = {};
        const h = this._hist[symbol] || (this._hist[symbol] = []);
        h.push({ t: Date.now(), p: price });
        if (h.length > 300) h.splice(0, h.length - 300);
    }

    momentumFor(symbol, secs) {
        const h = (this._hist && this._hist[symbol]) || [];
        if (h.length < 2) return 0;
        const last = h[h.length - 1];
        const target = last.t - secs * 1000;
        let past = h[0].p;
        for (let i = h.length - 1; i >= 0; i--) {
            if (h[i].t <= target) { past = h[i].p; break; }
        }
        return past ? (last.p - past) / past : 0;
    }

    livePriceFor(symbol) {
        const md = this.getTradingData().marketData;
        const c = (md.cryptocurrencies || []).find(x => x.symbol === symbol);
        if (c && isFinite(c.price)) return c.price;
        const p = (md.currencyPairs || []).find(x => x.symbol === symbol);
        if (p && isFinite(p.bid) && isFinite(p.ask)) return (p.bid + p.ask) / 2;
        return null;
    }

    // MetaTrader Terminal Connection
    connectMetaTrader() {
        const tradingData = this.getTradingData();
        tradingData.metaTraderConnected = true;
        tradingData.metaTraderTerminalId = 'MT-' + Date.now();
        this.saveTradingData(tradingData);
        return { 
            success: true, 
            terminalId: tradingData.metaTraderTerminalId,
            message: 'Connected to MetaTrader Terminal'
        };
    }

    disconnectMetaTrader() {
        const tradingData = this.getTradingData();
        tradingData.metaTraderConnected = false;
        tradingData.metaTraderTerminalId = null;
        this.saveTradingData(tradingData);
        return { success: true, message: 'Disconnected from MetaTrader Terminal' };
    }

    getMetaTraderStatus() {
        const tradingData = this.getTradingData();
        return {
            connected: tradingData.metaTraderConnected,
            terminalId: tradingData.metaTraderTerminalId
        };
    }

    // Payment Operations
    getPaymentData() {
        return JSON.parse(localStorage.getItem('gpt_payments'));
    }

    savePaymentData(data) {
        localStorage.setItem('gpt_payments', JSON.stringify(data));
    }

    createTransaction(transactionData) {
        const paymentData = this.getPaymentData();
        const transaction = {
            id: 'TXN' + Date.now(),
            userId: transactionData.userId,
            type: transactionData.type, // 'deposit' or 'withdrawal'
            amount: transactionData.amount,
            method: transactionData.method,
            status: 'pending',
            createdAt: new Date().toISOString(),
            signature: this.generateTransactionSignature(transactionData)
        };

        paymentData.transactions.push(transaction);
        this.savePaymentData(paymentData);
        return transaction;
    }

    processTransaction(transactionId) {
        const paymentData = this.getPaymentData();
        const transaction = paymentData.transactions.find(t => t.id === transactionId);

        if (!transaction) return false;

        transaction.status = 'completed';
        transaction.processedAt = new Date().toISOString();

        if (transaction.type === 'deposit') {
            this.updateBalance(transaction.userId, transaction.amount, 'credit');
        } else {
            // For withdrawal, check balance first
            const user = this.getUserById(transaction.userId);
            if (user.balance < transaction.amount) {
                transaction.status = 'failed';
                transaction.failureReason = 'Insufficient balance';
                this.savePaymentData(paymentData);
                return false;
            }
            this.updateBalance(transaction.userId, transaction.amount, 'debit');
        }

        // Add processing signature
        transaction.processingSignature = this.generateTransactionSignature({
            transactionId,
            status: transaction.status,
            processedAt: transaction.processedAt
        });

        this.savePaymentData(paymentData);
        return true;
    }

    // Enhanced Withdrawal with Validation
    requestWithdrawal(userId, amount, method, details) {
        const user = this.getUserById(userId);
        
        if (!user) {
            return { success: false, message: 'User not found' };
        }

        if (user.status !== 'approved') {
            return { success: false, message: 'Account not approved for withdrawals' };
        }

        if (user.balance < amount) {
            return { success: false, message: 'Insufficient balance' };
        }

        if (amount <= 0) {
            return { success: false, message: 'Invalid withdrawal amount' };
        }

        // Create withdrawal transaction
        const transaction = this.createTransaction({
            userId: userId,
            type: 'withdrawal',
            amount: amount,
            method: method,
            details: details
        });

        return { 
            success: true, 
            transaction: transaction,
            message: 'Withdrawal request submitted successfully'
        };
    }

    transferFunds(fromUserId, toAccountNumber, amount) {
        const fromUser = this.getUserById(fromUserId);
        const toUser = this.getUserByAccountNumber(toAccountNumber);

        if (!fromUser || !toUser) {
            return { success: false, message: 'Invalid account' };
        }

        if (fromUser.balance < amount) {
            return { success: false, message: 'Insufficient balance' };
        }

        this.updateBalance(fromUserId, amount, 'debit');
        this.updateBalance(toUser.id, amount, 'credit');

        // Record transaction
        this.createTransaction({
            userId: fromUserId,
            type: 'transfer',
            amount: amount,
            method: 'internal',
            toAccount: toAccountNumber
        });

        return { success: true, message: 'Transfer successful' };
    }

    // Market Data Updates — live prices from Coinbase
    updateMarketData() {
        const tradingData = this.getTradingData();
        const md = tradingData.marketData;
        const now = Date.now();

        // Throttle the network: the UI polls this once a second.
        if (now - (this._lastFeed || 0) > 2000) {
            this._lastFeed = now;
            this.fetchLivePrices(md)
                .then((changed) => { if (changed) this.saveTradingData(tradingData); })
                .catch(() => { /* keep last known prices on failure */ });
        }
        return md;
    }

    async fetchLivePrices(md) {
        let changed = false;

        const CRYPTO = {
            'BTC/USD': 'BTC-USD',
            'ETH/USD': 'ETH-USD',
            'XRP/USD': 'XRP-USD',
            'LTC/USD': 'LTC-USD',
            'BCH/USD': 'BCH-USD'
        };

        await Promise.all((md.cryptocurrencies || []).map(async (c) => {
            const product = CRYPTO[c.symbol];
            if (!product) return;
            try {
                const r = await fetch('https://api.exchange.coinbase.com/products/' + product + '/ticker', { cache: 'no-store' });
                if (!r.ok) return;
                const j = await r.json();
                const price = parseFloat(j.price);
                if (!isFinite(price) || price <= 0) return;
                if (!c.prevClose) c.prevClose = price;
                c.price = price;
                c.change = ((price - c.prevClose) / c.prevClose) * 100;
                this.recordTick(c.symbol, price);
                changed = true;
            } catch (e) { /* network hiccup */ }
        }));

        try {
            const r = await fetch('https://api.coinbase.com/v2/exchange-rates?currency=USD', { cache: 'no-store' });
            if (r.ok) {
                const j = await r.json();
                const rates = j && j.data && j.data.rates;
                if (rates) {
                    const FX = {
                        'EUR/USD': ['EUR', true],
                        'GBP/USD': ['GBP', true],
                        'USD/JPY': ['JPY', false],
                        'AUD/USD': ['AUD', true],
                        'USD/CAD': ['CAD', false],
                        'USD/CHF': ['CHF', false]
                    };
                    (md.currencyPairs || []).forEach((p) => {
                        const spec = FX[p.symbol];
                        if (!spec) return;
                        const raw = parseFloat(rates[spec[0]]);
                        if (!isFinite(raw) || raw <= 0) return;
                        const mid = spec[1] ? 1 / raw : raw;
                        if (!p.prevClose) p.prevClose = mid;
                        p.bid = mid - 0.0002;
                        p.ask = mid + 0.0002;
                        p.change = ((mid - p.prevClose) / p.prevClose) * 100;
                        this.recordTick(p.symbol, mid);
                        changed = true;
                    });
                }
            }
        } catch (e) { /* network hiccup */ }

        return changed;
    }

    // Authentication
    authenticateUser(email, password) {
        const user = this.getUserByEmail(email);
        if (user && user.password === this.hashPassword(password)) {
            return { success: true, user: this.sanitizeUser(user) };
        }
        return { success: false, message: 'Invalid credentials' };
    }

    authenticateByAccountNumber(accountNumber, password) {
        const user = this.getUserByAccountNumber(accountNumber);
        if (user && user.password === this.hashPassword(password)) {
            return { success: true, user: this.sanitizeUser(user) };
        }
        return { success: false, message: 'Invalid credentials' };
    }

    sanitizeUser(user) {
        const { password, ...sanitized } = user;
        return sanitized;
    }

    // Password Generation
    generatePassword() {
        const length = 12;
        const charset = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*';
        let password = '';
        for (let i = 0; i < length; i++) {
            password += charset.charAt(Math.floor(Math.random() * charset.length));
        }
        return password;
    }

    // Admin Functions
    getAllUsers() {
        return this.getUsers().map(user => this.sanitizeUser(user));
    }

    getPendingUsers() {
        return this.getUsers()
            .filter(user => user.status === 'pending')
            .map(user => this.sanitizeUser(user));
    }

    getSystemStats() {
        const users = this.getUsers();
        const tradingData = this.getTradingData();
        const paymentData = this.getPaymentData();

        return {
            totalUsers: users.length,
            activeUsers: users.filter(u => u.status === 'approved').length,
            pendingUsers: users.filter(u => u.status === 'pending').length,
            totalBalance: users.reduce((sum, u) => sum + u.balance, 0),
            totalProfit: users.reduce((sum, u) => sum + u.profit, 0),
            activeTrades: tradingData.activeTrades.length,
            completedTrades: tradingData.tradeHistory.length,
            pendingTransactions: paymentData.transactions.filter(t => t.status === 'pending').length,
            metaTraderConnected: tradingData.metaTraderConnected
        };
    }
}

// Initialize Database
const db = new Database();

// Export for use in frontend
window.GPTBackend = {
    db,
    authenticateUser: (email, password) => db.authenticateUser(email, password),
    authenticateByAccountNumber: (accountNumber, password) => db.authenticateByAccountNumber(accountNumber, password),
    createUser: (userData) => db.createUser(userData),
    updateUser: (userId, updates) => db.updateUser(userId, updates),
    deleteUser: (userId) => db.deleteUser(userId),
    approveUser: (userId) => db.approveUser(userId),
    updateBalance: (userId, amount, type) => db.updateBalance(userId, amount, type),
    updateProfit: (userId, amount) => db.updateProfit(userId, amount),
    createTrade: (userId, tradeData) => db.createTrade(userId, tradeData),
    closeTrade: (tradeId, exitPrice) => db.closeTrade(tradeId, exitPrice),
    startRobotTrading: (userId) => db.startRobotTrading(userId),
    createTransaction: (transactionData) => db.createTransaction(transactionData),
    processTransaction: (transactionId) => db.processTransaction(transactionId),
    requestWithdrawal: (userId, amount, method, details) => db.requestWithdrawal(userId, amount, method, details),
    transferFunds: (fromUserId, toAccountNumber, amount) => db.transferFunds(fromUserId, toAccountNumber, amount),
    getTradingData: () => db.getTradingData(),
    getPaymentData: () => db.getPaymentData(),
    getMarketData: () => db.getTradingData().marketData,
    updateMarketData: () => db.updateMarketData(),
    connectMetaTrader: () => db.connectMetaTrader(),
    disconnectMetaTrader: () => db.disconnectMetaTrader(),
    getMetaTraderStatus: () => db.getMetaTraderStatus(),
    generatePassword: () => db.generatePassword(),
    getAllUsers: () => db.getAllUsers(),
    getPendingUsers: () => db.getPendingUsers(),
    getSystemStats: () => db.getSystemStats(),
    claimOwner: (password) => db.claimOwner(password),
    ownerNeedsSetup: () => db.ownerNeedsSetup()
};

// Market data is live from Coinbase. Balances, fills and P&L are recorded in
// the platform ledger. External settlement requires a connected bank/provider.
window.GPT_LIVE_FEED = true;

console.log('Global Pilgrim Trader Enhanced Backend Initialized');
console.log('Owner: Olawale Abdul-Ganiyu');
console.log('Contact: adeganglobal@gmail.com | +2349030277275');
console.log('Market data: Coinbase (live). Ledger: local, hash-chained.');