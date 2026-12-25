(() => {
  const NS = "http://www.w3.org/2000/svg";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const rad = (deg) => (deg * Math.PI) / 180;

  function path(parent, d, attrs = {}) {
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", d);
    p.setAttribute("pathLength", 1);
    for (const k in attrs) p.setAttribute(k, attrs[k]);
    parent.appendChild(p);
    return p;
  }

  // Draws a web: straight spokes from (cx, cy) plus rings that sag toward the centre.
  function web(parent, { cx, cy, angles, radii, reach, sag = 0.86, closed = false }) {
    const at = (a, r) => [cx + Math.cos(rad(a)) * r, cy + Math.sin(rad(a)) * r];
    const f = (p) => p.map((n) => n.toFixed(1)).join(" ");
    const spokes = angles.map((a) => path(parent, `M${cx} ${cy}L${f(at(a, reach))}`));
    const rings = radii.map((r) => {
      const stops = closed ? [...angles, angles[0] + 360] : angles;
      let d = `M${f(at(stops[0], r))}`;
      for (let i = 1; i < stops.length; i++) {
        d += `Q${f(at((stops[i - 1] + stops[i]) / 2, r * sag))} ${f(at(stops[i], r))}`;
      }
      return path(parent, d);
    });
    return { spokes, rings, all: [...spokes, ...rings] };
  }

  const steps = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));

  // ---------- static artwork ----------
  const corners = {
    "top-right": { cx: 600, cy: 0, angles: [90, 104, 121, 136, 151, 167, 180] },
    "bottom-left": { cx: 0, cy: 600, angles: [-90, -74, -58, -43, -27, -13, 0] },
  };
  const heroWebs = $$(".web").map((svg) => {
    svg.setAttribute("viewBox", "0 0 600 600");
    return web(svg, { ...corners[svg.dataset.web], radii: [70, 135, 210, 295, 390, 490], reach: 580 });
  });

  const around = (n, offset = 0) => steps(n, (i) => offset + (i * 360) / n);

  const suit = $(".suit-bg");
  suit.setAttribute("viewBox", "0 0 1400 900");
  suit.setAttribute("preserveAspectRatio", "xMidYMid slice");
  web(suit, { cx: 1080, cy: 120, angles: around(26), radii: steps(15, (i) => 60 + i * 55 + i * i * 3.5), reach: 1700, sag: 0.93, closed: true });

  const panels = $$(".panel").map((el) => {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "web-corner");
    svg.setAttribute("viewBox", "0 0 240 240");
    svg.setAttribute("aria-hidden", "true");
    el.prepend(svg);
    return { el, web: web(svg, { cx: 240, cy: 0, angles: [90, 108, 126, 144, 162, 180], radii: [40, 78, 120, 166, 212], reach: 238 }) };
  });

  // Comic shading: a lit band on edges facing the light (top left) and a ragged
  // shadow on the edges facing away. Drawn at real size so the ink never stretches.
  const LIGHT = [-0.62, -0.78];
  const wobble = (seed) => (t) =>
    0.5 + 0.24 * Math.sin(t * 0.031 + seed) + 0.17 * Math.sin(t * 0.083 + seed * 2.3) + 0.09 * Math.sin(t * 0.19 + seed * 4.1);
  const corner = (token, size) =>
    [...token.matchAll(/([+-]?)\s*([\d.]+)(px|%)/g)].reduce((sum, [, sign, n, unit]) => sum + (sign === "-" ? -1 : 1) * (unit === "%" ? (n / 100) * size : +n), 0);
  function shade(el, seed, [lit, dark]) {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "shade");
    svg.setAttribute("aria-hidden", "true");
    el.prepend(svg);
    const draw = () => {
      const w = svg.clientWidth;
      const h = svg.clientHeight;
      if (!w || !h) return;
      const cut = getComputedStyle(svg).clipPath;
      const pts = cut.startsWith("polygon")
        ? cut.slice(8, -1).split(/,(?![^(]*\))/).map((pair) => {
            const [x, y] = pair.trim().match(/calc\([^)]*\)|\S+/g);
            return [corner(x, w), corner(y, h)];
          })
        : [[0, 0], [w, 0], [w, h], [0, h]];
      const bands = { hi: "", lo: "" };
      pts.forEach(([x1, y1], i) => {
        const [x2, y2] = pts[(i + 1) % pts.length];
        const len = Math.hypot(x2 - x1, y2 - y1);
        if (len < 1) return;
        const ux = (x2 - x1) / len;
        const uy = (y2 - y1) / len;
        const facing = uy * LIGHT[0] - ux * LIGHT[1];
        const depth = facing > 0 ? lit : dark;
        const noise = wobble(seed + i * 1.7);
        const n = Math.max(6, Math.round(len / 7));
        let d = `M${x1} ${y1}L${x2} ${y2}`;
        for (let k = n; k >= 0; k--) {
          const t = (k / n) * len;
          const in_ = depth * (0.35 + 0.9 * noise(t));
          d += `L${(x1 + ux * t - uy * in_).toFixed(1)} ${(y1 + uy * t + ux * in_).toFixed(1)}`;
        }
        bands[facing > 0 ? "hi" : "lo"] += `${d}Z`;
      });
      svg.innerHTML = `<path class="hi" d="${bands.hi}"/><path class="lo" d="${bands.lo}"/>`;
    };
    draw();
    new ResizeObserver(draw).observe(svg);
  }
  $$(".panel").forEach((el, i) => shade(el, i * 2.1, [11, 24]));
  $$(".night, .bio").forEach((el, i) => shade(el, 5 + i, [10, 15]));
  $$(".btn, .caption, .terminal-bar").forEach((el, i) => shade(el, 9 + i * 1.3, [4, 7]));
  shade($("#skills"), 3, [26, 60]);

  // skyline
  (() => {
    const svg = $(".skyline");
    svg.setAttribute("viewBox", "0 0 1200 240");
    const h = [120, 175, 90, 210, 140, 100, 185, 130, 225, 95, 160, 115, 200, 145, 105, 180];
    let far = "", near = "", lights = "", farDark = "", nearLit = "";
    h.forEach((v, i) => {
      const x = i * 75;
      const n = h[(i * 5 + 3) % h.length] * 0.62;
      far += `M${x} 240V${240 - v}H${x + 60}V240Z`;
      farDark += `M${x + 40 + (i % 3) * 4} 240V${240 - v}H${x + 60}V240Z`;
      nearLit += `M${x + 18} 240V${240 - n}H${x + 80}v5H${x + 24}V240Z`;
      near += `M${x + 18} 240V${240 - n}H${x + 80}V240Z`;
      for (let y = 240 - n + 14; y < 225; y += 22) {
        for (let c = 0; c < 3; c++) {
          if ((i * 7 + c * 3 + Math.round(y)) % 4 === 0) lights += `M${x + 28 + c * 16} ${y}h7v10h-7Z`;
        }
      }
    });
    path(svg, far, { fill: "#143aa6" });
    path(svg, farDark, { fill: "#11247a" });
    path(svg, near, { fill: "#14102e" });
    path(svg, nearLit, { fill: "#3b3280" });
    path(svg, lights, { fill: "#ffc91f" });
  })();

  // Swinging hero. The rope hangs from 0,0; the image is turned so its own bit of rope lines up.
  const swing = $(".swing");
  const narrow = matchMedia("(max-width: 900px)");
  const frameSwing = () => {
    swing.setAttribute("viewBox", narrow.matches ? "720 -60 440 500" : "400 -30 830 470");
    swing.setAttribute("preserveAspectRatio", "xMidYMid slice");
  };
  frameSwing();
  narrow.addEventListener("change", frameSwing);
  // arcs around the rope's anchor, trailing behind him as he swings
  const speedLines = [[372, 14, 30], [420, 17, 31], [470, 15, 31], [520, 16, 30], [566, 13, 29], [612, 11, 24]]
    .map(([r, a, b]) => {
      const p = (deg) => `${(-Math.sin(rad(deg)) * r).toFixed(1)} ${(Math.cos(rad(deg)) * r).toFixed(1)}`;
      return `<path d="M${p(a)}A${r} ${r} 0 0 1 ${p(b)}"/>`;
    })
    .join("");
  swing.innerHTML = `
    <circle cx="950" cy="225" r="140" fill="#ffc91f"/>
    <path fill="#e2920e" d="M1040 118A140 140 0 1 1 836 306Q880 338 950 330Q1010 322 1040 268Q1072 200 1040 118Z"/>
    <path fill="#ffe578" d="M822 200A132 132 0 0 1 930 95Q876 126 858 156T822 200Z"/>
    <circle cx="950" cy="225" r="140" fill="none" stroke="#14102e" stroke-width="5"/>
    <g class="swinger" transform="translate(860 -260)"><g class="pendulum">
      <g class="speed">${speedLines}</g>
      <path d="M0 -200V322" stroke="#02051f" stroke-width="5.6"/>
      <path d="M0 -200V323" stroke="#fcf5ec" stroke-width="3.4"/>
      <g transform="translate(0 320)"><g class="dangler">
        <image href="images/hero/swing.webp" width="1122" height="1402" transform="rotate(-8) scale(0.25) translate(-469 0)"/>
      </g></g>
    </g></g>`;

  // web strand under the Projects heading
  const strand = $(".strand");
  const strandPath = $("path", strand);
  const pull = { x: 0.5, y: 62 };
  const drawStrand = () => {
    const w = strand.clientWidth;
    strandPath.setAttribute("d", `M-400 20L0 30Q${pull.x * w} ${pull.y} ${w} 30L${w + 400} 20`);
  };
  drawStrand();
  addEventListener("resize", drawStrand);

  // ---------- motion ----------
  if (!window.gsap || !window.ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);

  gsap.matchMedia().add("(prefers-reduced-motion: no-preference)", (ctx) => {
    const off = [];
    const on = (el, type, fn) => {
      el.addEventListener(type, fn);
      off.push(() => el.removeEventListener(type, fn));
    };
    const undrawn = { strokeDasharray: 1, strokeDashoffset: 1 };
    const drawn = { strokeDashoffset: 0 };

    // page load: webs shoot out, the bust swings up, the name lands
    const intro = gsap.timeline();
    heroWebs.forEach((w, i) => {
      intro
        .fromTo(w.spokes, undrawn, { ...drawn, duration: 0.45, stagger: 0.03, ease: "power3.out" }, i * 0.15)
        .fromTo(w.rings, undrawn, { ...drawn, duration: 0.5, stagger: 0.06, ease: "power2.inOut" }, 0.3 + i * 0.15);
    });
    intro
      .from(".bust", { yPercent: 110, rotation: 8, transformOrigin: "50% 100%", duration: 0.9, ease: "back.out(1.3)" }, 0.35)
      .from("h1 span", { scale: 1.7, opacity: 0, transformOrigin: "0% 50%", duration: 0.35, stagger: 0.12, ease: "power4.in" }, 0.3)
      .from(".bio, .actions", { opacity: 0, duration: 0.4, stagger: 0.1 }, 0.85);

    // eyes follow the pointer, and he leans a little with them
    const eyes = $$(".eye");
    const move = {
      lean: gsap.quickTo(".bust", "x", { duration: 0.7, ease: "power3" }),
      ex: gsap.quickTo("#eyes", "x", { duration: 0.3, ease: "power3" }),
      ey: gsap.quickTo("#eyes", "y", { duration: 0.3, ease: "power3" }),
    };
    on(window, "pointermove", (e) => {
      if (scrollY > innerHeight) return;
      const b = $(".bust").getBoundingClientRect();
      const dx = gsap.utils.clamp(-1, 1, (e.clientX - (b.left + b.width / 2)) / (innerWidth / 2));
      const dy = gsap.utils.clamp(-1, 1, (e.clientY - (b.top + b.height * 0.17)) / (innerHeight / 2));
      move.lean(dx * 8);
      move.ex(dx * 11);
      move.ey(dy * 13);
    });
    const wave = () =>
      gsap.fromTo("#hand", { rotation: 0 }, {
        keyframes: { rotation: [0, -13, 9, -13, 9, 0] },
        duration: 1.5, ease: "sine.inOut", svgOrigin: "203 752", overwrite: true,
      });
    const bubble = gsap.timeline({ paused: true })
      .fromTo(".bubble", { scale: 0, rotation: -14, svgOrigin: "404 322" }, { scale: 1, rotation: 0, duration: 0.45, ease: "back.out(1.8)" })
      .to(".bubble", { scale: 0, duration: 0.25, ease: "back.in(1.6)" }, "+=6");
    gsap.set(".bubble", { scale: 0, svgOrigin: "404 322" });
    const greet = () => {
      wave();
      bubble.restart();
    };
    intro.add(greet, 1.2);
    on($(".bust"), "click", greet);

    // the badge spins up and lights when he fires a web
    const power = () => {
      gsap.fromTo(".swirl", { rotation: 0 }, { rotation: 720, svgOrigin: "0 0", duration: 1.1, ease: "power3.out", overwrite: true });
      gsap.fromTo(".glow", { attr: { r: 74 }, opacity: 1 }, { attr: { r: 128 }, opacity: 0, duration: 0.8, ease: "power2.out", overwrite: true });
    };

    const squint = (amount = 0.45, hold = 0.12) =>
      gsap.timeline({ defaults: { transformOrigin: "50% 60%", overwrite: "auto" } })
        .to(eyes, { scaleY: amount, duration: 0.09 })
        .to(eyes, { scaleY: 1, duration: 0.25, ease: "back.out(2)" }, `+=${hold}`);
    const blink = gsap.delayedCall(4, function again() {
      if (scrollY < innerHeight) squint(0.12, 0.03);
      blink.restart(true);
    });

    // click empty space to shoot a web
    const shots = $(".shots");
    const burst = `M${steps(22, (i) => {
      const k = i % 2 ? 0.7 : 1 + (i % 4) * 0.06;
      const a = rad((i * 360) / 22);
      return `${(Math.cos(a) * 104 * k).toFixed(1)} ${(Math.sin(a) * 52 * k).toFixed(1)}`;
    }).join("L")}Z`;
    // comic lettering beside the splat, kept inside the page edges
    function thwip(parent, x, y) {
      const spot = document.createElementNS(NS, "g");
      const w = document.documentElement.clientWidth;
      const tx = gsap.utils.clamp(125, Math.max(125, w - 125), x + (x > w - 230 ? -120 : 120));
      spot.setAttribute("transform", `translate(${tx} ${y < 130 ? y + 70 : y - 62})`);
      spot.innerHTML = `<g class="thwip"><path d="${burst}"/><text y="12">THWIP!</text></g>`;
      parent.appendChild(spot);
      gsap.set(spot.firstChild, { svgOrigin: "0 0" });
      return spot.firstChild;
    }
    on(document, "click", (e) => {
      if (e.target.closest("a, button, .terminal, .bust") || String(getSelection())) return;
      const x = e.pageX;
      const y = e.pageY;
      const g = document.createElementNS(NS, "g");
      g.setAttribute("stroke", "#fff");
      g.setAttribute("stroke-width", 3);
      shots.appendChild(g);
      while (shots.children.length > 6) shots.firstChild.remove();
      // the web comes from his raised hand, or from the screen edge once he is out of view
      const palm = $(".bust").getBoundingClientRect();
      const handX = palm.left + palm.width * 0.2;
      const handY = palm.top + palm.height * 0.42;
      const inView = handY > 0 && handY < innerHeight;
      const fromX = inView ? handX : x < innerWidth / 2 ? innerWidth : 0;
      const fromY = scrollY + (inView ? handY : innerHeight);
      const line = path(g, `M${fromX} ${fromY}Q${(fromX + x) / 2} ${(fromY + y) / 2 + 40} ${x} ${y}`);
      const turn = Math.random() * 40;
      const splat = web(g, { cx: x, cy: y, angles: steps(9, (i) => turn + i * 40 + Math.random() * 14), radii: [16, 32, 50], reach: 66, sag: 0.78, closed: true });
      const word = thwip(g, x, y);
      squint();
      power();
      gsap.timeline({ onComplete: () => g.remove() })
        .fromTo(line, undrawn, { ...drawn, duration: 0.18, ease: "none" })
        .fromTo(splat.all, undrawn, { ...drawn, duration: 0.22, ease: "power3.out" })
        .fromTo(word, { scale: 0, rotation: 25 }, { scale: 1, rotation: -8, duration: 0.3, ease: "back.out(2.4)" }, 0.18)
        .to(line, { strokeDashoffset: -1, duration: 0.3, ease: "power2.in" }, "+=0.15")
        .to(g, { opacity: 0, duration: 0.6 }, "+=1.6");
    });

    // terminal types itself out
    const term = gsap.timeline({ scrollTrigger: { trigger: ".terminal", start: "top 70%", once: true } });
    $$(".cmd").forEach((cmd) => {
      const typed = $(".typed", cmd);
      term
        .from(typed, { clipPath: "inset(0 100% 0 0)", duration: 0.35, ease: `steps(${typed.textContent.length})` })
        .from(cmd.nextElementSibling.children, { opacity: 0, duration: 0.01, stagger: 0.03 });
    });

    // pluckable strand
    on(strand, "pointermove", (e) => {
      const r = strand.getBoundingClientRect();
      gsap.killTweensOf(pull);
      pull.x = (e.clientX - r.left) / r.width;
      pull.y = (e.clientY - r.top) * 2 - 30;
      drawStrand();
    });
    on(strand, "pointerleave", () =>
      gsap.to(pull, { x: 0.5, y: 62, duration: 1.4, ease: "elastic.out(1.2, 0.18)", onUpdate: drawStrand }),
    );

    // panels slap onto the page; hovering re-spins the web in the corner
    gsap.set(".panel, .cell", { opacity: 0 });
    ScrollTrigger.batch(".panel, .cell", {
      start: "top 88%",
      once: true,
      onEnter: (els) =>
        gsap.fromTo(els,
          { opacity: 0, scale: 1.12, rotation: (i) => (i % 2 ? 3 : -3) },
          { opacity: 1, scale: 1, rotation: 0, duration: 0.38, stagger: 0.09, ease: "power3.in", clearProps: "transform" }),
    });
    panels.forEach(({ el, web: w }) => {
      const spin = () =>
        gsap.timeline({ defaults: { overwrite: true } })
          .fromTo(w.spokes, undrawn, { ...drawn, duration: 0.3, stagger: 0.03 })
          .fromTo(w.rings, undrawn, { ...drawn, duration: 0.35, stagger: 0.05 }, 0.12);
      on(el, "pointerenter", spin);
    });

    // swing across the skyline with the scroll
    gsap.timeline({
      defaults: { ease: "sine.inOut", duration: 1 },
      scrollTrigger: {
        trigger: ".night", start: "top 85%", end: "bottom 85%", scrub: 0.8,
        onUpdate: (self) => {
          gsap.set(".speed", { scaleX: self.direction, svgOrigin: "0 0" });
          gsap.timeline({ defaults: { overwrite: true } })
            .to(".speed", { opacity: Math.min(0.9, Math.abs(self.getVelocity()) / 900), duration: 0.1 })
            .to(".speed", { opacity: 0, duration: 0.6, overwrite: false }, "+=0.15");
        },
      },
    })
      .fromTo(".swinger", { x: 500, y: -260 }, { x: 870, y: -260 }, 0)
      .fromTo(".pendulum", { rotation: 30, svgOrigin: "0 0" }, { rotation: -6, svgOrigin: "0 0" }, 0);
    gsap.fromTo(".dangler", { rotation: -3 }, { rotation: 3, svgOrigin: "0 0", duration: 1.6, ease: "sine.inOut", yoyo: true, repeat: -1 });

    // spider descends with the scroll
    gsap.fromTo(".dropper", { y: 40 }, {
      y: () => innerHeight - 60,
      ease: "none",
      scrollTrigger: { start: 0, end: "max", scrub: 0.4, invalidateOnRefresh: true },
    });

    document.fonts?.ready.then(() => ScrollTrigger.refresh());

    return () => {
      off.forEach((fn) => fn());
      blink.kill();
      shots.replaceChildren();
    };
  });
})();
