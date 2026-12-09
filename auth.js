/* ============================================================================
   auth.js  —  Global Pilgrim local identity layer
   ----------------------------------------------------------------------------
   Owner / Rights Holder: Olawale Abdul-Ganiyu Adeshina
   ----------------------------------------------------------------------------
   WHAT THIS IS
   A real, working local identity layer: registration, PBKDF2 password hashing
   via WebCrypto, session handling, profile storage, notification centre,
   activity log, security settings and statement export.

   WHAT THIS IS NOT
   It is NOT a bank account and it holds NO money. There is no seeded balance,
   no hardcoded administrator, and no payment credential anywhere in this file.
   Balances are read from FEED only, and render as "—" until a backend exists.

   WHY
   A balance stored in localStorage can be edited to any value by any visitor.
   Displaying such a number as money is not a shortcut, it is a false statement
   to a customer. Identity can live locally for a prototype; money cannot.

   >>> API  Replace store/session functions with calls to your identity service.
   ========================================================================== */
(function (global) {
  'use strict';

  var STORE_KEY = 'gp.identity.v1';
  var SESSION_KEY = 'gp.session.v1';
  var ITER = 120000;

  /* ---------------------------------------------------------------- utils */
  function nowISO() { return new Date().toISOString(); }

  function uid(p) {
    return (p || 'ID') + '-' + Date.now().toString(36).toUpperCase() +
      '-' + Math.random().toString(36).slice(2, 7).toUpperCase();
  }

  function bufToHex(buf) {
    return Array.prototype.map.call(new Uint8Array(buf), function (b) {
      return ('00' + b.toString(16)).slice(-2);
    }).join('');
  }

  function hexToBuf(hex) {
    var out = new Uint8Array(hex.length / 2);
    for (var i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
    return out;
  }

  function randomSalt() {
    var a = new Uint8Array(16);
    (global.crypto || global.msCrypto).getRandomValues(a);
    return bufToHex(a);
  }

  /* PBKDF2-SHA256, 120k iterations. Never store a plaintext password. */
  function hashPassword(password, saltHex) {
    var enc = new TextEncoder();
    var salt = hexToBuf(saltHex);
    return global.crypto.subtle
      .importKey('raw', enc.encode(password), { name: 'PBKDF2' }, false, ['deriveBits'])
      .then(function (key) {
        return global.crypto.subtle.deriveBits(
          { name: 'PBKDF2', salt: salt, iterations: ITER, hash: 'SHA-256' },
          key, 256
        );
      })
      .then(function (bits) { return bufToHex(bits); });
  }

  /* ---------------------------------------------------------------- store */
  function emptyStore() {
    return { version: 1, createdAt: nowISO(), users: [], activity: [], tickets: [] };
  }

  function loadStore() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return emptyStore();
      var s = JSON.parse(raw);
      if (!s || !s.users) return emptyStore();
      return s;
    } catch (e) { return emptyStore(); }
  }

  function saveStore(s) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); return true; }
    catch (e) { return false; }
  }

  function publicUser(u) {
    if (!u) return null;
    return {
      id: u.id, firstName: u.firstName, lastName: u.lastName,
      email: u.email, phone: u.phone, country: u.country,
      role: u.role, kyc: u.kyc, createdAt: u.createdAt,
      twoFactor: !!u.twoFactor, notifications: u.notifications || []
    };
  }

  /* ---------------------------------------------------------------- session */
  function setSession(id) {
    try { sessionStorage.setItem(SESSION_KEY, id); } catch (e) {}
  }

  function clearSession() {
    try { sessionStorage.removeItem(SESSION_KEY); } catch (e) {}
  }

  function currentUser() {
    var id;
    try { id = sessionStorage.getItem(SESSION_KEY); } catch (e) { return null; }
    if (!id) return null;
    var s = loadStore();
    for (var i = 0; i < s.users.length; i++) {
      if (s.users[i].id === id) return s.users[i];
    }
    return null;
  }

  function requireAuth() {
    if (!currentUser()) {
      var next = encodeURIComponent(location.pathname + location.search);
      location.replace('login.html?next=' + next);
      return false;
    }
    return true;
  }

  /* ---------------------------------------------------------------- activity */
  function logActivity(type, detail) {
    var u = currentUser();
    var s = loadStore();
    s.activity.unshift({
      id: uid('EV'),
      userId: u ? u.id : 'anonymous',
      type: type,
      detail: detail || '',
      at: nowISO()
    });
    if (s.activity.length > 400) s.activity.length = 400;
    saveStore(s);
  }

  function myActivity(limit) {
    var u = currentUser();
    if (!u) return [];
    return loadStore().activity.filter(function (a) {
      return a.userId === u.id;
    }).slice(0, limit || 50);
  }

  /* ---------------------------------------------------------------- notify */
  function notify(title, body, level) {
    var u = currentUser();
    if (!u) return;
    var s = loadStore();
    for (var i = 0; i < s.users.length; i++) {
      if (s.users[i].id === u.id) {
        s.users[i].notifications = s.users[i].notifications || [];
        s.users[i].notifications.unshift({
          id: uid('NT'), title: title, body: body || '',
          level: level || 'info', at: nowISO(), read: false
        });
        if (s.users[i].notifications.length > 100) s.users[i].notifications.length = 100;
      }
    }
    saveStore(s);
  }

  function unreadCount() {
    var u = currentUser();
    if (!u || !u.notifications) return 0;
    return u.notifications.filter(function (n) { return !n.read; }).length;
  }

  function markAllRead() {
    var u = currentUser();
    if (!u) return;
    var s = loadStore();
    for (var i = 0; i < s.users.length; i++) {
      if (s.users[i].id === u.id && s.users[i].notifications) {
        s.users[i].notifications.forEach(function (n) { n.read = true; });
      }
    }
    saveStore(s);
  }

  /* ---------------------------------------------------------------- register */
  function register(data) {
    return new Promise(function (resolve) {
      var s = loadStore();

      var email = String(data.email || '').trim().toLowerCase();
      if (!data.firstName || !data.lastName) return resolve({ ok: false, error: 'Enter your full name.' });
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return resolve({ ok: false, error: 'Enter a valid email address.' });
      if (!data.password || data.password.length < 10) return resolve({ ok: false, error: 'Password must be at least 10 characters.' });
      if (!/[A-Z]/.test(data.password) || !/[0-9]/.test(data.password)) {
        return resolve({ ok: false, error: 'Password needs an uppercase letter and a number.' });
      }
      if (data.password !== data.confirm) return resolve({ ok: false, error: 'Passwords do not match.' });
      if (!data.consent) return resolve({ ok: false, error: 'You must accept the terms to continue.' });

      for (var i = 0; i < s.users.length; i++) {
        if (s.users[i].email === email) {
          return resolve({ ok: false, error: 'An account with that email already exists.' });
        }
      }

      var salt = randomSalt();
      hashPassword(data.password, salt).then(function (hash) {
        var user = {
          id: uid('GP'),
          firstName: String(data.firstName).trim(),
          lastName: String(data.lastName).trim(),
          email: email,
          phone: String(data.phone || '').trim(),
          country: String(data.country || '').trim(),
          role: 'customer',
          kyc: 'unverified',
          twoFactor: false,
          notifications: [{
            id: uid('NT'),
            title: 'Welcome to Global Pilgrim',
            body: 'Your profile is created. Identity verification is required before any financial service can be enabled.',
            level: 'info', at: nowISO(), read: false
          }],
          createdAt: nowISO(),
          salt: salt,
          hash: hash
        };
        s.users.push(user);
        saveStore(s);
        setSession(user.id);
        logActivity('register', 'Profile created');
        resolve({ ok: true, user: publicUser(user) });
      }).catch(function () {
        resolve({ ok: false, error: 'Could not secure your password on this device.' });
      });
    });
  }

  /* ---------------------------------------------------------------- login */
  function login(email, password) {
    return new Promise(function (resolve) {
      var s = loadStore();
      email = String(email || '').trim().toLowerCase();
      var user = null;
      for (var i = 0; i < s.users.length; i++) {
        if (s.users[i].email === email) { user = s.users[i]; break; }
      }
      if (!user) return resolve({ ok: false, error: 'No profile matches that email.' });

      hashPassword(String(password || ''), user.salt).then(function (hash) {
        if (hash !== user.hash) return resolve({ ok: false, error: 'Incorrect password.' });
        setSession(user.id);
        logActivity('login', 'Signed in');
        resolve({ ok: true, user: publicUser(user) });
      }).catch(function () {
        resolve({ ok: false, error: 'Could not verify on this device.' });
      });
    });
  }

  function logout() {
    logActivity('logout', 'Signed out');
    clearSession();
    location.href = 'index.html';
  }

  /* ---------------------------------------------------------------- update */
  function updateProfile(patch) {
    var u = currentUser();
    if (!u) return { ok: false, error: 'Not signed in.' };
    var s = loadStore();
    for (var i = 0; i < s.users.length; i++) {
      if (s.users[i].id === u.id) {
        ['firstName', 'lastName', 'phone', 'country'].forEach(function (k) {
          if (patch[k] !== undefined) s.users[i][k] = String(patch[k]).trim();
        });
      }
    }
    saveStore(s);
    logActivity('profile', 'Profile details updated');
    return { ok: true };
  }

  function changePassword(current, next, confirm) {
    return new Promise(function (resolve) {
      var u = currentUser();
      if (!u) return resolve({ ok: false, error: 'Not signed in.' });
      if (!next || next.length < 10) return resolve({ ok: false, error: 'New password must be at least 10 characters.' });
      if (!/[A-Z]/.test(next) || !/[0-9]/.test(next)) return resolve({ ok: false, error: 'New password needs an uppercase letter and a number.' });
      if (next !== confirm) return resolve({ ok: false, error: 'New passwords do not match.' });

      hashPassword(String(current || ''), u.salt).then(function (h) {
        if (h !== u.hash) return resolve({ ok: false, error: 'Current password is incorrect.' });
        var salt = randomSalt();
        return hashPassword(next, salt).then(function (nh) {
          var s = loadStore();
          for (var i = 0; i < s.users.length; i++) {
            if (s.users[i].id === u.id) { s.users[i].salt = salt; s.users[i].hash = nh; }
          }
          saveStore(s);
          logActivity('security', 'Password changed');
          notify('Password changed', 'Your password was updated. If this was not you, contact the compliance desk immediately.', 'warn');
          resolve({ ok: true });
        });
      }).catch(function () { resolve({ ok: false, error: 'Could not update password.' }); });
    });
  }

  function toggleTwoFactor(on) {
    var u = currentUser();
    if (!u) return { ok: false };
    var s = loadStore();
    for (var i = 0; i < s.users.length; i++) {
      if (s.users[i].id === u.id) s.users[i].twoFactor = !!on;
    }
    saveStore(s);
    logActivity('security', 'Two-factor ' + (on ? 'enabled' : 'disabled'));
    return { ok: true };
  }

  /* ---------------------------------------------------------------- tickets */
  function openTicket(subject, message, category) {
    var u = currentUser();
    var s = loadStore();
    var t = {
      id: uid('TKT'),
      userId: u ? u.id : 'anonymous',
      name: u ? (u.firstName + ' ' + u.lastName) : 'Guest',
      email: u ? u.email : '',
      subject: String(subject || '').slice(0, 140),
      message: String(message || '').slice(0, 4000),
      category: category || 'General',
      status: 'open',
      at: nowISO()
    };
    s.tickets.unshift(t);
    saveStore(s);
    if (u) { logActivity('support', 'Ticket opened: ' + t.id); }
    return t;
  }

  function myTickets() {
    var u = currentUser();
    if (!u) return [];
    return loadStore().tickets.filter(function (t) { return t.userId === u.id; });
  }

  /* ---------------------------------------------------------------- export */
  function exportStatement() {
    var u = currentUser();
    if (!u) return;
    var rows = [['Date', 'Event', 'Detail', 'Reference']];
    myActivity(500).forEach(function (a) {
      rows.push([a.at, a.type, a.detail, a.id]);
    });
    var csv = rows.map(function (r) {
      return r.map(function (c) {
        return '"' + String(c).replace(/"/g, '""') + '"';
      }).join(',');
    }).join('\r\n');

    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'global-pilgrim-activity-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    logActivity('export', 'Activity statement exported');
  }

  /* ---------------------------------------------------------------- init */
  function initNav() {
    var u = currentUser();
    document.querySelectorAll('[data-auth-name]').forEach(function (el) {
      el.textContent = u ? (u.firstName + ' ' + u.lastName) : 'Sign in';
    });
    document.querySelectorAll('[data-auth-link]').forEach(function (el) {
      el.setAttribute('href', u ? 'account.html' : 'login.html');
    });
    var badge = document.querySelector('[data-unread]');
    if (badge) {
      var n = unreadCount();
      badge.textContent = n ? String(n) : '';
      badge.style.display = n ? 'grid' : 'none';
    }
    document.querySelectorAll('[data-logout]').forEach(function (el) {
      el.addEventListener('click', function (e) { e.preventDefault(); logout(); });
    });
  }

  global.GP_AUTH = {
    register: register, login: login, logout: logout,
    currentUser: currentUser, requireAuth: requireAuth,
    updateProfile: updateProfile, changePassword: changePassword,
    toggleTwoFactor: toggleTwoFactor,
    notify: notify, unreadCount: unreadCount, markAllRead: markAllRead,
    myActivity: myActivity, logActivity: logActivity,
    openTicket: openTicket, myTickets: myTickets,
    exportStatement: exportStatement, initNav: initNav,
    publicUser: publicUser
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initNav);
  } else {
    initNav();
  }
})(window);
