(() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const VENUES = [["all", "전체"], ["binance", "Binance"], ["bybit", "Bybit"], ["okx", "OKX"], ["upbit", "Upbit"]];
  const MODE = { algo: "알고리즘", scalp: "스캘핑", attack: "공격", bb: "BB추세", bbf: "BB추세(신호)" };
  let DATA = null, VENUE = "all", SEL = null;

  const kname = (k) => (k === "live" ? "LIVE 실계좌" : k === "demo" ? "데모" : "모의 " + (k === "paper" ? 1 : k.replace("paper", "")));
  const id = (a) => a.venue + ":" + a.kind;
  const dec = (a) => (a.ccy === "KRW" ? 0 : 2);
  const num = (v, d = 2) => (v == null || isNaN(v) ? "—" : Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }));
  const sgn = (v, d = 2) => (v == null ? "—" : (v > 0 ? "+" : "") + num(v, d));
  const cls = (v) => (v > 0 ? "up" : v < 0 ? "down" : "");
  const pct = (v) => (v == null ? "—" : (v > 0 ? "+" : "") + Number(v).toFixed(2) + "%");
  const px = (v) => (v == null ? "—" : Number(Number(v).toPrecision(6)).toString());
  const hm = (ms) => { if (!ms) return "—"; const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
  const hold = (o, c) => { if (!o || !c || c < o) return "—"; const m = Math.round((c - o) / 60000), h = Math.floor(m / 60), d = Math.floor(h / 24); return d ? `${d}일 ${h % 24}시간` : h ? `${h}시간 ${m % 60}분` : `${m}분`; };
  const ago = (ms) => { const m = Math.round((Date.now() - ms) / 60000); return m < 1 ? "방금" : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.floor(m / 60)}시간 ${m % 60}분 전` : `${Math.floor(m / 1440)}일 전`; };

  function spark(curve, w = 120, h = 28) {
    if (!curve || curve.length < 2) return `<svg class="spark" width="${w}" height="${h}"></svg>`;
    const ys = curve.map((p) => p[1]), x0 = curve[0][0], x1 = curve[curve.length - 1][0] || x0 + 1;
    const lo = Math.min(...ys), hi = Math.max(...ys), span = hi - lo || 1;
    const pts = curve.map((p) => `${(((p[0] - x0) / (x1 - x0 || 1)) * (w - 2) + 1).toFixed(1)},${(h - 2 - ((p[1] - lo) / span) * (h - 4)).toFixed(1)}`).join(" ");
    const col = ys[ys.length - 1] >= ys[0] ? "var(--up)" : "var(--down)";
    return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><polyline fill="none" stroke="${col}" stroke-width="1.5" points="${pts}"/></svg>`;
  }

  function bigChart(a) {
    const c = a.curve || [];
    if (c.length < 2) return '<div class="mut">아직 기록이 부족합니다.</div>';
    const W = 1000, H = 220, L = 60, R = 10, T = 10, B = 24;
    const ys = c.map((p) => p[1]).concat([a.seed]), x0 = c[0][0], x1 = c[c.length - 1][0];
    const lo = Math.min(...ys), hi = Math.max(...ys), span = hi - lo || 1;
    const X = (t) => L + ((t - x0) / (x1 - x0 || 1)) * (W - L - R), Y = (v) => T + (1 - (v - lo) / span) * (H - T - B);
    const pts = c.map((p) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(" ");
    const col = c[c.length - 1][1] >= a.seed ? "var(--up)" : "var(--down)";
    const eqAt = (t) => { let v = c[0][1]; for (const p of c) { if (p[0] > t) break; v = p[1]; } return v; };   // 그 시각의 평가액
    const marks = (a.marks || []).filter((m) => Array.isArray(m) && m[0] >= x0 && m[0] <= x1).map(([t, pnl]) =>   // [청산 시각, 손익]
      `<circle cx="${X(t).toFixed(1)}" cy="${Y(eqAt(t)).toFixed(1)}" r="3" fill="${pnl >= 0 ? "var(--gold)" : "var(--down)"}"><title>${hm(t)} ${sgn(pnl, dec(a))}</title></circle>`).join("");
    const ticks = [hi, (hi + lo) / 2, lo].map((v) => `<text x="${L - 6}" y="${Y(v) + 4}" fill="var(--mut)" font-size="11" text-anchor="end">${num(v, dec(a))}</text><line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#23263a"/>`).join("");
    return `<svg class="chart" viewBox="0 0 ${W} ${H}">${ticks}
      <line x1="${L}" x2="${W - R}" y1="${Y(a.seed)}" y2="${Y(a.seed)}" stroke="var(--mut)" stroke-dasharray="4 4"/>
      <polyline fill="none" stroke="${col}" stroke-width="2" vector-effect="non-scaling-stroke" points="${pts}"/>${marks}
      <text x="${L}" y="${H - 6}" fill="var(--mut)" font-size="11">${hm(x0)}</text><text x="${W - R}" y="${H - 6}" fill="var(--mut)" font-size="11" text-anchor="end">${hm(x1)}</text></svg>`;
  }

  function rows() {
    const list = DATA.accounts.filter((a) => (VENUE === "all" || a.venue === VENUE)
      && (a.kind === "live" || a.trades > 0 || a.positions.length));     // 한 번도 안 돈 계좌는 숨김
    return list.sort((p, q) => (q.kind === "live") - (p.kind === "live") || (q.pnl_pct ?? -1e9) - (p.pnl_pct ?? -1e9));
  }

  function renderVenues() {
    $("#venues").innerHTML = VENUES.filter(([v]) => v === "all" || DATA.accounts.some((a) => a.venue === v))
      .map(([v, l]) => `<button data-v="${v}" class="${v === VENUE ? "on" : ""}">${l}</button>`).join("");
    $("#venues").querySelectorAll("button").forEach((b) => (b.onclick = () => { VENUE = b.dataset.v; render(); }));
  }

  function renderSummary() {
    const lives = DATA.accounts.filter((a) => a.kind === "live" && (VENUE === "all" || a.venue === VENUE));
    const papers = DATA.accounts.filter((a) => a.kind !== "live" && (VENUE === "all" || a.venue === VENUE) && a.trades > 0);
    const best = papers.slice().sort((p, q) => q.pnl_pct - p.pnl_pct)[0];
    const tiles = lives.map((a) => `<div class="tile live"><div class="t"><span class="badge live">LIVE</span>${esc(a.venue_label)} 실계좌${a.live_on ? "" : " (꺼짐)"}</div>
      <div class="v">${num(a.equity, dec(a))} <span class="mut">${esc(a.ccy)}</span></div>
      <div class="s ${cls(a.pnl)}">${sgn(a.pnl, dec(a))} (${pct(a.pnl_pct)}) · 거래 ${a.trades} · 보유 ${a.positions.length}</div></div>`);
    if (best) tiles.push(`<div class="tile"><div class="t">모의 1위 · ${esc(best.venue_label)} ${kname(best.kind)}</div>
      <div class="v ${cls(best.pnl_pct)}">${pct(best.pnl_pct)}</div><div class="s mut">${esc(best.label || "")} · 거래 ${best.trades}</div></div>`);
    $("#summary").innerHTML = tiles.join("");
  }

  function renderRank() {
    const list = rows();
    $("#rank").innerHTML = `<tr><th class="l">#</th><th class="l">계좌</th><th>평가액</th><th>손익</th><th>수익률</th><th class="hide-m">거래</th><th class="hide-m">승률</th><th class="hide-m">최대낙폭</th><th>보유</th><th class="hide-m">곡선</th></tr>` +
      list.map((a, i) => `<tr class="row ${SEL === id(a) ? "sel" : ""}" data-id="${esc(id(a))}">
        <td>${a.kind === "live" ? "" : i + 1 - list.filter((x) => x.kind === "live").length}</td>
        <td class="l">${a.kind === "live" ? '<span class="badge live">LIVE</span>' : ""}${a.running ? '<span class="badge run">분석 중</span>' : ""}<b>${esc(a.venue_label)} ${kname(a.kind)}</b><span class="lbl">${esc(a.label || "")}</span></td>
        <td>${num(a.equity, dec(a))}</td><td class="${cls(a.pnl)}">${sgn(a.pnl, dec(a))}</td><td class="${cls(a.pnl_pct)}"><b>${pct(a.pnl_pct)}</b></td>
        <td class="hide-m">${a.trades}</td><td class="hide-m">${a.win_rate == null ? "—" : Number(a.win_rate).toFixed(0) + "%"}</td>
        <td class="hide-m">${a.mdd_pct ? "−" + Math.abs(Number(a.mdd_pct)).toFixed(1) + "%" : "—"}</td>
        <td>${a.positions.map((p) => `<span class="${p.side === "LONG" ? "up" : "down"}">${esc(p.key)}</span>`).join(" ") || '<span class="mut">—</span>'}</td>
        <td class="hide-m">${spark(a.curve)}</td></tr>`).join("");
    $("#rank").querySelectorAll("tr.row").forEach((tr) => (tr.onclick = () => { SEL = SEL === tr.dataset.id ? null : tr.dataset.id; render(); if (SEL) $("#detail").scrollIntoView({ behavior: "smooth" }); }));
  }

  function renderDetail() {
    const a = DATA.accounts.find((x) => id(x) === SEL);
    const box = $("#detail");
    if (!a) { box.hidden = true; return; }
    box.hidden = false;
    const d = dec(a), s = a.settings || {}, ap = a.autopilot;
    const setTxt = [ap ? `${MODE[ap.mode] || ap.mode} · ${ap.symbol === "AUTO" ? "종목 자동" : esc(ap.symbol)} · ${ap.minutes}분마다` : "자동 반복 꺼짐",
      s.entry_margin_pct ? `1회 증거금 ${s.entry_margin_pct}%` : "", s.dca_adds ? `물타기 ${s.dca_adds}회(${s.dca_gap_pct}%)` : "",
      s.algo_leverage ? `레버리지 ≤${s.algo_leverage}x` : "", s.max_positions ? `동시 ${s.max_positions >= 1000 ? "제한 없음" : s.max_positions + "종목"}` : "",
      s.allow_long === false ? "숏 전용" : s.allow_short === false ? "롱 전용" : ""].filter(Boolean).join(" · ");
    box.innerHTML = `<div class="sec">◆ ${a.kind === "live" ? '<span class="badge live">LIVE</span>' : ""}${esc(a.venue_label)} ${kname(a.kind)} <span class="mut">${esc(a.label || "")}</span></div>
      <div class="mut">${setTxt}</div>
      <div class="grid2">
        <div><span class="mut">시드</span><b>${num(a.seed, d)}</b></div><div><span class="mut">평가액</span><b>${num(a.equity, d)}</b></div>
        <div><span class="mut">누적 손익</span><b class="${cls(a.pnl)}">${sgn(a.pnl, d)} (${pct(a.pnl_pct)})</b></div>
        <div><span class="mut">미실현</span><b class="${cls(a.upnl)}">${sgn(a.upnl, d)}</b></div>
        <div><span class="mut">승률 · 손익비</span><b>${a.win_rate == null ? "—" : Number(a.win_rate).toFixed(0) + "%"} · ${a.pf == null ? "—" : Number(a.pf).toFixed(2)}</b></div>
        <div><span class="mut">수수료 · 펀딩</span><b>${num(a.fees, d)} · ${num(a.funding, d)}</b></div></div>
      ${bigChart(a)}
      <div class="sec">◆ 보유 포지션</div>
      <div class="scroll"><table><tr><th class="l">종목</th><th>진입 차수</th><th>평단</th><th>현재가</th><th>손절</th><th>증거금</th><th>미실현</th><th>보유 시간</th></tr>
      ${a.positions.map((p) => `<tr><td class="l"><b class="${p.side === "LONG" ? "up" : "down"}">${esc(p.key)} ${p.side}</b> ${p.leverage}x</td>
        <td>${p.entries_total ? `${p.entries_done}/${p.entries_total}` : "—"}</td><td>${px(p.entry)}</td><td>${px(p.mark)}</td><td>${px(p.stop)}</td>
        <td>${num(p.margin, d)}</td><td class="${cls(p.upnl)}">${sgn(p.upnl, d)}</td><td>${hold(p.opened, DATA.updated)}</td></tr>`).join("") || '<tr><td class="l mut" colspan="8">없음</td></tr>'}</table></div>
      <div class="sec">◆ 최근 거래 <span class="mut">최근 ${a.recent.length}건</span></div>
      <div class="scroll"><table><tr><th class="l">청산</th><th>보유 시간</th><th class="l">종목</th><th>진입 → 청산</th><th>차수</th><th>손익</th><th>수익률</th><th class="l">사유</th></tr>
      ${a.recent.map((t) => `<tr><td class="l">${hm(t.closed)}</td><td>${hold(t.opened, t.closed)}</td><td class="l"><b class="${t.side === "LONG" ? "up" : "down"}">${esc(t.key)} ${t.side}</b> ${t.leverage}x</td>
        <td>${px(t.entry)} → ${px(t.exit)}</td><td>${t.entries_total ? `${t.entries_done}/${t.entries_total}` : "—"}</td>
        <td class="${cls(t.pnl)}">${sgn(t.pnl, d)}</td><td class="${cls(t.roe)}">${pct(t.roe)}</td><td class="l">${esc(t.reason || "")}</td></tr>`).join("") || '<tr><td class="l mut" colspan="8">없음</td></tr>'}</table></div>`;
  }

  function render() {
    if (!DATA) return;
    $("#updated").textContent = `마지막 갱신 ${hm(DATA.updated)} (${ago(DATA.updated)})`;
    renderVenues(); renderSummary(); renderRank(); renderDetail();
  }

  async function load() {
    try {
      const r = await fetch("data.json?t=" + Date.now(), { cache: "no-store" });
      DATA = await r.json();
      render();
    } catch (e) {
      $("#updated").textContent = "데이터를 불러오지 못했습니다";
    }
  }
  load();
  setInterval(load, 120000);
  setInterval(() => DATA && ($("#updated").textContent = `마지막 갱신 ${hm(DATA.updated)} (${ago(DATA.updated)})`), 30000);
})();
