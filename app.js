(function () {
  "use strict";
  // ---- What this page talks to. Nothing in the address bar can change it. ----
  var ADDR = "0xdd89e1f5cD5c448Fa79C9338D8319A1D29aae2C5";
  var PRICE = "0x16345785d8a0000";                                   // 0.1 ETH in wei, fixed in the contract
  // Public nodes, for reading only. An answer counts when two of them, run by different companies, agree.
  var NODES = [
    "https://ethereum-rpc.publicnode.com",
    "https://rpc.mevblocker.io",
    "https://eth.rpc.blxrbdn.com",
    "https://eth.blockrazor.xyz"
  ];
  var MULTICALL = "0xcA11bde05977b3631167028862bE2a173976CA11";      // the standard Multicall3: 169 questions in one request
  var SEL = { mintOpen: "0x24bbd049", totalSupply: "0x18160ddd", isMinted: "0x33c41a90", ownerOf: "0x6352211e", mint: "0xa0712d68", aggregate3: "0x82ad56cb" };
  var MAX = 169;

  // One battle is six characters: winner (0 top, 1 bottom, 2 nobody), slips broken (hex), soldiers fallen (4 digits).
  var DATA = "2000001402771303351807431606151b08600909871807921505490707630708041b05941607820402082000001100910502371410970301070100170503140401571403981304490503361406230301971301742000000503210200040100150403730302560300820301990304080301920200940705531402881402052000001507861304840808660707750704480808571608061504770509330605630410271200100407742000000707230610760606810406110609380506050510340509250d07291400991201420806251606802000001604920201400702890405451707840502040505930c04991402141403082907801405570705702000000806140503271508610705621807251509151a08581402171502901707181405790402131604552000001705570404880808801805191306000a07431301171302560406051503191703530508290505392000000408450408620905430503871606470202521303901608851409441504611505782605601406472000001508281604281408590707811303391303860507791406331905780604761709161705980608922000001a08661507180a0857150465140357080715170735050192070451050654060517080658080826200000050431060620050674150251080881140845140751030424040374040344060973060655130948200000";
  var KEPT = [4, 9, 11, 25, 29, 32, 57, 62, 72, 81, 87, 95, 96, 98, 99, 104, 110, 127, 156, 165];
  var CHAPTERS = [
    ["Laying Plans", "始計", "#F1EBDD"], ["Waging War", "作戰", "#F27A1F"], ["Attack by Stratagem", "謀攻", "#8E62D0"],
    ["Dispositions", "軍形", "#A9B6C6"], ["Momentum", "兵勢", "#F4B71C"], ["Empty and Full", "虛實", "#2E78D6"],
    ["Manoeuvre", "軍爭", "#35BDBB"], ["Nine Changes", "九變", "#D8406F"], ["On the March", "行軍", "#C48746"],
    ["Terrain", "地形", "#2C9E6B"], ["Nine Grounds", "九地", "#A8CB93"], ["Attack by Fire", "火攻", "#E23A26"], ["Using Spies", "用間", "#F3A59C"]
  ];

  if (window.top !== window.self) {
    document.body.textContent = "For your safety this page does not run inside another page. Please open it in its own tab.";
    return;
  }
  var $ = function (id) { return document.getElementById(id); };
  var all = function (q) { return Array.prototype.slice.call(document.querySelectorAll(q)); };
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function within(promise, ms) {
    return new Promise(function (ok, no) {
      var t = setTimeout(function () { no(new Error("timeout")); }, ms);
      Promise.resolve(promise).then(function (v) { clearTimeout(t); ok(v); }, function (e) { clearTimeout(t); no(e); });
    });
  }
  function word(n) { return n.toString(16).padStart(64, "0"); }
  function isHash(x) { return typeof x === "string" && /^0x[0-9a-fA-F]{64}$/.test(x); }
  function isAddr(x) { return typeof x === "string" && /^0x[0-9a-fA-F]{40}$/.test(x); }
  function isMain(c) { return c === 1 || (typeof c === "string" && /^(0x0*1|1)$/i.test(c)); }
  function code(e) { return e && (e.code !== undefined ? e.code : e.data && e.data.originalError && e.data.originalError.code); }

  // ---------- reading Ethereum ----------
  async function ask(url, method, params, ms) {
    var stop = new AbortController(), timer = setTimeout(function () { stop.abort(); }, ms);
    try {
      var r = await fetch(url, {
        method: "POST", headers: { "content-type": "application/json" }, signal: stop.signal,
        credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer",
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: method, params: params })
      });
      var j = await r.json();
      if (!j || typeof j !== "object" || j.error || !("result" in j)) throw new Error("no answer");
      return j.result;
    } finally { clearTimeout(timer); }
  }
  // The first answer that two different nodes give. `pick` turns an answer into a plain value, or throws.
  function agreed(method, params, pick, ms) {
    return new Promise(function (ok, no) {
      var seen = [], left = NODES.length;
      NODES.forEach(function (u) {
        ask(u, method, params, ms || 10000).then(pick).then(function (v) {
          var k = JSON.stringify(v);
          if (seen.indexOf(k) !== -1) ok(v); else seen.push(k);
        }).catch(function () {}).then(function () { if (--left === 0) no(new Error("no agreement")); });
      });
    });
  }
  function one(hex) { if (!isHash(hex)) throw new Error("shape"); return hex.toLowerCase(); }
  function yesNo(hex) { var w = one(hex); if (!/^0x0{63}[01]$/.test(w)) throw new Error("shape"); return w.slice(-1) === "1"; }
  function small(hex) { var n = parseInt(one(hex), 16); if (!(n >= KEPT.length && n <= MAX)) throw new Error("shape"); return n; }
  function owner(hex) { var w = one(hex); if (!/^0x0{24}/.test(w)) throw new Error("shape"); return "0x" + w.slice(26); }
  function call(data, to) { return [{ to: to || ADDR, data: data }, "latest"]; }
  function everyBattle() {
    var heads = "", items = "";
    for (var t = 1; t <= MAX; t++) {
      heads += word(MAX * 32 + (t - 1) * 192);
      items += ADDR.slice(2).toLowerCase().padStart(64, "0") + word(0) + word(96) + word(36) + (SEL.isMinted.slice(2) + word(t)).padEnd(128, "0");
    }
    return SEL.aggregate3 + word(32) + word(MAX) + heads + items;
  }
  // Which battles are minted, as a string of 169 noughts and ones.
  function readEvery(hex) {
    if (typeof hex !== "string" || !/^0x([0-9a-fA-F]{64})+$/.test(hex)) throw new Error("shape");
    var at = function (i) { var n = parseInt(hex.substr(2 + i * 64, 64), 16); if (!(n >= 0 && n < 1e6)) throw new Error("shape"); return n; };
    if (at(0) !== 32 || at(1) !== MAX) throw new Error("shape");
    var out = "";
    for (var t = 0; t < MAX; t++) {
      var p = 2 + at(2 + t) / 32;                                     // each entry: success, 64, 32, answer
      if (at(p) !== 1 || at(p + 1) !== 64 || at(p + 2) !== 32 || at(p + 3) > 1) throw new Error("shape");
      out += at(p + 3);
    }
    return out;
  }

  var chain = { open: null, supply: null, minted: null, failed: false }, reading = false;
  function mark(id) { if (chain.minted) chain.minted = chain.minted.slice(0, id - 1) + "1" + chain.minted.slice(id); }   // a battle, once minted, stays minted
  function taken(id) { return chain.minted ? chain.minted[id - 1] === "1" : KEPT.indexOf(id) !== -1 ? true : null; }
  async function refresh() {
    if (reading) return;
    reading = true;
    try {
      var got = await Promise.all([agreed("eth_call", call(SEL.mintOpen), yesNo), agreed("eth_call", call(SEL.totalSupply), small)]);
      if (chain.minted === null || got[1] !== chain.supply) {
        var m = await agreed("eth_call", call(everyBattle(), MULTICALL), readEvery, 20000);
        chain.minted = m; chain.supply = m.split("1").length - 1;
      }
      chain.open = got[0]; chain.failed = false;
    } catch (e) { chain.failed = true; }
    reading = false;
    paint();
  }

  // ---------- the battles ----------
  var first = 0, shown = 0, filter = "all", minting = 0, tx = {};
  function facts(id) {
    var s = DATA.substr((id - 1) * 6, 6), a = Math.floor((id - 1) / 13), b = (id - 1) % 13, w = Number(s[0]);
    return { a: CHAPTERS[a], b: CHAPTERS[b], same: a === b, broken: parseInt(s[1], 16), fallen: Number(s.slice(2)), win: a === b || w === 2 ? null : w === 0 ? a : b, lose: w === 0 ? b : a };
  }
  function beats(name) { return /^(Laying Plans|Dispositions|Nine Changes|Nine Grounds|Using Spies)$/.test(name) ? " beat " : " beats "; }
  function say(el, text) { if (el.textContent !== text) el.textContent = text; }
  function show(id) {
    var f = facts(id), A = f.a[0], B = f.b[0];
    shown = id; first = 0;
    $("top").hidden = true; $("battle").hidden = false;
    $("battle").className = "battle c" + (f.win === null ? 0 : f.win + 1);
    $("b-art").src = "art/" + id + ".webp";
    $("b-art").alt = f.same ? A + " unfought: thirteen whole slips" : A + " against " + B;
    say($("b-pair"), "Battle #" + id + ". " + (f.same ? A + " meets itself." : A + " against " + B + "."));
    say($("b-verdict"), f.same ? "Nobody fights" : f.win === null ? "Nobody wins" : CHAPTERS[f.win][0] + beats(CHAPTERS[f.win][0]) + CHAPTERS[f.lose][0]);
    say($("b-story"), f.same ? "No soldier fell and no slip broke. One of only thirteen." :
      f.fallen.toLocaleString("en-GB") + " of 1,520 soldiers fell. " + f.broken + " of the 13 slips broke.");
    document.title = "Unfought #" + id + ": " + (f.same ? A : A + " v " + B);
    paint();
    window.scrollTo(0, 0);
    $("b-verdict").focus({ preventScroll: true });
  }
  function choose() {
    var back = shown;
    shown = 0; first = 0;
    $("battle").hidden = true; $("top").hidden = false;
    document.title = "Unfought: Sun Tzu’s 13 chapters go to war";
    slips(); window.scrollTo(0, 0);
    if (back) document.querySelector("#top h1").focus({ preventScroll: true });
  }
  function slips() {
    all(".slip").forEach(function (b) { b.setAttribute("aria-pressed", String(Number(b.dataset.n) === first)); });
    say($("prompt"), first ? CHAPTERS[first - 1][0] + " is yours. Now pick its enemy, or the same chapter again to see what happens when nobody fights." :
      "Each slip is an army. Choose yours first, then the enemy.");
  }
  function route() {
    var m = /^#battle-([1-9]\d{0,2})$/.exec(location.hash);
    if (m && Number(m[1]) <= MAX) show(Number(m[1]));
    else if (location.hash === "" || location.hash === "#top") choose();
  }

  // Each message is a list of sentences; a transaction hash adds its Etherscan link.
  function note(lines, hash) {
    var box = $("b-note"), key = lines.join("|") + (hash || "");
    if (box.dataset.key === key) return;
    box.dataset.key = key; box.textContent = "";
    lines.forEach(function (t) { var p = document.createElement("p"); p.textContent = t; box.appendChild(p); });
    if (hash) {
      var p = document.createElement("p"), a = document.createElement("a");
      a.href = "https://etherscan.io/tx/" + hash; a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = "See the transaction on Etherscan";
      p.appendChild(a); box.appendChild(p);
    }
  }
  function paint() {
    if (shown) {
      var b = $("b-mint"), t = tx[shown], gone = taken(shown), plain = "There is only one of each battle. You also pay the network’s gas.";
      var label = "Mint this battle, 0.1 ETH", off = false, lines = [plain];
      if (gone) { label = "Already minted"; off = true; lines = [KEPT.indexOf(shown) !== -1 ? "One of the 20 the artist kept at launch." : "This battle has been minted. There is only one of each. If you minted it, look in your wallet."]; }
      else if (chain.open === false) { label = "Minting opens soon"; off = true; }
      else if (chain.failed && (chain.open === null || gone === null)) lines = ["This page can’t reach Ethereum just now, so it can’t show whether this battle is taken. It will be checked again before anything is sent."];
      else if (chain.open === null || gone === null) { label = "Checking Ethereum…"; off = true; }
      if (t) { lines = t.lines; if (t.busy) { label = t.busy; off = true; } }
      if (gone && minting === shown && !yours[shown]) lines = ["This battle has been minted. If your wallet is still asking, say no. If you already approved, look at your wallet’s activity, then reload this page."];
      if (minting && minting !== shown && !off) { off = true; lines = ["Finish battle #" + minting + " in your wallet first. If your wallet shows nothing, reload this page."]; }
      b.disabled = off; say(b, label); note(lines, t && t.hash);
    }
    var free = 0;
    all("#cells a").forEach(function (c) {
      var id = Number(c.dataset.id), can = !taken(id);
      if (can) free++;
      var dim = filter === "free" ? !can : filter === "peace" ? (id - 1) % 14 !== 0 : false;
      c.classList.toggle("dim", dim); c.setAttribute("aria-hidden", String(dim)); c.tabIndex = dim ? -1 : 0;
    });
    say($("wall-title"), filter === "all" ? "All 169 battles" : filter === "peace" ? "The unfought 13" : chain.open && chain.minted ? free + " can be minted" : "149 for buyers");
    all("[data-filter]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.filter === filter)); });
  }

  // ---------- the wallet ----------
  var wallets = [];
  window.addEventListener("eip6963:announceProvider", function (e) {
    var d = e.detail;
    if (!d || !d.provider || typeof d.provider.request !== "function" || wallets.some(function (w) { return w.provider === d.provider; })) return;
    wallets.push({ name: String((d.info && d.info.name) || "Wallet").replace(/[^\x20-\x7e]/g, "").slice(0, 40) || "Wallet", provider: d.provider });
  });
  async function findWallet() {
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    for (var i = 0; i < 6 && !wallets.length && !window.ethereum; i++) await sleep(250);
    await sleep(100);                                                 // time for a second wallet to announce itself
    var list = wallets.length ? wallets.slice() : window.ethereum && typeof window.ethereum.request === "function" ? [{ name: "Wallet", provider: window.ethereum }] : [];
    if (list.length < 2) return list.length ? list[0].provider : undefined;
    return new Promise(function (done) {
      var dlg = $("wallets"), box = $("w-list"), chosen = null;
      box.textContent = "";
      list.forEach(function (w) {
        var b = document.createElement("button");
        b.type = "button"; b.className = "solid"; b.textContent = w.name;
        b.addEventListener("click", function () { chosen = w.provider; dlg.close(); });
        box.appendChild(b);
      });
      dlg.addEventListener("close", function () { done(chosen); }, { once: true });
      dlg.showModal();
    });
  }

  // ---------- minting ----------
  // There is one of each battle, so a second mint of the same one always fails and gives the money
  // back. That is why nothing about a mint has to be remembered across a reload.
  var unsure = {}, yours = {};                                        // for this visit only: battles with a try whose outcome is not known, and battles known to be the visitor's
  function set(id, lines, busy, hash) {
    if (yours[id]) return;                                            // nothing later replaces good news
    if (unsure[id] && busy !== "Already minted") lines = lines.concat("But an earlier try may have gone through: look at your wallet’s activity first.");
    tx[id] = { lines: lines, busy: busy, hash: hash }; paint();
  }
  // Whether a wallet's error, or one wrapped inside it, says that the contract refused the mint.
  function refused(e, deep) {
    if (deep > 5) return false;                                       // an error that contains itself
    if (!e || typeof e !== "object") return /revert|^0x[0-9a-f]{8}/i.test(String(e));
    return e.code === 3 || [e.message, e.data, e.error, e.cause, e.originalError].some(function (x) { return refused(x, (deep || 0) + 1); });
  }
  async function mint(id) {
    if (minting || (tx[id] && tx[id].busy)) return;
    minting = id;
    try { await send(id); } catch (e) { set(id, ["Something went wrong before anything was sent. Please try again."]); }
    minting = 0; paint();
  }
  async function send(id) {
    var stopped = ["Cancelled. Nothing was sent."], p, from;
    set(id, ["Connect your wallet to go on."], "Waiting for your wallet…");
    p = await findWallet();
    if (p === null) return set(id, stopped);
    if (!p) return set(id, ["No Ethereum wallet was found. On a phone, open this page in your wallet app’s own browser. On a computer, install a wallet such as MetaMask, then reload."]);
    try { from = (await p.request({ method: "eth_requestAccounts" }))[0]; }
    catch (e) {
      return set(id, code(e) === 4001 ? stopped : code(e) === -32002 ? ["Your wallet already has a request open. Open the wallet, answer it, then try again. Nothing was sent."] :
        ["Your wallet didn’t connect. Unlock it and try again. Nothing was sent."]);
    }
    if (!isAddr(from)) return set(id, ["Your wallet gave no account. Nothing was sent."]);
    var onMain = async function () { return isMain(await within(p.request({ method: "eth_chainId" }), 10000)); };
    if (!(await onMain())) {
      set(id, ["Switch your wallet to Ethereum Mainnet to go on."], "Waiting for your wallet…");
      try { await p.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0x1" }] }); } catch (e) {}
      if (!(await onMain())) return set(id, ["Your wallet is on another network. Switch it to Ethereum Mainnet and try again. Nothing was sent."]);
    }
    set(id, ["Checking that this mint would work…"], "Checking…");
    var held = null;
    try { held = BigInt(await within(p.request({ method: "eth_getBalance", params: [from, "latest"] }), 10000)); } catch (e) {}
    if (held !== null && held <= BigInt(PRICE)) return set(id, ["That account doesn’t hold 0.1 ETH plus gas.", "Nothing was sent."]);
    var t = { from: from, to: ADDR, value: PRICE, data: SEL.mint + word(id) };
    try { await within(p.request({ method: "eth_estimateGas", params: [t] }), 30000); }
    catch (e) {
      var why = await whyNot(id, refused(e) ? null : t);
      if (why) return set(id, [why, "Nothing was sent this time."]);
    }
    if (shown !== id) return set(id, ["You moved to another battle, so nothing was sent."]);
    if (!(await onMain())) return set(id, ["Your wallet changed network. Nothing was sent."]);

    set(id, ["Your wallet is asking you to approve battle #" + id + " for 0.1 ETH plus gas. Check that it is going to " + ADDR + "."], "Approve it in your wallet…");
    var hash;
    try { hash = await p.request({ method: "eth_sendTransaction", params: [Object.assign({ chainId: "0x1" }, t)] }); }
    catch (e) {
      if (code(e) === 4001) return set(id, stopped);
      hash = null;
    }
    if (!isHash(hash)) {
      set(id, ["Your wallet reported a problem, and this page can’t tell whether the mint was sent. Look at your wallet’s activity first.",
        "This battle can’t be sold to you twice: a second mint of it fails and costs only gas."]);
      unsure[id] = true;
      watch(p, id, from.toLowerCase(), null);
      return;
    }
    set(id, ["Sent. Ethereum usually takes under a minute. You can leave this page: the mint goes on without it."], "Minting…", hash);
    watch(p, id, from.toLowerCase(), hash);
  }
  // Some wallets can't read Ethereum from this page. Then `t` is the mint, for the public nodes to try instead:
  // no reason means that minting is open, the battle is free, the account can pay, and the mint works.
  async function whyNot(id, t) {
    try {
      if (!(await agreed("eth_call", call(SEL.mintOpen), yesNo))) { refresh(); return "Minting wasn’t open yet when you tried."; }
      if (await agreed("eth_call", call(SEL.isMinted + word(id)), yesNo)) { mark(id); return "This battle has been minted. If that was you, look in your wallet."; }
      if (t) {
        if (!(await agreed("eth_getBalance", [t.from, "latest"], function (r) { if (!/^0x[0-9a-f]+$/i.test(r)) throw new Error("shape"); return BigInt(r) > BigInt(PRICE); }))) return "That account doesn’t hold 0.1 ETH plus gas.";
        await agreed("eth_call", [t, "latest"], function (r) { if (r !== "0x") throw new Error("shape"); return r; });
        return "";
      }
    } catch (e) {}
    return "Your wallet couldn’t confirm that this mint would work. Try again in a minute.";
  }
  // Looks for the outcome on the chain itself: who owns the battle, and whether the transaction failed.
  async function watch(p, id, from, hash) {
    var look = async function (data, pick) {
      try { return await agreed("eth_call", call(data), pick); }
      catch (e) { return pick(await within(p.request({ method: "eth_call", params: call(data) }), 10000)); }
    };
    var status = async function () {
      if (!hash) return null;
      var pick = function (r) { if (!r || typeof r !== "object" || String(r.transactionHash).toLowerCase() !== hash.toLowerCase()) throw new Error("none"); return parseInt(r.status, 16); };
      try { return await agreed("eth_getTransactionReceipt", [hash], pick); } catch (e) { return null; }
    };
    for (var i = 0, late = 0; i < 300; i++) {
      await sleep(i < 40 ? 6000 : 20000);
      try {
        if (await look(SEL.isMinted + word(id), yesNo)) {
          var who = await look(SEL.ownerOf + word(id), owner);
          mark(id);
          if (who === from) { set(id, ["It’s yours. Unfought #" + id + " is in your wallet."], "Already minted", hash); yours[id] = true; paint(); return; }
          var s = await status();
          if (s === null && late++ < 10 && i < 299) continue;         // the visitor's own transaction may still be on its way
          if (s !== 0 && tx[id].busy === "Already minted") return;     // a newer try has already given a clearer answer
          return set(id, s === 0 ? ["This battle was minted by another transaction. This one failed, so you kept its 0.1 ETH and paid only gas."] :
            ["This battle has been minted, but this page can’t tell whether that was you. Your wallet shows whether you have it, and whether your 0.1 ETH was spent."], "Already minted", hash);
        }
        if (await status() === 0) return set(id, ["This mint failed. You kept its 0.1 ETH and paid only gas."], null, hash);
      } catch (e) {}
      if (i === 40 && hash) set(id, ["Still waiting. Your wallet may have set a low gas price: it can speed the transaction up. If you cancelled it there, reload this page."], "Minting…", hash);
    }
    if (hash) set(id, ["This page has stopped looking. Your wallet’s activity shows what happened. If you cancelled the mint, you can try again."], null, hash);
    unsure[id] = true;
  }

  // ---------- start ----------
  $("slips").addEventListener("click", function (e) {
    var b = e.target.closest(".slip"); if (!b) return;
    var n = Number(b.dataset.n);
    if (first) location.hash = "battle-" + ((first - 1) * 13 + n); else { first = n; slips(); }
  });
  $("b-again").addEventListener("click", function () { location.hash = "top"; });
  $("b-mint").addEventListener("click", function () { if (shown) mint(shown); });
  $("w-cancel").addEventListener("click", function () { $("wallets").close(); });
  document.addEventListener("click", function (e) {                   // the same link pressed twice changes no address
    var a = e.target.closest("a[href^='#']"); if (a && a.getAttribute("href") === location.hash) route();
  });
  all("[data-filter]").forEach(function (b) { b.addEventListener("click", function () { filter = b.dataset.filter; paint(); }); });
  window.addEventListener("hashchange", route);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) refresh(); });
  setInterval(function () { if (!document.hidden) refresh(); }, 30000);
  route(); refresh();
})();
