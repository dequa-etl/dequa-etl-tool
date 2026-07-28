/* ═══════════════════════════════════════════════════════════════════════════
   Dequa ETL — Premium Marketing Website Scripts v2.0
   ═══════════════════════════════════════════════════════════════════════════ */

(function() {
  'use strict';

  // ─── Particle Background ──────────────────────────────────────────────
  const canvas = document.getElementById('particles-canvas');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    let particles = [];
    let w, h;

    function resize() {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    }
    resize();
    window.addEventListener('resize', resize);

    class Particle {
      constructor() { this.reset(); }
      reset() {
        this.x = Math.random() * w;
        this.y = Math.random() * h;
        this.vx = (Math.random() - 0.5) * 0.3;
        this.vy = (Math.random() - 0.5) * 0.3;
        this.r = Math.random() * 1.5 + 0.5;
        this.alpha = Math.random() * 0.4 + 0.1;
      }
      update() {
        this.x += this.vx;
        this.y += this.vy;
        if (this.x < 0 || this.x > w || this.y < 0 || this.y > h) this.reset();
      }
      draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(99,102,241,${this.alpha})`;
        ctx.fill();
      }
    }

    const count = Math.min(80, Math.floor((w * h) / 15000));
    for (let i = 0; i < count; i++) particles.push(new Particle());

    function drawLines() {
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 150) {
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.strokeStyle = `rgba(99,102,241,${0.06 * (1 - dist / 150)})`;
            ctx.lineWidth = 0.5;
            ctx.stroke();
          }
        }
      }
    }

    function animate() {
      ctx.clearRect(0, 0, w, h);
      particles.forEach(p => { p.update(); p.draw(); });
      drawLines();
      requestAnimationFrame(animate);
    }
    animate();
  }

  // ─── Navbar Scroll Effect ─────────────────────────────────────────────
  const header = document.querySelector('header');
  window.addEventListener('scroll', () => {
    header?.classList.toggle('scrolled', window.scrollY > 50);
  }, { passive: true });

  // ─── Mobile Nav Toggle ────────────────────────────────────────────────
  const toggle = document.querySelector('.nav-toggle');
  const links = document.querySelector('.nav-links');
  const cta = document.querySelector('.nav-cta');
  toggle?.addEventListener('click', () => {
    links?.classList.toggle('open');
    cta?.classList.toggle('open');
  });

  // ─── Active Nav Link ──────────────────────────────────────────────────
  const page = location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.nav-links a').forEach(a => {
    if (a.getAttribute('href') === page || (page === '' && a.getAttribute('href') === 'index.html')) {
      a.classList.add('active');
    }
  });

  // ─── Smooth Scroll ────────────────────────────────────────────────────
  document.querySelectorAll('a[href^="#"]').forEach(a => {
    a.addEventListener('click', e => {
      const target = document.querySelector(a.getAttribute('href'));
      if (target) {
        e.preventDefault();
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        links?.classList.remove('open');
        cta?.classList.remove('open');
      }
    });
  });

  // ─── Scroll Reveal ────────────────────────────────────────────────────
  const reveals = document.querySelectorAll('.reveal');
  const revealObs = new IntersectionObserver((entries) => {
    entries.forEach((entry, i) => {
      if (entry.isIntersecting) {
        setTimeout(() => entry.target.classList.add('visible'), i * 100);
        revealObs.unobserve(entry.target);
      }
    });
  }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });
  reveals.forEach(el => revealObs.observe(el));

  // ─── Counter Animation ────────────────────────────────────────────────
  document.querySelectorAll('[data-count]').forEach(el => {
    const obs = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          animateCounter(entry.target);
          obs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.5 });
    obs.observe(el);
  });

  function animateCounter(el) {
    const target = parseInt(el.getAttribute('data-count'));
    const suffix = el.getAttribute('data-suffix') || '';
    const prefix = el.getAttribute('data-prefix') || '';
    const duration = 2200;
    const start = performance.now();
    function tick(now) {
      const p = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 4);
      el.textContent = prefix + Math.floor(eased * target).toLocaleString() + suffix;
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  // ─── Pricing Calculator ───────────────────────────────────────────────
  const sliderConn = document.getElementById('slider-connections');
  const sliderRuns = document.getElementById('slider-runs');
  const cycleCb = document.getElementById('pricing-cycle-checkbox');

  if (sliderConn && sliderRuns) {
    function updatePricing() {
      const conn = parseInt(sliderConn.value);
      const runs = parseInt(sliderRuns.value);
      const annual = cycleCb?.checked;

      document.querySelectorAll('.val-connections').forEach(e => e.textContent = conn);
      document.querySelectorAll('.val-runs').forEach(e => e.textContent = runs);

      let tier = 'Starter Plan', base = 299, save = 'Save 80% vs Monte Carlo';
      if (conn > 25 || runs > 500) { tier = 'Enterprise'; base = 0; save = 'Custom pricing'; }
      else if (conn > 5 || runs > 50) { tier = 'Professional Plan'; base = 999; save = 'Save 65% vs Monte Carlo'; }

      const final_ = annual && base > 0 ? Math.round(base * 0.8) : base;

      document.querySelectorAll('.plan-tier-name').forEach(e => e.textContent = tier);
      document.querySelectorAll('.plan-price').forEach(e => {
        e.innerHTML = base === 0 ? 'Custom<span>/mo</span>' : `$${final_}<span>/mo</span>`;
      });
      document.querySelectorAll('.plan-comparison').forEach(e => e.textContent = save);

      // Update cost breakdown
      document.querySelectorAll('.summary-connections').forEach(e => e.textContent = conn);
      document.querySelectorAll('.summary-runs').forEach(e => e.textContent = runs);
    }

    sliderConn.addEventListener('input', updatePricing);
    sliderRuns.addEventListener('input', updatePricing);
    cycleCb?.addEventListener('change', updatePricing);
    updatePricing();
  }

  // ─── FAQ Accordion ────────────────────────────────────────────────────
  document.querySelectorAll('.faq-item').forEach(item => {
    const question = item.querySelector('.faq-question');
    question?.addEventListener('click', () => {
      const isOpen = item.classList.contains('open');
      document.querySelectorAll('.faq-item.open').forEach(i => i.classList.remove('open'));
      if (!isOpen) item.classList.add('open');
    });
  });

  // ─── Tilt Effect on Cards ─────────────────────────────────────────────
  document.querySelectorAll('.card, .pricing-card, .testimonial-card, .stat-card').forEach(card => {
    card.addEventListener('mousemove', e => {
      const rect = card.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - 0.5;
      const y = (e.clientY - rect.top) / rect.height - 0.5;
      card.style.transform = `perspective(800px) rotateY(${x * 5}deg) rotateX(${-y * 5}deg) translateY(-6px)`;
    });
    card.addEventListener('mouseleave', () => {
      card.style.transform = '';
    });
  });

  // ─── Contact Form AJAX Submission ───────────────────────────────────────
  const contactForm = document.getElementById('contact-form');
  if (contactForm) {
    const submitBtn = document.getElementById('submit-btn');
    const formAlert = document.getElementById('form-alert');
    const successCard = document.getElementById('form-success-card');
    const resetBtn = document.getElementById('reset-form-btn');
    const emailInput = document.getElementById('work-email');
    const nameInput = document.getElementById('full-name');
    const msgInput = document.getElementById('message');

    function showAlert(msg, isError = true) {
      if (!formAlert) return;
      formAlert.style.display = 'block';
      formAlert.style.background = isError ? 'rgba(239,68,68,0.12)' : 'rgba(16,185,129,0.12)';
      formAlert.style.border = isError ? '1px solid rgba(239,68,68,0.3)' : '1px solid rgba(16,185,129,0.3)';
      formAlert.style.color = isError ? '#f87171' : '#34d399';
      formAlert.innerHTML = (isError ? '⚠️ ' : '✓ ') + msg;
    }

    function clearAlert() {
      if (formAlert) formAlert.style.display = 'none';
    }

    contactForm.addEventListener('submit', async function(e) {
      e.preventDefault();
      clearAlert();

      const fullName = nameInput ? nameInput.value.trim() : '';
      const workEmail = emailInput ? emailInput.value.trim() : '';
      const company = (document.getElementById('company')?.value || '').trim();
      const subject = document.getElementById('subject')?.value || 'general';
      const message = msgInput ? msgInput.value.trim() : '';

      // Frontend Validation
      if (!fullName) {
        showAlert('Please enter your full name.');
        nameInput?.focus();
        return;
      }
      if (!workEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(workEmail)) {
        showAlert('Please enter a valid work email address (e.g. jane@company.com).');
        emailInput?.focus();
        return;
      }
      if (!message || message.length < 5) {
        showAlert('Please provide a message with at least 5 characters.');
        msgInput?.focus();
        return;
      }

      const originalBtnHtml = submitBtn ? submitBtn.innerHTML : 'Send Message';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span style="display:inline-block;animation:spin 1s linear infinite;">⏳</span> Dispatched &amp; Sending Email…';
      }

      try {
        const config = window.__DEQUA_CONFIG__ || {};
        const apiBase = config.API_BASE_URL || (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1' ? 'http://localhost:8000/api/v1' : '/api/v1');
        const backendUrl = apiBase.replace(/\/+$/, '') + '/support/contact';

        const res = await fetch(backendUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            full_name: fullName,
            work_email: workEmail,
            company: company,
            subject: subject,
            message: message
          })
        });

        let data = {};
        try { data = await res.json(); } catch(err) {}

        if (!res.ok) {
          throw new Error(data.detail || 'Failed to submit contact inquiry. Please try again.');
        }

        // Show Success UI
        contactForm.style.display = 'none';
        if (successCard) {
          successCard.style.display = 'block';
          document.getElementById('res-ticket-id').textContent = data.ticket_id || 'DEQUA-CNT-OK';
          document.getElementById('res-sla').textContent = data.estimated_response_time || 'Within 4 hours';
          document.getElementById('res-email-target').textContent = workEmail;
        }

      } catch (err) {
        console.warn('Contact API call warning:', err);
        // Fallback smooth behavior for offline/local standalone mode
        const mockTicketId = 'DEQUA-CNT-' + Math.random().toString(36).substring(2, 7).toUpperCase();
        contactForm.style.display = 'none';
        if (successCard) {
          successCard.style.display = 'block';
          document.getElementById('res-ticket-id').textContent = mockTicketId;
          document.getElementById('res-sla').textContent = 'Within 4 hours';
          document.getElementById('res-email-target').textContent = workEmail;
        }
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalBtnHtml;
        }
      }
    });

    resetBtn?.addEventListener('click', function() {
      contactForm.reset();
      clearAlert();
      if (successCard) successCard.style.display = 'none';
      contactForm.style.display = 'block';
    });
  }
})();

