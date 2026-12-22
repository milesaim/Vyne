import type { Hono } from "hono";
import VbucksStoreService from "../core/services/vbucks/vbucks-store-service";

const vbucksStore = VbucksStoreService.getInstance();

export default function (app: Hono) {
  // Checkout page
  const handlePurchasePage = async (c: any) => {
    c.header("Cache-Control", "no-store");
    return c.html(CHECKOUT_HTML);
  };

  app.get("/nexa/purchase", handlePurchasePage);
  app.get("/purchase", handlePurchasePage);
  app.get("/ecom/payment/v1/purchase", handlePurchasePage);
  app.get("/gallium/purchase", handlePurchasePage);

  // Session data for checkout page
  const handleSession = async (c: any) => {
    const rawIp = c.req.header("x-forwarded-for") || "127.0.0.1";
    const offers = String(c.req.query("offers") || "").split(",").filter(Boolean);
    const pack = offers.map((o) => vbucksStore.findPack(o)).find(Boolean);

    const candidates = vbucksStore.getCandidates(rawIp);
    const allPacks = vbucksStore.getPacks().map((p) => ({
      id: p.epicOfferId,
      title: p.title,
      vbucks: p.vbucks,
      bonus: p.bonus,
      price: `$${(p.cents / 100).toFixed(2)}`,
    }));

    const selectedPack = pack
      ? {
          id: pack.epicOfferId,
          title: pack.title,
          vbucks: pack.vbucks,
          bonus: pack.bonus,
          price: `$${(pack.cents / 100).toFixed(2)}`,
        }
      : allPacks[allPacks.length - 1]; // Default to 13,500 if opened directly without query

    return c.json({
      enabled: true,
      pack: selectedPack,
      allPacks,
      accounts: candidates,
    });
  };

  app.get("/nexa/purchase/api/session", handleSession);
  app.get("/purchase/api/session", handleSession);
  app.get("/ecom/payment/v1/purchase/api/session", handleSession);
  app.get("/gallium/purchase/api/session", handleSession);

  // Complete purchase
  const handleComplete = async (c: any) => {
    const body = await c.req.json().catch(() => ({}));
    const { offerId, accountId } = body;

    if (!offerId || !accountId) {
      return c.json({ error: "offerId and accountId are required" }, 400);
    }

    try {
      const result = vbucksStore.completePurchase({ accountId, offerId });
      return c.json(result);
    } catch (err: any) {
      return c.json({ error: err.message || "Purchase failed" }, 500);
    }
  };

  app.post("/nexa/purchase/api/complete", handleComplete);
  app.post("/purchase/api/complete", handleComplete);
  app.post("/ecom/payment/v1/purchase/api/complete", handleComplete);
  app.post("/gallium/purchase/api/complete", handleComplete);
}

