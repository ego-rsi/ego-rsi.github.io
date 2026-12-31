(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const MEDIA = "assets/media/", phone = matchMedia("(max-width: 720px)").matches, hover = matchMedia("(hover: hover)").matches;
  let still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const icon = n => `<svg class="${n === "pause" ? "a" : "b"}" aria-hidden="true"><use href="#i-${n}"/></svg>`;

  /* A film is fetched when it comes near and stays there, the ones on the screen first. One that is passed by is given up again: a slow line works for what one looks at. */
  const films = new Map(), early = new Set(); let ready = document.readyState === "complete", moved = false;
  if (navigator.connection && navigator.connection.saveData) still = true;
  const sight = new IntersectionObserver(l => l.forEach(e => { const f = films.get(e.target); if (f) { f.seen = e.isIntersecting && e.intersectionRatio >= .25; decide(f); } }), { threshold: [0, .25, .5] });
  const near = new IntersectionObserver(l => l.forEach(e => { const f = films.get(e.target); f.close = e.isIntersecting; if (f.close) call(f); else leave(f); }), { rootMargin: "600px 0px" });
  const start = () => { if (!moved) { moved = true; films.forEach((f, box) => { if (!early.has(box)) near.observe(box); }); } };
  ["scroll", "keydown", "touchstart"].forEach(n => addEventListener(n, start, { once: true, passive: true }));
  const open = () => { ready = true; films.forEach(decide); }; addEventListener("load", open); setTimeout(open, 7000);                 /* the first picture comes before any film */

  const has = f => !!f.video.getAttribute("src");
  const whole = v => v.duration > 0 && v.buffered.length === 1 && v.buffered.start(0) < .3 && v.buffered.end(0) > v.duration - .4;
  const ahead = v => { for (let b = v.buffered, i = 0; i < b.length; i++) if (b.start(i) <= v.currentTime + .3 && b.end(i) >= v.currentTime) return b.end(i) - v.currentTime; return 0; };
  const busy = () => [...films.values()].some(f => f.seen && f.wanted && has(f) && !whole(f.video) && ahead(f.video) < 8);
  function load(f) {
    clearTimeout(f.wait); if (has(f)) return;
    f.video.src = MEDIA + f.src; f.video.load(); decide(f);
  }
  function call(f, ms = 180) {
    clearTimeout(f.wait); if (has(f)) return;
    f.wait = setTimeout(() => { if (still || !f.seen && !f.close) return; if (!ready || !f.seen && busy()) call(f, 400); else load(f); }, ms);
  }
  function leave(f) {
    const v = f.video; clearTimeout(f.wait); if (!has(f) || hover && whole(v)) return;
    f.back = v.currentTime; f.box.classList.remove("on"); v.removeAttribute("src"); v.load();
  }
  function rest(f, ms = 1500) { f.video.loop = false; f.video.addEventListener("ended", () => { f.resting = true; setTimeout(() => { f.resting = false; decide(f); }, ms); }); }
  function decide(f) {
    const go = f.seen && f.wanted && !f.held && !still && !document.hidden && !f.resting && !f.drag;
    if (go && !has(f)) call(f); else if (go) { const p = f.video.play(); if (p) p.catch(e => { if (e.name === "NotAllowedError" && f.refused) f.refused(); }); } else if (!f.video.paused) f.video.pause();
  }
  function quiet(v) {
    v.muted = true; v.loop = true; v.playsInline = true; v.preload = "auto"; v.disableRemotePlayback = true; v.tabIndex = -1;
    v.setAttribute("muted", ""); v.setAttribute("playsinline", ""); v.setAttribute("aria-hidden", "true"); return v;
  }
  function film(box, src, video, wanted = true) {
    const v = video || quiet(document.createElement("video")), f = { box, video: v, src, seen: false, close: false, wanted, held: false, shows: [], back: 0 };
    v.addEventListener("loadedmetadata", () => { if (f.back) v.currentTime = Math.min(f.back, v.duration - .1); f.back = 0; });
    if (!video) { box.append(v); v.addEventListener("timeupdate", () => { if (f.wanted && v.readyState > 1) box.classList.add("on"); }); }
    films.set(box, f); sight.observe(box); if (moved) near.observe(box); return f;
  }
  document.addEventListener("visibilitychange", () => films.forEach(decide));
  (function tick() { films.forEach(f => { if (f.seen) f.shows.forEach(s => s()); }); requestAnimationFrame(tick); })();

  const pause = $(".still");
  function setStill(s) { still = s; pause.setAttribute("aria-pressed", s); const t = s ? "Play all films" : "Pause all films"; pause.setAttribute("aria-label", t); pause.title = t; films.forEach(decide); }
  pause.addEventListener("click", () => { if (still) films.forEach(f => f.held && f.hold && f.hold(false)); setStill(!still); });
  if (still) setStill(true);

  /* go to a moment, also when the film is not loaded yet */
  function jump(f, t) {
    const v = f.video, set = () => { f.resting = false; v.currentTime = Math.min(typeof t === "function" ? t(v.duration) : t, v.duration - .05); f.shows.forEach(s => s()); };
    f.back = 0; load(f); if (v.readyState) set(); else v.addEventListener("loadedmetadata", set, { once: true });
  }
  function holdable(f, host, button) {
    const face = h => { host.classList.toggle("paused", h); button.setAttribute("aria-label", h ? "Play" : "Pause"); };
    f.hold = h => { f.held = h; face(h); decide(f); }; f.refused = () => { if (!f.held) { f.asked = true; face(true); } };                    /* a phone that saves power does not start films by itself: one tap does */
    button.addEventListener("click", e => {
      e.stopPropagation(); if (still) { setStill(false); f.hold(false); } else if (f.asked) { f.asked = false; face(false); load(f); const p = f.video.play(); if (p) p.catch(() => {}); } else f.hold(!f.held);
    }); f.hold(false);
    if (button.classList.contains("hold")) host.addEventListener("click", () => button.click());
  }

  /* time line: play, position, seconds */
  function timeline(el, f) {
    el.innerHTML = `<button class="play" type="button">${icon("pause")}${icon("play")}</button><input type="range" min="0" max="1000" value="0" step="1" aria-label="Position in the film"><output></output>`;
    const [b, r, o] = el.children, v = f.video; let drag = false; holdable(f, el, b);
    const show = () => { const p = v.currentTime / (v.duration || 1); if (!drag) r.value = p * 1000; r.style.setProperty("--p", (drag ? r.value / 10 : p * 100) + "%"); const s = (v.currentTime * (f.speed || 1)).toFixed(1) + " s"; o.textContent = s; r.setAttribute("aria-valuetext", s); };
    r.addEventListener("input", () => { drag = f.drag = true; v.pause(); jump(f, d => r.value / 1000 * d); });
    r.addEventListener("change", () => { drag = f.drag = false; decide(f); });
    f.shows.push(show); show();
  }

  /* pictures from start to result: the dot passes under a picture at the moment it shows */
  function strip(el, f) {
    const items = $$("li", el), times = el.dataset.times.split(",").map(Number), r = $("input", el), v = f.video; let drag = false, now = -2, pts = [[0, 0], [1, 1]];
    const measure = () => {
      const box = el.getBoundingClientRect(), w = box.width || 1; pts = [[0, 0]];
      items.forEach((it, i) => { const b = it.getBoundingClientRect(); if (b.width) pts.push([times[i], (b.left + b.width / 2 - box.left) / w]); });
      pts.push([v.duration || times[times.length - 1] + 1.5, 1]);
    };
    const between = (x, a, b) => { let k = 1; while (k < pts.length - 1 && x > pts[k][a]) k++; const p = pts[k - 1], q = pts[k], u = Math.min(1, Math.max(0, (x - p[a]) / Math.max(1e-6, q[a] - p[a]))); return p[b] + u * (q[b] - p[b]); };
    const show = () => {
      const t = v.currentTime, p = drag ? r.value / 1000 : between(t, 0, 1); if (!drag) r.value = p * 1000; r.style.setProperty("--p", p * 100 + "%");
      let k = -1; times.forEach((x, i) => { if (t >= x - .35 && items[i].offsetWidth) k = i; }); if (k !== now) { now = k; items.forEach((it, i) => it.classList.toggle("now", i === k)); }
    };
    r.addEventListener("input", () => { drag = f.drag = true; v.pause(); jump(f, () => between(r.value / 1000, 1, 0)); }); r.addEventListener("change", () => { drag = f.drag = false; decide(f); });
    items.forEach((it, i) => it.addEventListener("click", () => jump(f, times[i])));
    measure(); v.addEventListener("loadedmetadata", measure); addEventListener("resize", measure); addEventListener("load", measure); f.shows.push(show); show();
  }

  /* four short lines, each one a part of the film */
  function chapters(el, f) {
    const b = $$("button", el), v = f.video;
    b.forEach(x => x.addEventListener("click", () => { jump(f, +x.dataset.from + .02); if (f.held) f.hold(false); }));
    f.shows.push(() => { const t = v.currentTime; b.forEach(x => { const a = +x.dataset.from, z = +x.dataset.to; x.classList.toggle("on", t >= a && t < z); x.firstElementChild.style.setProperty("--p", Math.min(1, Math.max(0, (t - a) / (z - a))) * 100 + "%"); }); });
  }

  /* one film with two halves, drawn on two surfaces: always the same moment */
  function halves(box, src) {
    const v = quiet(document.createElement("video")), c = $$("canvas", box); box.append(v);
    const draw = () => {
      if (v.readyState < 2) return; const w = v.videoWidth / 2, h = v.videoHeight;
      c.forEach((k, i) => { if (k.width !== w || k.height !== h) { k.width = w; k.height = h; } k.getContext("2d").drawImage(v, i * w, 0, w, h, 0, 0, w, h); }); box.classList.add("on");
    };
    if ("requestVideoFrameCallback" in v) { const again = () => { draw(); v.requestVideoFrameCallback(again); }; v.requestVideoFrameCallback(again); }
    else (function loop() { if (!v.paused) draw(); requestAnimationFrame(loop); })();
    v.addEventListener("seeked", draw); v.addEventListener("loadeddata", draw);
    const f = film(box, src, v); f.change = s => { box.classList.remove("on"); f.src = s; f.back = 0; v.removeAttribute("src"); load(f); }; return f;
  }

  /* plain films, with what belongs to them */
  $$(".film[data-film]").forEach(box => {
    const f = film(box, phone && box.dataset.phone || box.dataset.film), home = box.parentElement, h = $(".hold", box), st = $(".strip", home), ch = $(".chapters", home);
    if (h) holdable(f, box, h); if (st) { strip(st, f); rest(f); } if (ch) chapters(ch, f);
  });

  /* the person and the robot */
  $$("[data-pair]").forEach(box => {
    const f = halves(box, box.dataset.pair), h = $(".hold", box), st = $(".strip", box.parentElement), over = $(".over", box);
    if (h) holdable(f, box, h); if (st) { strip(st, f); rest(f); } if (over) f.shows.push(() => over.classList.toggle("on", f.video.currentTime >= +over.dataset.from));
  });

  /* the film is fetched when somebody asks for it */
  $$(".cinema").forEach(box => box.addEventListener("click", () => {
    const b = $(".start", box); if (!b) return; const v = Object.assign(document.createElement("video"), { controls: true, playsInline: true, src: MEDIA + b.dataset.filmFile }); v.setAttribute("aria-label", "The Ego-RSI film"); b.remove(); box.classList.remove("cinema"); box.append(v); v.play().catch(() => {}); v.focus();
  }));

  /* recording and simulation */
  const pair = $("#pair");
  if (pair) {
    const tabs = $$('[role="tab"]'), cap = $("figcaption", pair), sp = $(".tag.speed", pair), f = halves($(".halves", pair), tabs[0].dataset.film); f.speed = +tabs[0].dataset.speed; timeline($(".time", pair), f);
    const pick = t => {
      tabs.forEach(x => { x.setAttribute("aria-selected", x === t); x.tabIndex = x === t ? 0 : -1; }); pair.setAttribute("aria-labelledby", t.id);
      $$("img", pair).forEach(i => { i.src = MEDIA + t.dataset.film.replace(".mp4", ".jpg"); }); cap.innerHTML = t.dataset.cap; f.speed = +t.dataset.speed; sp.hidden = f.speed === 1; sp.textContent = f.speed + "x"; f.change(t.dataset.film); if (f.held) f.hold(false);
    };
    /* the slider: the line swings slowly until somebody takes it */
    const box = $(".halves", pair), edge = $(".edge", pair), line = $("input", edge), views = $$(".views button"); let mine = false, t0 = performance.now();
    const place = x => box.style.setProperty("--x", x * 100 + "%");
    views.forEach(b => b.addEventListener("click", () => { const w = b.dataset.view === "wipe"; views.forEach(x => x.setAttribute("aria-pressed", x === b)); box.classList.toggle("wipe", w); edge.hidden = !w; mine = false; t0 = performance.now(); line.value = 500; place(.5); }));
    line.addEventListener("input", () => { mine = true; place(line.value / 1000); });
    edge.addEventListener("pointerdown", e => { mine = true; const go = q => { const r = edge.getBoundingClientRect(), x = Math.min(1, Math.max(0, (q.clientX - r.left) / r.width)); line.value = x * 1000; place(x); }; go(e); const end = () => { removeEventListener("pointermove", go); removeEventListener("pointerup", end); removeEventListener("pointercancel", end); }; addEventListener("pointermove", go); addEventListener("pointerup", end); addEventListener("pointercancel", end); });
    f.shows.push(() => { if (edge.hidden || mine || still || f.held) return; const x = .5 + .3 * Math.sin((performance.now() - t0) / 1900); line.value = x * 1000; place(x); });
    tabs.forEach((t, i) => { t.addEventListener("click", () => pick(t)); t.addEventListener("keydown", e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const n = tabs[(i + d + tabs.length) % tabs.length]; n.focus(); pick(n); e.preventDefault(); } }); });
  }

  /* three runs of one agent */
  const runs = $(".runs");
  if (runs) {
    const TOTAL = 1121 / 30, rows = $$(".run", runs), right = $(".half.r", runs), name = $(".tag.sim", runs), f = halves($(".halves", runs), rows[0].dataset.film), v = f.video; let now = -1, want = null;
    v.loop = false; const fast = () => { v.defaultPlaybackRate = v.playbackRate = 2; }; fast();
    const go = (i, t) => {
      if (i !== now) { now = i; rows.forEach((r, k) => { r.classList.toggle("on", k === i); $("button", r).setAttribute("aria-pressed", k === i); }); if (f.seen || v.getAttribute("src")) f.change(rows[i].dataset.film); else f.src = rows[i].dataset.film; fast(); }
      want = t; if (v.readyState > 0) { v.currentTime = t; want = null; } decide(f);
    };
    v.addEventListener("loadedmetadata", () => { fast(); if (want !== null) { v.currentTime = want; want = null; } });
    v.addEventListener("ended", () => { const n = (now + 1) % rows.length; setTimeout(() => { if (v.ended && !f.held) go(n, +rows[n].dataset.from); }, 700); });
    f.shows.push(() => {
      const r = rows[now], t = v.currentTime, bad = !!r.dataset.bad && t >= +r.dataset.bad - .02, s = bad ? r.dataset.why : r.dataset.name; r.style.setProperty("--t", Math.min(100, t / TOTAL * 100) + "%"); right.classList.toggle("bad", bad); name.classList.toggle("bad", bad); r.classList.toggle("fell", bad);
      if (name.textContent !== s) name.textContent = s; const n = $("input", r); if (document.activeElement !== n) n.value = t;
    });
    rows.forEach((r, i) => {
      const track = $(".track", r), at = e => { const b = track.getBoundingClientRect(); return Math.min(+r.dataset.last, Math.max(0, (e.clientX - b.left) / b.width * TOTAL)); }, n = $("input", r); let down = false;
      $("button", r).addEventListener("click", () => { f.held = false; go(i, +r.dataset.from); });
      track.addEventListener("pointerdown", e => { down = true; track.setPointerCapture(e.pointerId); f.held = true; go(i, at(e)); });
      track.addEventListener("pointermove", e => { if (down) go(i, at(e)); });
      ["pointerup", "pointercancel"].forEach(x => track.addEventListener(x, () => { if (down) { down = false; f.held = false; decide(f); } }));
      n.addEventListener("input", () => { f.held = true; go(i, +n.value); }); n.addEventListener("change", () => { f.held = false; decide(f); });
    });
    go(0, +rows[0].dataset.from);
  }

  /* one world after the other, with its objects and its settings */
  const room = $(".room");
  if (room) {
    const view = $(".view", room), h = $("h4", room), inn = $(".in", room), dl = $("dl", room), when = $(".tag", view), b = $$(".pick button", room), pics = [$("img", view), view.appendChild(new Image())]; let now = 0, top = 0, free = true, seen = false;
    pics[1].className = "under"; pics[1].alt = "";
    const show = i => {
      if (i === now) return; now = i; b.forEach((x, k) => x.setAttribute("aria-pressed", k === i)); const d = b[i].dataset, o = pics[top], n = pics[1 - top];
      n.onload = () => { if (now !== i) return; top = 1 - top; n.classList.toggle("under", false); o.classList.toggle("under", true); n.alt = "A simulated world: " + d.name; o.alt = ""; h.textContent = d.name; inn.innerHTML = d.objects; dl.innerHTML = d.words; when.textContent = d.when; }; n.src = MEDIA + d.room;
    };
    b.forEach((x, i) => x.addEventListener("click", () => { free = false; show(i); }));
    new IntersectionObserver(l => { seen = l[0].isIntersecting; }, { threshold: .4 }).observe(room);
    if (hover) setInterval(() => { if (free && seen && !still && !document.hidden && !room.matches(":hover")) show((now + 1) % b.length); }, 6500);
  }

  /* the citation */
  $$(".copy").forEach(b => b.addEventListener("click", () => navigator.clipboard.writeText($("pre", b.parentElement).textContent).then(() => { b.textContent = "Copied"; setTimeout(() => { b.textContent = "Copy"; }, 1600); })));

  /* objects turn, worlds run: under the pointer, or in the middle of a phone screen */
  function touchable(list, cls, swing) {
    const middle = hover ? null : new IntersectionObserver(l => l.forEach(e => e.target.want(e.isIntersecting)), { rootMargin: "-18% -12% -18% -12%", threshold: .8 });
    list.forEach(b => {
      const box = $(".film", b); b.want = w => b.classList.toggle(cls, w); if (middle) middle.observe(b);
      if (box.dataset.later) {
        const f = film(box, box.dataset.later, null, false), v = f.video; early.add(box); near.unobserve(box); v.preload = "none";
        const stop = () => { f.wanted = false; box.classList.remove("on"); decide(f); if (!hover) { leave(f); f.back = 0; } };
        v.addEventListener("ended", stop);
        b.run = loop => { f.wanted = f.seen = true; v.loop = loop; load(f); decide(f); };
        b.want = w => { b.classList.toggle(cls, w); if (w) b.run(true); else if (swing && f.wanted) v.loop = false; else stop(); };              /* an object swings back to where it started */
        b.quiet = () => !f.wanted;
      }
      if (hover) { b.addEventListener("pointerenter", () => b.want(true)); b.addEventListener("pointerleave", () => b.want(false)); b.addEventListener("focus", () => b.want(true)); b.addEventListener("blur", () => b.want(false)); }
    });
  }
  const things = $$(".things button"); touchable(things, "turning", true); touchable($$(".worlds button"), "playing", false);
  /* now and then one of them turns by itself */
  if (hover) setInterval(() => {
    if (still || document.hidden) return; const free = things.filter(b => { const r = b.getBoundingClientRect(); return b.quiet && b.quiet() && r.top > 60 && r.bottom < innerHeight; });
    if (free.length > 3 && things.filter(b => b.quiet && !b.quiet()).length < 2) free[Math.floor(Math.random() * free.length)].run(false);
  }, 2600);

  /* bar and contents */
  const bar = $(".bar"), links = $$(".rail a"), marks = links.map(a => $(a.getAttribute("href")));
  const place = () => { bar.classList.toggle("moved", scrollY > 8); let k = 0; marks.forEach((m, i) => { if (m && m.getBoundingClientRect().top < innerHeight * .38) k = i; }); links.forEach((a, i) => { a.classList.toggle("on", i === k); if (i === k) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); }); };
  addEventListener("scroll", place, { passive: true }); addEventListener("resize", place); place();
})();
