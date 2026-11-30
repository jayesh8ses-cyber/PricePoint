(function () {
  const D = window.PRICEPOINT_DATA;
  if (!D) {
    document.body.innerHTML = "<div style='padding:2rem;font-family:sans-serif'><h2>Missing app_data.js</h2><p>Ensure app_data.js is in the same directory as index.html.</p></div>";
    return;
  }

  const M = D.model;
  const EDA = D.eda;

  // --- Tabs ---
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById("tab-" + btn.dataset.tab).classList.add("active");
      redrawVisibleCharts();
    });
  });

  // --- Client-Side Return-Normalized Linear Regression Engine ---
  function predictScenario(inp) {
    const sma3Ratio = (inp.close_price_usd / inp.moving_avg_3_month_usd - 1) * 100;
    const sma12Ratio = (inp.close_price_usd / inp.moving_avg_12_month_usd - 1) * 100;

    const fullInp = {
      ...inp,
      price_vs_sma3_pct: sma3Ratio,
      price_vs_sma12_pct: sma12Ratio,
    };

    const contributions = [];
    let predReturn = M.intercept;

    // Numerical standardized contributions
    M.num_cols.forEach((col, i) => {
      const z = (fullInp[col] - M.scaler_mean[i]) / M.scaler_scale[i];
      const contrib = M.coefs[i] * z;
      predReturn += contrib;
      contributions.push({ label: col, val: contrib });
    });

    // Categorical OHE (drop='first') contributions
    let offset = M.num_cols.length;
    M.cat_cols.forEach((col, ci) => {
      const cats = M.ohe_categories[ci];
      const activeVal = fullInp[col];
      for (let k = 1; k < cats.length; k++) {
        const w = M.coefs[offset];
        if (activeVal === cats[k]) {
          predReturn += w;
          contributions.push({ label: `${col}: ${cats[k]}`, val: w });
        }
        offset++;
      }
    });

    const predClose = inp.close_price_usd * (1 + predReturn / 100.0);
    return {
      predReturn,
      predClose,
      sma3Ratio,
      sma12Ratio,
      contributions: contributions.sort((a, b) => Math.abs(b.val) - Math.abs(a.val)).slice(0, 8),
    };
  }

  // --- Predictor UI Wiring ---
  const el = (id) => document.getElementById(id);
  const presetSelect = el("presetSelect");
  const placeholderOpt = document.createElement("option");
  placeholderOpt.value = "";
  placeholderOpt.textContent = "-- Custom / Notebook Scenario --";
  presetSelect.appendChild(placeholderOpt);
  M.nov_forecasts.forEach((f) => {
    const opt = document.createElement("option");
    opt.value = f.ticker;
    opt.textContent = `${f.ticker} — ${f.company} ($${f.oct_close.toFixed(2)})`;
    presetSelect.appendChild(opt);
  });

  function fillSelect(selectEl, items) {
    selectEl.innerHTML = "";
    items.forEach((v) => {
      const o = document.createElement("option");
      o.value = v;
      o.textContent = v;
      selectEl.appendChild(o);
    });
  }
  fillSelect(el("in_sector"), M.ohe_categories[0]);
  fillSelect(el("in_era"), M.ohe_categories[1]);
  fillSelect(el("in_catalyst"), M.ohe_categories[2]);

  function loadInputs(inp) {
    el("in_close").value = inp.close_price_usd;
    el("in_sma3").value = inp.moving_avg_3_month_usd;
    el("in_sma12").value = inp.moving_avg_12_month_usd;
    el("in_ret").value = inp.monthly_return_pct;
    el("in_rsi").value = inp.momentum_index_rsi_14;
    el("in_vol").value = inp.price_volatility_30d_pct;
    el("in_pe").value = inp.price_to_earnings_ratio;
    el("in_rev").value = inp.annual_revenue_growth_pct;
    el("in_opm").value = inp.operating_margin_pct;
    el("in_rd").value = inp.rd_spending_pct_of_revenue;
    el("in_div").value = inp.dividend_yield_pct;
    el("in_beta").value = inp.market_sensitivity_beta_1y;
    el("in_fed").value = inp.us_fed_interest_rate_pct;
    el("in_sector").value = inp.tech_sub_sector;
    el("in_era").value = inp.market_cycle_era;
    el("in_catalyst").value = inp.event_catalyst;
    runLivePrediction();
  }

  function readInputs() {
    return {
      close_price_usd: parseFloat(el("in_close").value) || 0.01,
      moving_avg_3_month_usd: parseFloat(el("in_sma3").value) || 0.01,
      moving_avg_12_month_usd: parseFloat(el("in_sma12").value) || 0.01,
      monthly_return_pct: parseFloat(el("in_ret").value) || 0,
      momentum_index_rsi_14: parseFloat(el("in_rsi").value) || 50,
      price_volatility_30d_pct: parseFloat(el("in_vol").value) || 20,
      price_to_earnings_ratio: parseFloat(el("in_pe").value) || 20,
      annual_revenue_growth_pct: parseFloat(el("in_rev").value) || 0,
      operating_margin_pct: parseFloat(el("in_opm").value) || 0,
      rd_spending_pct_of_revenue: parseFloat(el("in_rd").value) || 0,
      dividend_yield_pct: parseFloat(el("in_div").value) || 0,
      market_sensitivity_beta_1y: parseFloat(el("in_beta").value) || 1,
      us_fed_interest_rate_pct: parseFloat(el("in_fed").value) || 0,
      tech_sub_sector: el("in_sector").value,
      market_cycle_era: el("in_era").value,
      event_catalyst: el("in_catalyst").value,
    };
  }

  let lastAttribution = [];
  function runLivePrediction() {
    const inp = readInputs();
    const res = predictScenario(inp);
    el("out_price").textContent = `$${res.predClose.toFixed(2)}`;
    const retEl = el("out_ret");
    retEl.textContent = `${res.predReturn >= 0 ? "+" : ""}${res.predReturn.toFixed(2)}%`;
    retEl.className = "hero-ret " + (res.predReturn >= 0 ? "positive" : "negative");

    el("out_vs_sma3").textContent = `${res.sma3Ratio >= 0 ? "+" : ""}${res.sma3Ratio.toFixed(2)}%`;
    el("out_vs_sma12").textContent = `${res.sma12Ratio >= 0 ? "+" : ""}${res.sma12Ratio.toFixed(2)}%`;

    const riskEl = el("out_risk_flag");
    if (res.sma12Ratio < 0) {
      riskEl.textContent = "Below 12M SMA (3.5× Risk)";
      riskEl.className = "risk-warn";
    } else {
      riskEl.textContent = "Above 12M SMA (Healthy)";
      riskEl.className = "risk-ok";
    }

    lastAttribution = res.contributions;
    drawHBar("canvasAttribution", res.contributions.map((x) => x.label), res.contributions.map((x) => x.val), "Return Impact (percentage pts)");
  }

  presetSelect.addEventListener("change", () => {
    const found = M.nov_forecasts.find((x) => x.ticker === presetSelect.value);
    if (found) loadInputs(found.inputs);
  });
  el("btnExampleScenario").addEventListener("click", () => {
    presetSelect.value = "";
    loadInputs(M.example_scenario);
  });
  document.querySelectorAll("#predictorForm input, #predictorForm select").forEach((node) => {
    node.addEventListener("input", runLivePrediction);
    node.addEventListener("change", runLivePrediction);
  });

  // --- Canvas Helpers (HiDPI Crisp Rendering, Zero CDN Dependencies) ---
  function prepCanvas(canvasId, heightPx) {
    const canvas = el(canvasId);
    if (!canvas || canvas.offsetParent === null) return null;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 560;
    const h = heightPx;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.height = h + "px";
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }

  function drawHBar(canvasId, labels, values, unitLabel) {
    const prep = prepCanvas(canvasId, 285);
    if (!prep) return;
    const { ctx, w, h } = prep;
    const padL = 225, padR = 56, padT = 18, padB = 30;
    const pw = Math.max(80, w - padL - padR);
    const ph = h - padT - padB;
    const maxAbs = Math.max(0.5, ...values.map((v) => Math.abs(v)));
    const minRaw = Math.min(0, ...values);
    const maxRaw = Math.max(0, ...values);
    const minVal = minRaw < 0 ? Math.min(minRaw * 1.28, -maxRaw * 0.28) : 0;
    const maxVal = maxRaw > 0 ? maxRaw * 1.18 : maxAbs * 0.2;
    const span = maxVal - minVal || 1;
    const xPos = (v) => padL + ((v - minVal) / span) * pw;
    const xZero = xPos(0);

    // Zero line
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(xZero, padT);
    ctx.lineTo(xZero, padT + ph);
    ctx.stroke();

    const rowH = ph / Math.max(1, labels.length);
    const barH = Math.min(20, rowH * 0.62);
    ctx.font = "11px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    labels.forEach((lbl, i) => {
      const val = values[i];
      const cy = padT + i * rowH + rowH / 2;
      const x1 = Math.min(xZero, xPos(val));
      const bw = Math.max(2, Math.abs(xPos(val) - xZero));
      ctx.fillStyle = val >= 0 ? "#0f766e" : "#b91c1c";
      ctx.fillRect(x1, cy - barH / 2, bw, barH);

      ctx.fillStyle = "#334155";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      const shortLbl = lbl.length > 30 ? lbl.slice(0, 29) + "…" : lbl;
      ctx.fillText(shortLbl, padL - 8, cy);

      ctx.fillStyle = "#0f172a";
      ctx.textAlign = val >= 0 ? "left" : "right";
      const valTxt = `${val >= 0 ? "+" : ""}${val.toFixed(2)}`;
      ctx.fillText(valTxt, val >= 0 ? xPos(val) + 5 : xPos(val) - 5, cy);
    });

    ctx.fillStyle = "#64748b";
    ctx.textAlign = "center";
    ctx.font = "11px sans-serif";
    ctx.fillText(unitLabel, padL + pw / 2, h - 10);
  }

  function drawVBar(canvasId, labels, values, ySuffix) {
    const prep = prepCanvas(canvasId, 285);
    if (!prep) return;
    const { ctx, w, h } = prep;
    const padL = 48, padR = 16, padT = 24, padB = 46;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const minRaw = Math.min(0, ...values);
    const minV = minRaw < 0 ? minRaw * 1.42 : 0;
    const maxV = Math.max(0.5, ...values) * 1.18;
    const span = maxV - minV;
    const yPos = (v) => padT + ph - ((v - minV) / span) * ph;
    const yZero = yPos(0);

    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1;
    for (let g = 0; g <= 4; g++) {
      const gy = padT + (ph * g) / 4;
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(padL + pw, gy);
      ctx.stroke();
      const gv = maxV - (span * g) / 4;
      ctx.fillStyle = "#64748b";
      ctx.font = "10.5px sans-serif";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(gv.toFixed(1) + ySuffix, padL - 6, gy);
    }

    ctx.strokeStyle = "#475569";
    ctx.beginPath();
    ctx.moveTo(padL, yZero);
    ctx.lineTo(padL + pw, yZero);
    ctx.stroke();

    const step = pw / labels.length;
    const bw = Math.min(34, step * 0.64);
    labels.forEach((lbl, i) => {
      const val = values[i];
      const cx = padL + i * step + step / 2;
      const topY = Math.min(yZero, yPos(val));
      const bh = Math.max(2, Math.abs(yPos(val) - yZero));
      ctx.fillStyle = val >= 0 ? "#0f766e" : "#b91c1c";
      ctx.fillRect(cx - bw / 2, topY, bw, bh);

      ctx.fillStyle = "#0f172a";
      ctx.font = "10px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = val >= 0 ? "bottom" : "top";
      ctx.fillText(`${val >= 0 ? "+" : ""}${val.toFixed(2)}%`, cx, val >= 0 ? topY - 3 : topY + bh + 3);

      ctx.fillStyle = "#334155";
      ctx.textBaseline = "top";
      ctx.fillText(lbl, cx, padT + ph + 8);
    });
  }

  function drawLineSeries(canvasId, xLabels, seriesList, yFormatter, isLog = false) {
    const prep = prepCanvas(canvasId, 285);
    if (!prep) return;
    const { ctx, w, h } = prep;
    const padL = 56, padR = 26, padT = 28, padB = 34;
    const pw = w - padL - padR;
    const ph = h - padT - padB;

    const allVals = seriesList.flatMap((s) => s.data.map((v) => (isLog ? Math.log10(Math.max(1, v)) : v)));
    let minV = Math.min(...allVals);
    let maxV = Math.max(...allVals);
    const margin = (maxV - minV) * 0.08 || 1;
    minV -= margin;
    maxV += margin;
    const span = maxV - minV;

    const yPos = (raw) => {
      const v = isLog ? Math.log10(Math.max(1, raw)) : raw;
      return padT + ph - ((v - minV) / span) * ph;
    };
    const xPos = (i) => padL + (i / Math.max(1, xLabels.length - 1)) * pw;

    // Gridlines
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1;
    for (let g = 0; g <= 4; g++) {
      const gy = padT + (ph * g) / 4;
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(padL + pw, gy);
      ctx.stroke();
      const gv = maxV - (span * g) / 4;
      const disp = isLog ? Math.pow(10, gv) : gv;
      ctx.fillStyle = "#64748b";
      ctx.font = "10.5px sans-serif";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(yFormatter(disp), padL - 6, gy);
    }

    // X ticks (6 ticks)
    ctx.fillStyle = "#475569";
    ctx.font = "10.5px sans-serif";
    ctx.textBaseline = "top";
    const tickCount = Math.min(6, xLabels.length);
    for (let t = 0; t < tickCount; t++) {
      const idx = Math.round((t * (xLabels.length - 1)) / Math.max(1, tickCount - 1));
      ctx.textAlign = t === 0 ? "left" : (t === tickCount - 1 ? "right" : "center");
      ctx.fillText(xLabels[idx], xPos(idx), padT + ph + 8);
    }

    // Lines
    seriesList.forEach((s) => {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width || 2;
      ctx.setLineDash(s.dash || []);
      ctx.beginPath();
      s.data.forEach((v, i) => {
        const px = xPos(i), py = yPos(v);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    });
    ctx.setLineDash([]);

    // Legend top-left
    let lx = padL;
    ctx.font = "11px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    seriesList.forEach((s) => {
      if (lx + 100 > w - 10) return;
      ctx.fillStyle = s.color;
      ctx.fillRect(lx, 10, 12, 3.5);
      ctx.fillStyle = "#0f172a";
      ctx.fillText(s.label, lx + 16, 11);
      lx += ctx.measureText(s.label).width + 30;
    });
  }

  function drawDualAxisMacro() {
    const prep = prepCanvas("canvasMacro", 285);
    if (!prep) return;
    const { ctx, w, h } = prep;
    const { dates, fed_rate, avg_pe } = EDA.macro;
    const padL = 48, padR = 48, padT = 28, padB = 34;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const xPos = (i) => padL + (i / (dates.length - 1)) * pw;

    const peMin = 18, peMax = 31;
    const fedMin = 0, fedMax = 6;
    const yPE = (v) => padT + ph - ((v - peMin) / (peMax - peMin)) * ph;
    const yFed = (v) => padT + ph - ((v - fedMin) / (fedMax - fedMin)) * ph;

    ctx.strokeStyle = "#e2e8f0";
    for (let g = 0; g <= 4; g++) {
      const gy = padT + (ph * g) / 4;
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(padL + pw, gy);
      ctx.stroke();
      ctx.fillStyle = "#1d3557";
      ctx.font = "10.5px sans-serif";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText((peMax - ((peMax - peMin) * g) / 4).toFixed(0), padL - 6, gy);
      ctx.fillStyle = "#b91c1c";
      ctx.textAlign = "left";
      ctx.fillText((fedMax - ((fedMax - fedMin) * g) / 4).toFixed(1) + "%", padL + pw + 6, gy);
    }

    ctx.fillStyle = "#475569";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (let t = 0; t < 6; t++) {
      const idx = Math.round((t * (dates.length - 1)) / 5);
      ctx.fillText(dates[idx], xPos(idx), padT + ph + 8);
    }

    // Avg P/E line
    ctx.strokeStyle = "#1d3557";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    avg_pe.forEach((v, i) => (i === 0 ? ctx.moveTo(xPos(i), yPE(v)) : ctx.lineTo(xPos(i), yPE(v))));
    ctx.stroke();

    // Fed rate dashed line
    ctx.strokeStyle = "#b91c1c";
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    fed_rate.forEach((v, i) => (i === 0 ? ctx.moveTo(xPos(i), yFed(v)) : ctx.lineTo(xPos(i), yFed(v))));
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = "#1d3557";
    ctx.fillRect(padL, 10, 14, 3.5);
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.font = "11px sans-serif";
    ctx.fillText("Avg Tech P/E (Left)", padL + 18, 11);
    ctx.fillStyle = "#b91c1c";
    ctx.fillRect(padL + 150, 10, 14, 3.5);
    ctx.fillText("US Fed Rate % (Right)", padL + 168, 11);
  }

  // --- Populate Tab 2 Tables & Selectors ---
  const benchBody = document.querySelector("#tblBenchmarks tbody");
  M.benchmarks.forEach((b, i) => {
    const tr = document.createElement("tr");
    if (i === 2) tr.className = "hi-row";
    tr.innerHTML = `<td>${b.model}</td><td>${b.r2.toFixed(4)}</td><td>$${b.mae.toFixed(2)}</td><td>$${b.rmse.toFixed(2)}</td>`;
    benchBody.appendChild(tr);
  });

  const novBody = document.querySelector("#tblNovForecasts tbody");
  M.nov_forecasts.forEach((f, i) => {
    const tr = document.createElement("tr");
    tr.className = "clickable" + (i === 0 ? " hi-row" : "");
    const cls = f.pred_return_pct >= 0 ? "pos-cell" : "neg-cell";
    tr.innerHTML = `<td><strong>${f.ticker}</strong></td><td>${f.company}</td><td>$${f.oct_close.toFixed(2)}</td><td>$${f.pred_nov_close.toFixed(2)}</td><td class="${cls}">${f.pred_return_pct >= 0 ? "+" : ""}${f.pred_return_pct.toFixed(2)}%</td>`;
    tr.addEventListener("click", () => {
      presetSelect.value = f.ticker;
      loadInputs(f.inputs);
      document.querySelector('.tab-btn[data-tab="predictor"]').click();
    });
    novBody.appendChild(tr);
  });

  const trajSelect = el("trajTickerSelect");
  D.meta.tickers.forEach((t) => {
    const o = document.createElement("option");
    o.value = t;
    o.textContent = t;
    trajSelect.appendChild(o);
  });
  trajSelect.value = "AAPL";
  trajSelect.addEventListener("change", () => redrawVisibleCharts());

  el("chkWealthLog").addEventListener("change", () => redrawVisibleCharts());

  // --- Populate Tab 3 Data Explorer Filters & Table ---
  const filterTicker = el("filterTicker");
  const filterSector = el("filterSector");
  const filterEra = el("filterEra");
  D.meta.tickers.forEach((v) => filterTicker.add(new Option(v, v)));
  D.meta.sub_sectors.forEach((v) => filterSector.add(new Option(v, v)));
  D.meta.eras.forEach((v) => filterEra.add(new Option(v, v)));

  function renderExplorerTable() {
    const tVal = filterTicker.value;
    const sVal = filterSector.value;
    const eVal = filterEra.value;
    const filtered = D.records.filter(
      (r) => (tVal === "ALL" || r.t === tVal) && (sVal === "ALL" || r.s === sVal) && (eVal === "ALL" || r.e === eVal)
    );
    el("explorerCountLabel").textContent = `Showing ${filtered.length} of ${D.records.length} records (plain-English schema)`;
    const tb = document.querySelector("#tblExplorer tbody");
    const cap = filtered.slice(0, 250);
    tb.innerHTML = cap
      .map(
        (r) => `<tr>
          <td>${r.d}</td><td><strong>${r.t}</strong></td><td>${r.s}</td><td>${r.e}</td>
          <td>${r.c}</td><td>$${r.px.toFixed(2)}</td>
          <td class="${r.ret >= 0 ? "pos-cell" : "neg-cell"}">${r.ret >= 0 ? "+" : ""}${r.ret.toFixed(2)}%</td>
          <td>$${r.sma12.toFixed(2)}</td><td>${r.pe.toFixed(1)}</td><td>${r.rsi.toFixed(1)}</td>
          <td>${r.vol.toFixed(1)}%</td><td>${r.fed.toFixed(2)}%</td>
          <td>${r.next === null ? "<em>Nov 2026 Forecast</em>" : "$" + r.next.toFixed(2)}</td>
        </tr>`
      )
      .join("");
  }
  [filterTicker, filterSector, filterEra].forEach((s) => s.addEventListener("change", renderExplorerTable));

  function redrawVisibleCharts() {
    if (el("tab-predictor").classList.contains("active")) {
      drawHBar("canvasAttribution", lastAttribution.map((x) => x.label), lastAttribution.map((x) => x.val), "Return Impact (percentage pts)");
    }
    if (el("tab-forecasts").classList.contains("active")) {
      drawVBar(
        "canvasNovForecast",
        M.nov_forecasts.map((f) => f.ticker),
        M.nov_forecasts.map((f) => f.pred_return_pct),
        "%"
      );
      const tr = M.test_trajectories[trajSelect.value];
      drawLineSeries(
        "canvasTrajectory",
        tr.dates,
        [
          { label: "Actual Next-Month Close", data: tr.actual, color: "#0f172a", width: 2.3 },
          { label: "Return-Normalized LR (Model 2)", data: tr.model2, color: "#0f766e", width: 2, dash: [5, 3] },
          { label: "Direct Price LR (Model 1)", data: tr.model1, color: "#94a3b8", width: 1.5, dash: [2, 3] },
        ],
        (v) => "$" + v.toFixed(0)
      );
      drawHBar(
        "canvasCoefficients",
        M.top_coefs.map((x) => x.feature.replace("cat__", "").replace("num__", "")),
        M.top_coefs.map((x) => x.coef),
        "Standardized Coefficient (% Return)"
      );
    }
    if (el("tab-eda").classList.contains("active")) {
      const wealthPalette = {
        NVDA: "#0f766e", AVGO: "#1d4ed8", AAPL: "#1d3557", MSFT: "#2563eb",
        META: "#7c3aed", INTC: "#b91c1c", AMZN: "#d97706", GOOGL: "#0284c7",
      };
      const topTickers = ["NVDA", "AVGO", "AAPL", "MSFT", "META", "AMZN", "INTC"];
      drawLineSeries(
        "canvasWealth",
        EDA.wealth_dates,
        topTickers.map((t) => ({ label: t, data: EDA.wealth_series[t], color: wealthPalette[t] || "#64748b", width: t === "NVDA" || t === "INTC" ? 2.4 : 1.7 })),
        (v) => (v >= 1000 ? "$" + (v / 1000).toFixed(1) + "k" : "$" + v.toFixed(0)),
        el("chkWealthLog").checked
      );
      drawDualAxisMacro();
      drawVBar(
        "canvasSeasonality",
        EDA.seasonality.map((x) => x.month),
        EDA.seasonality.map((x) => x.avg_return),
        "%"
      );
      drawHBar(
        "canvasCatalysts",
        EDA.catalysts.map((x) => x.catalyst),
        EDA.catalysts.map((x) => x.avg_return),
        "Average Monthly Return (%)"
      );
    }
  }

  window.addEventListener("resize", redrawVisibleCharts);

  // Initial load: Notebook custom scenario so verified output matches $251.60 (+0.64%) immediately
  loadInputs(M.example_scenario);
  renderExplorerTable();
})();
