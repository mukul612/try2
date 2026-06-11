/* =====================================================
   BLOOM MMA & FITNESS — interaction layer
   No frameworks. Single file.
===================================================== */

(() => {
  const $  = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Flag JS availability so CSS can safely hide .reveal elements */
  document.documentElement.classList.add('js');

  /* ---------- Cage-door intro ---------- */
  const intro = $('#intro');
  if (intro) {
    if (reducedMotion || sessionStorage.getItem('bloomIntroSeen')) {
      intro.classList.add('intro-done');
    } else {
      sessionStorage.setItem('bloomIntroSeen', '1');
      setTimeout(() => intro.classList.add('intro-open'), 1100);
      setTimeout(() => intro.classList.add('intro-done'), 2100);
    }
  }

  /* ---------- Cursor ember ---------- */
  const glow = $('#cursorGlow');
  if (glow && window.matchMedia('(hover: hover)').matches && !reducedMotion) {
    let tx = innerWidth / 2, ty = innerHeight / 2, cx = tx, cy = ty;
    document.addEventListener('mousemove', (e) => { tx = e.clientX; ty = e.clientY; });
    const tick = () => {
      cx += (tx - cx) * 0.16;
      cy += (ty - cy) * 0.16;
      glow.style.left = cx + 'px';
      glow.style.top = cy + 'px';
      requestAnimationFrame(tick);
    };
    tick();
  }

  /* ---------- Sticky nav ---------- */
  const nav = $('#nav');
  const onScroll = () => nav && nav.classList.toggle('scrolled', window.scrollY > 30);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- Mobile menu ---------- */
  const toggle = $('#navToggle');
  if (toggle) {
    toggle.addEventListener('click', () => {
      const open = document.body.classList.toggle('nav-open');
      toggle.setAttribute('aria-expanded', String(open));
    });
    $$('#navLinks a').forEach(a => a.addEventListener('click', () => {
      document.body.classList.remove('nav-open');
      toggle.setAttribute('aria-expanded', 'false');
    }));
  }

  /* ---------- Active nav link ---------- */
  const navAnchors = $$('.nav-links a:not(.btn)');
  const sections = navAnchors
    .map(a => $(a.getAttribute('href')))
    .filter(Boolean);
  if ('IntersectionObserver' in window && sections.length) {
    const spy = new IntersectionObserver((entries) => {
      entries.forEach(en => {
        if (!en.isIntersecting) return;
        navAnchors.forEach(a =>
          a.classList.toggle('active', a.getAttribute('href') === '#' + en.target.id));
      });
    }, { rootMargin: '-40% 0px -55% 0px' });
    sections.forEach(s => spy.observe(s));
  }

  /* ---------- Strike-in reveals ---------- */
  const revealables = $$('.reveal, .reveal-group');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach(en => {
        if (!en.isIntersecting) return;
        en.target.classList.add('in');
        io.unobserve(en.target);
      });
    }, { threshold: 0.18, rootMargin: '0px 0px -40px 0px' });
    revealables.forEach(el => io.observe(el));
  } else {
    revealables.forEach(el => el.classList.add('in'));
  }

  /* ---------- Scorecard counters ---------- */
  const counters = $$('[data-count]');
  const runCounter = (el) => {
    const target = parseInt(el.dataset.count, 10);
    const suffix = el.dataset.suffix || '';
    const plain = el.hasAttribute('data-plain'); // years: no thousands separator
    const dur = 1400;
    const t0 = performance.now();
    const step = (t) => {
      const p = Math.min((t - t0) / dur, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      const val = Math.round(target * eased);
      el.textContent = (plain ? String(val) : val.toLocaleString('en-US')) + suffix;
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  if ('IntersectionObserver' in window) {
    const co = new IntersectionObserver((entries) => {
      entries.forEach(en => {
        if (!en.isIntersecting) return;
        runCounter(en.target);
        co.unobserve(en.target);
      });
    }, { threshold: 0.6 });
    counters.forEach(c => co.observe(c));
  } else {
    counters.forEach(c => { c.textContent = c.dataset.count + (c.dataset.suffix || ''); });
  }

  /* ---------- Card tilt ---------- */
  if (window.matchMedia('(hover: hover)').matches && !reducedMotion) {
    $$('.tilt').forEach(card => {
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        const rx = ((e.clientY - r.top) / r.height - 0.5) * -7;
        const ry = ((e.clientX - r.left) / r.width - 0.5) * 7;
        card.style.transform = `perspective(800px) rotateX(${rx}deg) rotateY(${ry}deg)`;
      });
      card.addEventListener('pointerleave', () => { card.style.transform = ''; });
    });
  }

  /* ---------- Weekly fight card (schedule tabs) ---------- */
  const tabs = $$('.sched-tab');
  const panels = $$('.sched-panel');
  const selectDay = (day) => {
    tabs.forEach(t => {
      const on = t.dataset.day === String(day);
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', String(on));
    });
    panels.forEach(p => p.classList.toggle('active', p.dataset.panel === String(day)));
  };
  if (tabs.length) {
    tabs.forEach(t => t.addEventListener('click', () => selectDay(t.dataset.day)));
    selectDay(new Date().getDay()); // open on today's card
  }

  /* ---------- Round timer ---------- */
  const timerEl = $('#timerScreen');
  if (timerEl) {
    const display = $('#tDisplay');
    const phaseEl = $('#tPhase');
    const roundEl = $('#tRound');
    const ring = $('#tRing');
    const btnStart = $('#tStart');
    const btnReset = $('#tReset');
    const selRounds = $('#selRounds');
    const selRound = $('#selRound');
    const selRest = $('#selRest');

    let state = 'idle';          // idle | work | rest | paused | done
    let pausedFrom = null;       // phase we paused out of
    let round = 1;
    let remaining = 300;         // seconds
    let phaseTotal = 300;
    let interval = null;

    /* Fight bell via Web Audio (created on first user gesture) */
    let actx = null;
    const bell = (times = 1, gap = 0.28) => {
      try {
        actx = actx || new (window.AudioContext || window.webkitAudioContext)();
        if (actx.state === 'suspended') actx.resume();
        for (let i = 0; i < times; i++) {
          const t = actx.currentTime + i * gap;
          [1318, 659].forEach((freq, n) => {
            const osc = actx.createOscillator();
            const g = actx.createGain();
            osc.type = 'triangle';
            osc.frequency.value = freq;
            g.gain.setValueAtTime(n === 0 ? 0.22 : 0.1, t);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
            osc.connect(g).connect(actx.destination);
            osc.start(t);
            osc.stop(t + 0.55);
          });
        }
      } catch (e) { /* no audio? train in silence */ }
      timerEl.classList.remove('bell-flash');
      void timerEl.offsetWidth; // restart the flash animation
      timerEl.classList.add('bell-flash');
    };

    const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    const totalRounds = () => parseInt(selRounds.value, 10);

    const paint = () => {
      display.textContent = fmt(Math.max(remaining, 0));
      roundEl.textContent = `RD ${round} / ${totalRounds()}`;
      const progress = phaseTotal ? (remaining / phaseTotal) * 100 : 0;
      ring.style.strokeDashoffset = String(100 - progress);
      timerEl.classList.toggle('phase-rest', state === 'rest' || pausedFrom === 'rest');
      timerEl.classList.toggle('done', state === 'done');
      if (state === 'idle') phaseEl.textContent = 'READY';
      else if (state === 'paused') phaseEl.textContent = 'PAUSED';
      else if (state === 'work') phaseEl.textContent = 'FIGHT';
      else if (state === 'rest') phaseEl.textContent = 'BREATHE';
      else if (state === 'done') phaseEl.textContent = 'AND STILL…';
      btnStart.querySelector('span').textContent =
        state === 'work' || state === 'rest' ? 'Pause' :
        state === 'paused' ? 'Resume' :
        state === 'done' ? 'Run It Back' : 'Start';
    };

    const stopTicking = () => { clearInterval(interval); interval = null; };

    const tickEverySecond = () => {
      stopTicking();
      interval = setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) nextPhase();
        paint();
      }, 1000);
    };

    const startPhase = (phase) => {
      state = phase;
      pausedFrom = null;
      phaseTotal = phase === 'work' ? parseInt(selRound.value, 10) : parseInt(selRest.value, 10);
      remaining = phaseTotal;
      bell(phase === 'work' ? 1 : 1);
      tickEverySecond();
      paint();
    };

    const nextPhase = () => {
      if (state === 'work') {
        if (round >= totalRounds()) {
          state = 'done';
          stopTicking();
          remaining = 0;
          bell(3);
          paint();
          return;
        }
        startPhase('rest');
      } else if (state === 'rest') {
        round += 1;
        startPhase('work');
      }
    };

    const reset = () => {
      stopTicking();
      state = 'idle';
      pausedFrom = null;
      round = 1;
      phaseTotal = parseInt(selRound.value, 10);
      remaining = phaseTotal;
      paint();
    };

    btnStart.addEventListener('click', () => {
      if (state === 'idle') { startPhase('work'); }
      else if (state === 'work' || state === 'rest') {
        pausedFrom = state;
        state = 'paused';
        stopTicking();
        paint();
      } else if (state === 'paused') {
        state = pausedFrom;
        pausedFrom = null;
        tickEverySecond();
        paint();
      } else if (state === 'done') {
        reset();
        startPhase('work');
      }
    });
    btnReset.addEventListener('click', reset);
    [selRounds, selRound, selRest].forEach(sel =>
      sel.addEventListener('change', () => { if (state === 'idle' || state === 'done') reset(); }));

    reset();
  }

  /* ---------- Contact form (mailto handoff — static site, no backend) ---------- */
  const form = $('#contactForm');
  const status = $('#formStatus');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const data = new FormData(form);
      const name = (data.get('name') || '').toString().trim();
      const email = (data.get('email') || '').toString().trim();
      if (!name || !email) {
        status.textContent = 'Name and email are required — then you\'re in.';
        return;
      }
      const subject = `Free class request — ${name}`;
      const body = [
        `Name: ${name}`,
        `Phone: ${data.get('phone') || '—'}`,
        `Email: ${email}`,
        `Discipline: ${data.get('discipline') || '—'}`,
        '',
        (data.get('message') || '').toString()
      ].join('\n');
      window.location.href =
        `mailto:bloommma313@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      status.textContent = 'Opening your email app… or just call/text (313) 989-9222. See you on the mats. 🥊';
      form.reset();
    });
  }

  /* ---------- Footer year ---------- */
  const year = $('#year');
  if (year) year.textContent = new Date().getFullYear();
})();
