// ============================================================
//  INTRO ANIMATION + CHAKRA PARTICLES (Naruto Uzumaki themed)
//  Spinning naruto.png centerpiece -> flies to hero location
// ============================================================
(() => {
  const PALETTE = ["#a599e9", "#ff628c", "#ff9d76", "#7d6ff2", "#ffffff"];
  const prefersReduced = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  // ---- Build overlay DOM (no HTML edits needed) ----
  const overlay = document.createElement("div");
  overlay.id = "intro-overlay";
  overlay.innerHTML = `
    <canvas id="intro-canvas"></canvas>
    <img id="intro-logo" src="images/naruto.png" alt="" />
    <div id="intro-name">Haitham Hani Amireh</div>
  `;
  document.body.appendChild(overlay);

  // ---- Canvas particle system (intro only) ----
  // followEl: element the swirl centers on, so particles orbit the logo
  // even while it moves.
  function makeField(canvas, opts) {
    const ctx = canvas.getContext("2d");
    let w, h, dpr, particles, raf;

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.width = window.innerWidth * dpr;
      h = canvas.height = window.innerHeight * dpr;
      canvas.style.width = window.innerWidth + "px";
      canvas.style.height = window.innerHeight + "px";
    }
    resize();
    window.addEventListener("resize", resize);

    function center() {
      if (opts.followEl) {
        const r = opts.followEl.getBoundingClientRect();
        return {
          x: (r.left + r.width / 2) * dpr,
          y: (r.top + r.height / 2) * dpr,
        };
      }
      return { x: w / 2, y: h / 2 };
    }

    function spawn() {
      const c = center();
      const angle = Math.random() * Math.PI * 2;
      const base = Math.min(w, h) * 0.18;
      const radius = base * (0.6 + Math.random() * 0.9);
      return {
        homeAngle: angle,
        baseRadius: radius,
        x: c.x + Math.cos(angle) * radius,
        y: c.y + Math.sin(angle) * radius,
        size: (1 + Math.random() * 2.5) * dpr,
        color: PALETTE[(Math.random() * PALETTE.length) | 0],
        speed: 0.012 + Math.random() * 0.022,
        wobble: Math.random() * Math.PI * 2,
      };
    }

    particles = Array.from({ length: opts.count }, spawn);

    function frame() {
      ctx.clearRect(0, 0, w, h);
      const c = center();

      for (const p of particles) {
        p.homeAngle += p.speed;
        p.wobble += 0.03;
        const r = p.baseRadius + Math.sin(p.wobble) * 8 * dpr;
        p.x = c.x + Math.cos(p.homeAngle) * r;
        p.y = c.y + Math.sin(p.homeAngle) * r;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = 0.85;
        ctx.shadowBlur = 8 * dpr;
        ctx.shadowColor = p.color;
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);

    return {
      stop() {
        cancelAnimationFrame(raf);
        window.removeEventListener("resize", resize);
      },
    };
  }

  // ---- Intro sequence ----
  function runIntro() {
    const heroImg = document.querySelector("#hero .hero-content img");
    const introLogo = document.getElementById("intro-logo");

    if (prefersReduced || !heroImg) {
      overlay.remove();
      startTerminalAura();
      return;
    }

    document.body.style.overflow = "hidden";
    window.scrollTo(0, 0); // ensure hero is where we think it is
    heroImg.style.visibility = "hidden"; // hide real one until handoff

    const orbit = makeField(document.getElementById("intro-canvas"), {
      count: 80,
      followEl: introLogo,
    });

    // continuous spin (matches the site's 5s hero spin, no jump on handoff)
    const spin = gsap.to(introLogo, {
      rotate: 360,
      duration: 5,
      ease: "none",
      repeat: -1,
      transformOrigin: "center",
    });

    // Precompute the flight target so the move is one smooth tween
    const from = () => introLogo.getBoundingClientRect();
    const target = () => heroImg.getBoundingClientRect();

    const tl = gsap.timeline({
      defaults: { ease: "power3.inOut" },
      onComplete: () => {
        orbit.stop();
        spin.kill();
        overlay.remove();
        heroImg.style.visibility = "";
        document.body.style.overflow = "";
        startTerminalAura();
      },
    });

    tl
      // pop in
      .fromTo(
        introLogo,
        { opacity: 0, scale: 0.5 },
        { opacity: 1, scale: 1, duration: 0.45, ease: "back.out(1.6)" },
        0,
      )
      .fromTo(
        "#intro-name",
        { opacity: 0, y: 20 },
        { opacity: 1, y: 0, duration: 0.45, ease: "power2.out" },
        0.25,
      )
      // brief beat so the orbit registers
      .to({}, { duration: 0.45 })
      // fade particles + name, then glide the logo to its hero slot together
      .to("#intro-canvas", { opacity: 0, duration: 0.6 }, "beat")
      .to("#intro-name", { opacity: 0, duration: 0.4 }, "beat")
      .add(() => {
        const f = from();
        const t = target();
        const dx = t.left + t.width / 2 - (f.left + f.width / 2);
        const dy = t.top + t.height / 2 - (f.top + f.height / 2);
        const scale = t.width / f.width;
        gsap.to(introLogo, {
          x: `+=${dx}`,
          y: `+=${dy}`,
          scale,
          duration: 0.85,
          ease: "power3.inOut",
        });
      }, "beat")
      // fade the dark backdrop away as the logo settles, revealing the site
      .to(
        "#intro-overlay",
        { backgroundColor: "rgba(20,20,43,0)", duration: 0.7 },
        "beat+=0.15",
      )
      .to("#intro-overlay", { opacity: 0, duration: 0.35 }, ">-0.15");
  }

  // ============================================================
  //  TERMINAL AURA: minimal drifting particles contained in the terminal
  // ============================================================
  function startTerminalAura() {
    if (prefersReduced) return;
    const terminal = document.getElementById("interactive-terminal");
    if (!terminal) return;

    // canvas lives INSIDE the terminal, clipped to its bounds
    const canvas = document.createElement("canvas");
    canvas.id = "terminal-aura";
    terminal.insertBefore(canvas, terminal.firstChild);

    const ctx = canvas.getContext("2d");
    let w, h, dpr;
    const COUNT = 22; // visible but restrained

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = terminal.clientWidth;
      const ch = terminal.clientHeight;
      w = canvas.width = cw * dpr;
      h = canvas.height = ch * dpr;
      canvas.style.width = cw + "px";
      canvas.style.height = ch + "px";
    }
    resize();
    window.addEventListener("resize", resize);

    const particles = Array.from({ length: COUNT }, () => ({
      x: Math.random(),
      y: Math.random(),
      size: (1.5 + Math.random() * 3) * dpr,
      color: Math.random() > 0.5 ? "#a599e9" : "#ff628c",
      vx: (Math.random() - 0.5) * 0.0009,
      vy: (Math.random() - 0.5) * 0.0009,
      phase: Math.random() * Math.PI * 2,
    }));

    function frame() {
      ctx.clearRect(0, 0, w, h);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0 || p.x > 1) p.vx *= -1;
        if (p.y < 0 || p.y > 1) p.vy *= -1;
        p.phase += 0.02;
        const alpha = 0.45 + Math.sin(p.phase) * 0.3; // gentle twinkle
        ctx.beginPath();
        ctx.arc(p.x * w, p.y * h, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.shadowBlur = 10 * dpr;
        ctx.shadowColor = p.color;
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", runIntro);
  } else {
    runIntro();
  }
})();
