(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const app = $("app");
  const canvas = $("mapCanvas");
  const markersLayer = $("markersLayer");
  const volcanoLayer = $("volcanoLayer");
  const card = $("hoverCard");
  const leaderLayer = $("leaderLayer");
  const leaderLine = $("leaderLine");
  const leaderDot = $("leaderDot");
  const hint = $("hoverHint");
  const search = $("searchInput");

  const state = {
    mountains: [],
    filter: "all",
    query: "",
    selected: null,
    pinned: false,
    zoom: 1,
    scale: 1,
    x: 0,
    y: 0,
    openTimer: 0,
    closeTimer: 0,
  };

  const fmt = new Intl.NumberFormat("id-ID");
  const dec = (n) => Number(n).toLocaleString("id-ID", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

  const mountainIcon = '<svg class="icon" aria-hidden="true"><use href="#i-mountain"/></svg>';

  const volcanoSvg = `
    <svg viewBox="0 0 124 104" aria-hidden="true">
      <ellipse cx="62" cy="93" rx="54" ry="8" fill="#000" opacity=".34"/>
      <ellipse cx="62" cy="80" rx="62" ry="22" fill="#9CC7BE" opacity=".07"/>
      <path d="M14 92 L62 8 L110 92 Z" fill="#1B2622"/>
      <path d="M14 92 L62 8 L68 30 L54 92 Z" fill="#4C5A4B"/>
      <path d="M54 92 L68 30 L78 58 L72 92 Z" fill="#36433A"/>
      <path d="M62 8 L110 92 L72 92 L78 58 L68 30 Z" fill="#151D19"/>
      <path d="M62 12 L65 36 L59 62 L54 82" fill="none" stroke="#9AA48D" stroke-width="1.2" opacity=".5"/>
      <path d="M40 70 L58 26" fill="none" stroke="#6F7A61" stroke-width="1" opacity=".3"/>
      <path d="M28 84 L48 42" fill="none" stroke="#6F7A61" stroke-width="1" opacity=".24"/>
      <ellipse cx="62" cy="9" rx="7" ry="2" fill="#8E9A85" opacity=".9"/>
      <ellipse cx="62" cy="10" rx="5" ry="1.5" fill="#0D1411"/>
    </svg>`;

  function layout() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    state.scale = Math.max(vw / 1440, vh / 960);
    const baseX = (vw - 1440 * state.scale) / 2;
    const baseY = (vh - 960 * state.scale) / 2;
    const center = {
      x: (vw / 2 - baseX) / state.scale,
      y: (vh / 2 - baseY) / state.scale,
    };
    state.x = vw / 2 - center.x * state.scale * state.zoom;
    state.y = vh / 2 - center.y * state.scale * state.zoom;
    canvas.style.transform = `translate(${state.x}px, ${state.y}px) scale(${state.scale * state.zoom})`;
    if (state.selected) positionCard();
  }

  function markerPoint(mountain) {
    const s = state.scale * state.zoom;
    return {
      x: state.x + mountain.map.x * s,
      y: state.y + mountain.map.y * s,
      s,
    };
  }

  function positionCard() {
    const mountain = state.selected;
    if (!mountain) return;
    leaderLayer.style.display = "none";
    if (window.innerWidth <= 760) return;

    const { x: mx, y: my } = markerPoint(mountain);
    const cw = card.offsetWidth || 384;
    const ch = card.offsetHeight || 360;
    let left = mx + 68;
    let top = my - 28 - ch;

    if (left + cw > window.innerWidth - 20) left = mx - 68 - cw;
    left = Math.max(20, Math.min(left, window.innerWidth - cw - 20));

    if (top < 88) top = my + 24;
    top = Math.max(88, Math.min(top, window.innerHeight - ch - 40));

    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
    card.style.transformOrigin = top < my ? "0 100%" : "0 0";

    const startX = mx + 12;
    const startY = my - 16;
    const endX = left < mx ? left + cw - 2 : left + 2;
    const endY = top + ch < my ? top + ch - 6 : top + 6;
    leaderLine.setAttribute("x1", startX);
    leaderLine.setAttribute("y1", startY);
    leaderLine.setAttribute("x2", endX);
    leaderLine.setAttribute("y2", endY);
    leaderDot.setAttribute("cx", startX);
    leaderDot.setAttribute("cy", startY);
    leaderLayer.style.display = "block";
  }

  function showVolcano(mountain) {
    volcanoLayer.replaceChildren();
    const node = document.createElement("div");
    node.className = "volcano";
    node.style.left = `${mountain.map.x - 62}px`;
    node.style.top = `${mountain.map.y - 78}px`;
    node.innerHTML = volcanoSvg;
    volcanoLayer.append(node);
    requestAnimationFrame(() => node.classList.add("is-visible"));
  }

  function hideVolcano() {
    volcanoLayer.replaceChildren();
  }

  function visibleMountains() {
    const q = state.query.trim().toLowerCase();
    return state.mountains.filter((m) => {
      const inRegion = state.filter === "all" || m.region === state.filter;
      const haystack = `${m.name} ${m.province} ${m.route_summary}`.toLowerCase();
      return inRegion && (!q || haystack.includes(q));
    });
  }

  function renderMarkers() {
    markersLayer.replaceChildren();
    const visible = visibleMountains();

    visible.forEach((mountain) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "marker";
      button.dataset.id = mountain.id;
      button.dataset.label = mountain.map.label;
      button.style.left = `${mountain.map.x}px`;
      button.style.top = `${mountain.map.y}px`;
      button.setAttribute("aria-label", `${mountain.name}, ${fmt.format(mountain.elevation_m)} mdpl. Pratinjau risiko.`);
      button.setAttribute("aria-expanded", "false");
      button.innerHTML = `
        <span class="glow"></span>
        <span class="ring"></span>
        <span class="badge">${mountainIcon}</span>
        ${mountain.plan_exists ? '<span class="plan-dot"></span>' : ""}
        <span class="label">${mountain.name}</span>`;

      button.addEventListener("pointerenter", () => scheduleOpen(mountain));
      button.addEventListener("pointerleave", scheduleClose);
      button.addEventListener("focus", () => openCard(mountain, false));
      button.addEventListener("blur", scheduleClose);
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        openCard(mountain, true);
      });

      markersLayer.append(button);
    });

    $("mountainCount").textContent = `${visible.length} gunung`;
    markersLayer.classList.toggle("has-selection", Boolean(state.selected));
  }

  function openCard(mountain, pin = false) {
    clearTimeout(state.openTimer);
    clearTimeout(state.closeTimer);
    if (pin) state.pinned = true;
    state.selected = mountain;

    const risk = mountain.segment_hypothermia_risk;
    card.hidden = false;
    card.dataset.risk = String(risk.hypothermia_risk_code);
    card.setAttribute("aria-description", (risk.primary_factors || []).join(" · "));

    $("cardEyebrow").textContent = `GUNUNG · ${mountain.province.toUpperCase()}`;
    $("cardTitle").textContent = mountain.name;
    $("cardSub").textContent = `${fmt.format(mountain.elevation_m)} mdpl · ${mountain.trail_count} jalur resmi · ${mountain.route_summary}`;
    $("officialLevel").textContent = mountain.official_magma.level;
    $("officialNote").textContent = mountain.official_magma.note;
    $("riskLabel").textContent = risk.hypothermia_risk_label;
    $("riskCode").textContent = `KODE ${risk.hypothermia_risk_code}`;
    $("analysisSub").textContent = `Wind chill ${dec(risk.effective_wind_chill_c)}°C · ${Math.round(risk.confidence * 100)}%`;
    $("statTrails").textContent = `${mountain.trail_count} jalur`;
    $("statCheckpoint").textContent = mountain.last_checkpoint;
    $("statChill").textContent = `${dec(risk.effective_wind_chill_c)}°C`;
    $("cardDisclaimer").textContent = risk.disclaimer;
    $("analysisBlock").title = (risk.primary_factors || []).join(" · ");

    markersLayer.querySelectorAll(".marker").forEach((node) => {
      const selected = node.dataset.id === mountain.id;
      node.classList.toggle("is-selected", selected);
      node.setAttribute("aria-expanded", String(selected));
    });
    markersLayer.classList.add("has-selection");
    hint.style.display = "none";
    showVolcano(mountain);
    positionCard();
  }

  function closeCard(force = false) {
    if (state.pinned && !force) return;
    clearTimeout(state.openTimer);
    clearTimeout(state.closeTimer);
    state.pinned = false;
    state.selected = null;
    card.hidden = true;
    markersLayer.classList.remove("has-selection");
    markersLayer.querySelectorAll(".marker").forEach((node) => {
      node.classList.remove("is-selected");
      node.setAttribute("aria-expanded", "false");
    });
    hideVolcano();
    leaderLayer.style.display = "none";
    hint.style.display = "";
  }

  function scheduleOpen(mountain) {
    clearTimeout(state.closeTimer);
    clearTimeout(state.openTimer);
    state.openTimer = setTimeout(() => openCard(mountain, false), 90);
  }

  function scheduleClose() {
    clearTimeout(state.openTimer);
    if (state.pinned) return;
    clearTimeout(state.closeTimer);
    state.closeTimer = setTimeout(() => closeCard(false), 240);
  }

  let toastTimer = 0;
  function toast(message) {
    const node = $("toast");
    node.textContent = message;
    node.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { node.hidden = true; }, 3600);
  }

  card.addEventListener("pointerenter", () => {
    clearTimeout(state.closeTimer);
    clearTimeout(state.openTimer);
  });
  card.addEventListener("pointerleave", scheduleClose);
  $("cardClose").addEventListener("click", () => closeCard(true));
  $("cardDetail").addEventListener("click", () => {
    if (state.selected) toast(`${state.selected.name}: halaman detail belum termasuk base design ini.`);
  });
  $("cardPlan").addEventListener("click", () => {
    if (state.selected) toast(`Rencana pendakian ${state.selected.name} belum termasuk base design ini.`);
  });

  document.querySelectorAll(".chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      state.filter = chip.dataset.region;
      document.querySelectorAll(".chip").forEach((item) => {
        const active = item === chip;
        item.classList.toggle("is-active", active);
        item.setAttribute("aria-pressed", String(active));
      });
      closeCard(true);
      renderMarkers();
      if (!visibleMountains().length) toast("Belum ada gunung contoh di wilayah ini.");
    });
  });

  search.addEventListener("input", () => {
    state.query = search.value;
    closeCard(true);
    renderMarkers();
  });

  canvas.addEventListener("click", () => closeCard(true));

  document.querySelectorAll("[data-map]").forEach((button) => {
    button.addEventListener("click", () => {
      const action = button.dataset.map;
      if (action === "in") state.zoom = Math.min(1.6, Number((state.zoom + 0.15).toFixed(2)));
      if (action === "out") state.zoom = Math.max(1, Number((state.zoom - 0.15).toFixed(2)));
      if (action === "reset") state.zoom = 1;
      if (action === "layers") {
        toast("Kontrol lapisan peta menyusul di implementasi frontend.");
        return;
      }
      layout();
    });
  });

  document.addEventListener("click", (event) => {
    const soon = event.target.closest("[data-soon]");
    if (soon) {
      event.preventDefault();
      toast(`${soon.dataset.soon} belum termasuk base design ini.`);
      return;
    }
    const note = event.target.closest("[data-toast]");
    if (note) toast(note.dataset.toast);
  });

  document.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      search.focus();
      search.select();
    }
    if (event.key === "Escape") {
      if (!card.hidden) {
        closeCard(true);
      } else if (document.activeElement === search) {
        search.value = "";
        state.query = "";
        search.blur();
        renderMarkers();
      }
    }
  });

  let resizeFrame = 0;
  window.addEventListener("resize", () => {
    if (resizeFrame) return;
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      layout();
    });
  });

  document.fonts.ready.then(() => {
    if (state.selected) positionCard();
  });

  async function init() {
    layout();
    try {
      const response = await fetch("data/mountains.json");
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      state.mountains = data.mountains;
      renderMarkers();
      layout();
    } catch (error) {
      $("mountainCount").textContent = "Data belum dimuat";
      toast(window.location.protocol === "file:"
        ? "Buka lewat server lokal: python -m http.server 8080 --directory frontend"
        : "Data contoh gagal dimuat. Lihat frontend/README.md.");
      console.error(error);
    }
  }

  init();
})();