const CHECKOUT_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>V-Bucks Store</title>
<style>
  :root { --bg1:#0b1640; --bg2:#1d3a8a; --card:#ffffff; --ink:#0f1a3a; --muted:#5a6788; --gold:#ffd400; --line:#dde3f0; --green:#13a06b; }
  * { box-sizing: border-box; }
  html, body { margin:0; height:100%; }
  body { font-family: "Segoe UI", Roboto, Arial, sans-serif; color: var(--ink);
         background: radial-gradient(1200px 700px at 20% 10%, var(--bg2), var(--bg1)); display:flex; align-items:center; justify-content:center; }
  .sheet { width: min(760px, 94vw); background: var(--card); border-radius: 6px; box-shadow: 0 30px 80px rgba(0,0,0,.45); overflow:hidden; }
  header { background: #0f1a3a; color: #fff; padding: 18px 28px; display:flex; align-items:center; justify-content:space-between; }
  header h1 { margin:0; font-size: 22px; letter-spacing: .08em; text-transform: uppercase; font-weight: 800; }
  header .secure { font-size: 12px; opacity: .7; letter-spacing: .06em; text-transform: uppercase; }
  main { display:grid; grid-template-columns: 220px 1fr; gap: 28px; padding: 28px; }
  .coin { width: 200px; height: 200px; border-radius: 50%; display:flex; align-items:center; justify-content:center;
          background: radial-gradient(circle at 24% 20%, rgba(255,255,255,.85) 0 7%, rgba(255,255,255,0) 14%), radial-gradient(circle at 50% 45%, #8ab8ff 0 50%, #4c84ea 51% 74%, #1e4fc2 75%);
          box-shadow: inset 0 -8px 0 rgba(0,0,0,.15), 0 10px 25px rgba(30,79,194,.35); }
  .coin span { font-size: 96px; font-weight: 900; color: #fff; text-shadow: 0 4px 0 #1e4fc2; font-family: Impact, "Arial Black", sans-serif; }
  h2 { margin: 6px 0 2px; font-size: 30px; font-family: Impact, "Arial Black", sans-serif; letter-spacing: .02em; text-transform: uppercase; }
  .bonus { color: var(--green); font-weight: 700; min-height: 20px; }
  .rows { margin: 18px 0; border-top: 1px solid var(--line); }
  .row { display:flex; justify-content:space-between; padding: 10px 0; border-bottom: 1px solid var(--line); font-size: 15px; }
  .row .k { color: var(--muted); }
  .strike { text-decoration: line-through; color: var(--muted); margin-right: 8px; }
  .free { background: var(--green); color:#fff; font-weight:800; padding: 2px 8px; border-radius: 3px; font-size: 13px; letter-spacing:.06em; }
  select { font-size: 15px; padding: 4px 6px; border: 1px solid var(--line); border-radius: 3px; }
  .buttons { display:flex; gap: 12px; margin-top: 18px; }
  button { font-size: 18px; font-weight: 800; text-transform: uppercase; letter-spacing: .06em; border: 0; border-radius: 4px; padding: 14px 22px; cursor: pointer; }
  .buy { background: var(--gold); color: #1a1a1a; flex: 1; box-shadow: 0 4px 0 #c9a700; }
  .buy:disabled { opacity: .5; cursor: default; }
  .cancel { background: #e7ebf5; color: var(--ink); }
  .note { font-size: 12px; color: var(--muted); margin-top: 14px; }
  .status { margin-top: 12px; font-weight: 700; min-height: 22px; }
  .status.err { color: #c62828; } .status.ok { color: var(--green); }
  .done { text-align:center; padding: 40px 28px 46px; }
  .done h2 { font-size: 38px; } .done p { color: var(--muted); }
  @media (max-width: 620px) { main { grid-template-columns: 1fr; justify-items:center; text-align:center; } }
</style>
</head>
<body>
<div class="sheet">
  <header><h1>Store &middot; V-Bucks</h1><div class="secure">Nexa &middot; no payment required</div></header>
  <div id="content"><main><div class="coin"><span>V</span></div><div><h2>Loading&hellip;</h2></div></main></div>
</div>
<script>
(function () {
  var params = new URLSearchParams(location.search);
  var offers = params.get('offers') || '';
  var content = document.getElementById('content');
  var state = { pack: null, accounts: [] };

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Number(n).toLocaleString('en-US'); }

  // The game exposes UPurchaseFlowJSBridge on window.ue
  function bridge() {
    var ue = window.ue;
    if (!ue) return null;
    for (var k in ue) { if (ue[k] && typeof ue[k].receipt === 'function') return ue[k]; }
    return null;
  }
  function report(receipt) {
    var b = bridge();
    if (!b) return false;
    try { b.receipt(receipt); } catch (e) {}
    setTimeout(function () { try { b.requestclose(''); } catch (e) {} }, 1500);
    return true;
  }

  function render() {
    var p = state.pack;
    if (!p && state.allPacks && state.allPacks.length) {
      p = state.allPacks[state.allPacks.length - 1];
      state.pack = p;
    }
    if (!p) {
      content.innerHTML = '<div class="done"><h2>Unknown offer</h2><p>This pack is not sold.</p><div class="buttons" style="justify-content:center"><button class="cancel" id="cancel">Close</button></div></div>';
      bindCancel();
      return;
    }

    var packOptions = (state.allPacks || [p]).map(function (pk) {
      return '<option value="' + esc(pk.id) + '"' + (pk.id === p.id ? ' selected' : '') + '>' + esc(fmt(pk.vbucks)) + ' V-Bucks (' + esc(pk.price) + ')</option>';
    }).join('');

    var options = state.accounts.map(function (a) { return '<option value="' + esc(a.id) + '">' + esc(a.displayName) + '</option>'; }).join('');
    content.innerHTML =
      '<main><div class="coin"><span>V</span></div><div>' +
      '<h2>' + esc(fmt(p.vbucks)) + ' V-Bucks</h2>' +
      '<div class="bonus">' + (p.bonus ? 'Includes ' + esc(fmt(p.bonus)) + ' bonus V-Bucks' : '') + '</div>' +
      '<div class="rows">' +
      '<div class="row"><span class="k">V-Bucks Pack</span><span><select id="pack_select">' + packOptions + '</select></span></div>' +
      '<div class="row"><span class="k">Account</span><span>' + (state.accounts.length ? '<select id="acct">' + options + '</select>' : '<input id="acct" value="rxng" style="padding:4px 6px;border:1px solid var(--line);border-radius:3px;font-size:15px;" placeholder="Username" />') + '</span></div>' +
      '<div class="row"><span class="k">Price</span><span><span class="strike">' + esc(p.price) + '</span><span class="free">FREE</span></span></div>' +
      '<div class="row"><span class="k">Total</span><b>$0.00</b></div>' +
      '</div>' +
      '<div class="buttons"><button class="cancel" id="cancel">Cancel</button><button class="buy" id="buy">Order (Free)</button></div>' +
      '<div class="status" id="status"></div>' +
      '<div class="note">This is a local Nexa server. No money is charged; the V-Bucks are added to your account straight away.</div>' +
      '</div></main>';
    bindCancel();
    document.getElementById('buy').onclick = buy;
    var packSelect = document.getElementById('pack_select');
    if (packSelect) {
      packSelect.onchange = function () {
        var selectedId = this.value;
        var found = (state.allPacks || []).find(function (pk) { return pk.id === selectedId; });
        if (found) {
          state.pack = found;
          render();
        }
      };
    }
  }

  function bindCancel() {
    document.getElementById('cancel').onclick = function () {
      if (!report({ offers: [], transactionState: 'Canceled', transactionId: '' })) history.back();
    };
  }

  function buy() {
    var btn = document.getElementById('buy');
    var status = document.getElementById('status');
    var acct = document.getElementById('acct');
    btn.disabled = true;
    status.className = 'status';
    status.textContent = 'Processing\u2026';

    var pathPrefix = location.pathname.replace(/\/+$/, '');
    var apiBase = pathPrefix.endsWith('/api') ? pathPrefix : pathPrefix + '/api';
    if (apiBase.indexOf('/purchase') === -1) apiBase = '/nexa/purchase/api';
    var accountId = (acct && acct.value ? acct.value : '').trim() || 'rxng';

    fetch(apiBase + '/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ offerId: state.pack.id, accountId: accountId })
    })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (res) {
        if (!res.ok) throw new Error(res.j.error || 'Purchase failed');
        var inGame = report(res.j.receipt);
        content.innerHTML = '<div class="done"><div class="coin" style="margin:0 auto 18px;width:150px;height:150px"><span style="font-size:72px">V</span></div>' +
          '<h2>Thanks for your purchase!</h2><p>' + esc(fmt(res.j.pack.vbucks)) + ' V-Bucks were added. Balance: <b>' + esc(fmt(res.j.balance)) + '</b></p>' +
          '<p>' + (inGame ? 'Returning to Fortnite\u2026' : 'You can close this window and return to Fortnite.') + '</p></div>';
      })
      .catch(function (e) {
        btn.disabled = false;
        status.className = 'status err';
        status.textContent = e.message;
      });
  }

  var pathPrefix = location.pathname.replace(/\/+$/, '');
  var apiBase = pathPrefix.endsWith('/api') ? pathPrefix : pathPrefix + '/api';
  if (apiBase.indexOf('/purchase') === -1) apiBase = '/nexa/purchase/api';
  var sessionUrl = apiBase + '/session?offers=' + encodeURIComponent(offers);

  fetch(sessionUrl, { cache: 'no-store' })
    .then(function (r) { return r.json(); })
    .then(function (s) { state.pack = s.pack; state.allPacks = s.allPacks || []; state.accounts = s.accounts || []; render(); })
    .catch(function () { content.innerHTML = '<div class="done"><h2>Store unavailable</h2><p>Could not reach Nexa.</p></div>'; });
})();
</script>
</body>
</html>`;
