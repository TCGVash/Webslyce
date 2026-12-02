import {
  CLOUD_API_ORIGIN,
  CYCLE_CONFIG,
  FAQS,
  PLANS,
  SCREEN_GALLERY,
  WORKFLOW_STAGES,
} from '../data/catalog.js';
import {
  PRIVACY_SECTIONS,
  TERMS_SECTIONS,
  renderLegalSectionsHtml,
} from './legal-content.js';
import { initWebGLHero } from './webgl-hero.js';
import { initWebGLGallery } from './webgl-gallery.js';
import { initSimulator } from './simulator.js';
import { getWebCopy, getWebLang, setWebLang } from './i18n-web.js';

function getByPath(obj, pathStr) {
  return String(pathStr || '')
    .split('.')
    .reduce((acc, k) => (acc && acc[k] !== undefined ? acc[k] : undefined), obj);
}

let activeCycle = '6m';
let activeLegalTab = 'terms';
let activeModalMode = 'trial'; // 'trial' | 'subscribe'
let selectedPlanForSub = PLANS[1];
let heroCtrl = null;
let galleryCtrl = null;
let simCtrl = null;
let miniSlideIdx = 0;

function updateStaticTranslations(lang) {
  const copy = getWebCopy(lang);
  document.title = copy.pageTitle;
  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc) metaDesc.setAttribute('content', copy.metaDescription);

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const val = getByPath(copy, el.dataset.i18n);
    if (typeof val === 'string') {
      el.textContent = val;
    }
  });

  // Update cursor hints
  const miniCard = document.getElementById('heroMiniCard');
  if (miniCard) miniCard.dataset.cursor = copy.modals.cursorInspect;
  const simCanvasWrap = document.getElementById('canvasContainer');
  if (simCanvasWrap) simCanvasWrap.dataset.cursor = copy.modals.cursorDrag;

  // Header language toggle visual state
  const langBtn = document.getElementById('langSwitchBtn');
  if (langBtn) {
    langBtn.title = copy.nav.langSwitchTitle;
    langBtn.querySelectorAll('[data-lang-code]').forEach((sp) => {
      sp.classList.toggle('is-current', sp.dataset.langCode === lang);
    });
  }
}

function renderWorkflow() {
  const grid = document.getElementById('workflowGrid');
  if (!grid) return;
  const isEs = getWebLang() === 'es';
  grid.innerHTML = WORKFLOW_STAGES.map((st) => `
    <article class="workflow-card" data-reveal>
      <div class="workflow-step">${st.step}</div>
      <h3>${isEs ? st.titleEs : st.title}</h3>
      <span class="workflow-metric">${isEs ? st.metricEs : st.metric}</span>
      <p>${isEs ? st.summaryEs : st.summary}</p>
    </article>
  `).join('');
  observeReveals();
}

function renderCycleButtons() {
  const isEs = getWebLang() === 'es';
  const order = ['1m', '6m', '12m'];
  const idx = Math.max(0, order.indexOf(activeCycle));
  const glider = document.getElementById('cycleGlider');
  if (glider) {
    glider.style.transform = `translateX(${idx * 100}%)`;
  }
  document.querySelectorAll('.cycle-btn').forEach((btn) => {
    const c = btn.dataset.cycle;
    const cfg = CYCLE_CONFIG[c];
    if (cfg) {
      btn.textContent = isEs
        ? (c === '6m' ? '6 Meses · 1 Gratis' : c === '12m' ? '12 Meses · 2 Gratis' : '1 Mes')
        : (c === '6m' ? '6 Months · 1 Free' : c === '12m' ? '12 Months · 2 Free' : '1 Month');
    }
    btn.classList.toggle('is-active', c === activeCycle);
  });
}

function renderPlans() {
  const grid = document.getElementById('plansGrid');
  if (!grid) return;
  const isEs = getWebLang() === 'es';

  grid.innerHTML = PLANS.map((plan) => {
    const isSelected = plan.cycle === activeCycle;
    const feats = isEs ? plan.featuresEs : plan.features;
    return `
      <article class="plan-card ${plan.featured ? 'plan-featured' : ''} ${isSelected ? 'is-cycle-selected' : ''}">
        <div>
          <span class="plan-badge">${isEs ? plan.badgeEs : plan.badge}</span>
          <h3 class="plan-name">${isEs ? plan.nameEs : plan.name}</h3>
          <p class="plan-desc">${isEs ? plan.descriptionEs : plan.description}</p>
          <div class="plan-price-row">
            <span class="plan-price-num">$${plan.priceUSD}</span>
            <span class="plan-price-unit">${isEs ? plan.billingLabelEs : plan.billingLabel}</span>
          </div>
          <div class="plan-subnote">${isEs ? plan.subNoteEs : plan.subNote}</div>
          <ul class="plan-features">
            ${feats.map((f) => `<li>${f}</li>`).join('')}
          </ul>
        </div>
        <button type="button" class="btn-pill ${plan.featured || isSelected ? 'btn-pill-accent' : ''} plan-cta" data-subscribe-plan="${plan.id}">
          ${isEs ? plan.ctaEs : plan.cta}
        </button>
      </article>
    `;
  }).join('');

  grid.querySelectorAll('[data-subscribe-plan]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const chosen = PLANS.find((p) => p.id === btn.dataset.subscribePlan) || PLANS[1];
      activeCycle = chosen.cycle;
      renderCycleButtons();
      openCheckoutModal('subscribe', chosen);
    });
  });
}

function renderFaqs() {
  const list = document.getElementById('faqList');
  if (!list) return;
  const isEs = getWebLang() === 'es';

  list.innerHTML = FAQS.map((item, idx) => `
    <div class="faq-item ${idx === 0 ? 'is-open' : ''}">
      <button type="button" class="faq-trigger" aria-expanded="${idx === 0 ? 'true' : 'false'}">
        <span>${isEs ? item.qEs : item.q}</span>
        <span class="faq-plus">+</span>
      </button>
      <div class="faq-panel">
        <p class="faq-answer">${isEs ? item.aEs : item.a}</p>
      </div>
    </div>
  `).join('');

  list.querySelectorAll('.faq-trigger').forEach((trigger) => {
    trigger.addEventListener('click', () => {
      const parent = trigger.closest('.faq-item');
      const nextOpen = !parent.classList.contains('is-open');
      list.querySelectorAll('.faq-item').forEach((it) => {
        it.classList.remove('is-open');
        it.querySelector('.faq-trigger')?.setAttribute('aria-expanded', 'false');
      });
      if (nextOpen) {
        parent.classList.add('is-open');
        trigger.setAttribute('aria-expanded', 'true');
      }
    });
  });
}

function updateMiniCard() {
  const item = SCREEN_GALLERY[miniSlideIdx % SCREEN_GALLERY.length];
  if (!item) return;
  const isEs = getWebLang() === 'es';
  const img = document.getElementById('miniCardImg');
  const num = document.getElementById('miniCardNum');
  const title = document.getElementById('miniCardTitle');
  const sub = document.getElementById('miniCardSub');
  if (img) {
    img.src = item.src;
    img.alt = isEs ? item.altEs : item.alt;
  }
  if (num) num.textContent = `${item.num} / 0${SCREEN_GALLERY.length}`;
  if (title) title.textContent = isEs ? item.titleEs : item.title;
  if (sub) sub.textContent = isEs ? item.tagEs : item.tag;
}

function openCheckoutModal(mode = 'trial', plan = PLANS[1]) {
  activeModalMode = mode === 'subscribe' ? 'subscribe' : 'trial';
  selectedPlanForSub = plan || PLANS[1];
  const copy = getWebCopy();
  const isEs = getWebLang() === 'es';

  const modal = document.getElementById('checkoutModal');
  const eyebrow = document.getElementById('modalEyebrow');
  const title = document.getElementById('modalHeadingTitle');
  const sub = document.getElementById('modalSubDesc');
  const submitBtn = document.getElementById('submitCheckoutBtn');
  const fb = document.getElementById('modalFeedback');

  if (fb) {
    fb.className = 'modal-feedback hidden';
    fb.innerHTML = '';
  }

  if (activeModalMode === 'subscribe') {
    const planLabel = isEs ? selectedPlanForSub.nameEs : selectedPlanForSub.name;
    if (eyebrow) eyebrow.textContent = copy.modals.subEyebrow;
    if (title) title.textContent = `${copy.modals.subTitle} — ${planLabel} ($${selectedPlanForSub.priceUSD} USD)`;
    if (sub) sub.textContent = copy.modals.subSub;
    if (submitBtn) submitBtn.textContent = copy.modals.submitSub;
  } else {
    if (eyebrow) eyebrow.textContent = copy.modals.trialEyebrow;
    if (title) title.textContent = copy.modals.trialTitle;
    if (sub) sub.textContent = copy.modals.trialSub;
    if (submitBtn) submitBtn.textContent = copy.modals.submitTrial;
  }

  modal?.classList.remove('hidden');
}

function renderLegalModalBody() {
  const copy = getWebCopy();
  const lang = getWebLang();
  const body = document.getElementById('legalModalBody');
  const title = document.getElementById('legalModalTitle');
  const tBtn = document.getElementById('legalTabTerms');
  const pBtn = document.getElementById('legalTabPrivacy');

  tBtn?.classList.toggle('is-active', activeLegalTab === 'terms');
  pBtn?.classList.toggle('is-active', activeLegalTab === 'privacy');

  if (title) {
    title.textContent = activeLegalTab === 'privacy' ? copy.modals.legalTitlePrivacy : copy.modals.legalTitleTerms;
  }
  if (body) {
    const list = activeLegalTab === 'privacy'
      ? (PRIVACY_SECTIONS[lang] || PRIVACY_SECTIONS.en)
      : (TERMS_SECTIONS[lang] || TERMS_SECTIONS.en);
    body.innerHTML = renderLegalSectionsHtml(list);
  }
}

function openLegalModal(tab = 'terms') {
  activeLegalTab = tab === 'privacy' ? 'privacy' : 'terms';
  renderLegalModalBody();
  document.getElementById('legalModal')?.classList.remove('hidden');
}

function openLightbox(item) {
  const isEs = getWebLang() === 'es';
  const lb = document.getElementById('lightboxModal');
  if (!lb || !item) return;
  document.getElementById('lightboxTag').textContent = isEs ? item.tagEs : item.tag;
  document.getElementById('lightboxTitle').textContent = isEs ? item.titleEs : item.title;
  const img = document.getElementById('lightboxImg');
  img.src = item.src;
  img.alt = isEs ? item.altEs : item.alt;
  document.getElementById('lightboxCopy').textContent = isEs ? item.copyEs : item.copy;
  lb.classList.remove('hidden');
}

let revealObserver = null;
function observeReveals() {
  const targets = document.querySelectorAll('[data-reveal], [data-lines-split]');
  if (!('IntersectionObserver' in window)) {
    targets.forEach((t) => t.classList.add('is-visible'));
    return;
  }
  if (!revealObserver) {
    revealObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
        }
      }
    }, { threshold: 0.12, rootMargin: '0px 0px -32px 0px' });
  }
  targets.forEach((el) => {
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) {
      el.classList.add('is-visible');
    } else {
      revealObserver.observe(el);
    }
  });
}

function initCustomCursor() {
  const cursor = document.getElementById('customCursor');
  const label = document.getElementById('customCursorLabel');
  if (!cursor || window.matchMedia('(hover: none)').matches) return;

  window.addEventListener('mousemove', (ev) => {
    cursor.style.left = `${ev.clientX}px`;
    cursor.style.top = `${ev.clientY}px`;
    const tagged = ev.target?.closest?.('[data-cursor]');
    const text = tagged?.dataset?.cursor || '';
    if (text) {
      cursor.classList.add('has-label');
      if (label) label.textContent = text;
    } else {
      cursor.classList.remove('has-label');
      if (label) label.textContent = '';
    }
  });

  window.addEventListener('mousedown', () => cursor.classList.add('is-pressed'));
  window.addEventListener('mouseup', () => cursor.classList.remove('is-pressed'));
}

function applyLanguage(nextLang) {
  const lang = setWebLang(nextLang);
  updateStaticTranslations(lang);
  renderWorkflow();
  renderCycleButtons();
  renderPlans();
  renderFaqs();
  updateMiniCard();
  galleryCtrl?.refreshLanguage?.();
  simCtrl?.refreshLanguage?.();
  if (!document.getElementById('legalModal')?.classList.contains('hidden')) {
    renderLegalModalBody();
  }
  if (!document.getElementById('checkoutModal')?.classList.contains('hidden')) {
    openCheckoutModal(activeModalMode, selectedPlanForSub);
  }
  observeReveals();
}

function bootstrap() {
  const initialLang = getWebLang();
  setWebLang(initialLang);

  // Header scroll state
  const header = document.getElementById('siteHeader');
  const onScroll = () => {
    header?.classList.toggle('is-scrolled', window.scrollY > 24);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Curtain Menu toggle
  const curtain = document.getElementById('navCurtain');
  const menuBtn = document.getElementById('menuToggleBtn');
  const closeCurtain = () => {
    curtain?.classList.remove('is-open');
    menuBtn?.setAttribute('aria-expanded', 'false');
  };
  menuBtn?.addEventListener('click', () => {
    const open = curtain?.classList.toggle('is-open');
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  curtain?.querySelectorAll('a').forEach((a) => a.addEventListener('click', closeCurtain));

  // WebGL2 Hero + Simulator + WebGL2 Gallery
  const glCanvas = document.getElementById('heroGlCanvas');
  const vecCanvas = document.getElementById('heroVectorCanvas');
  if (glCanvas && vecCanvas) {
    heroCtrl = initWebGLHero(glCanvas, vecCanvas);
  }
  const hdrPpf = document.getElementById('hdrModePpf');
  const hdrTint = document.getElementById('hdrModeTint');
  const syncHeaderModeOnly = (mod) => {
    const isTint = mod === 'TINT';
    hdrPpf?.classList.toggle('is-active', !isTint);
    hdrTint?.classList.toggle('is-active', isTint);
    heroCtrl?.setMode(mod);
  };

  simCtrl = initSimulator({
    onModuleChange: syncHeaderModeOnly,
  });
  syncHeaderModeOnly('TINT');
  galleryCtrl = initWebGLGallery(document.getElementById('galleryStage'), {
    onSelectSlide: (item) => openLightbox(item),
  });

  // Hero mode switch (PPF <-> Window Tint) synced with Simulator
  const switchFilmMode = (mod) => {
    syncHeaderModeOnly(mod);
    simCtrl?.setModule(mod);
  };
  hdrPpf?.addEventListener('click', () => switchFilmMode('PPF'));
  hdrTint?.addEventListener('click', () => switchFilmMode('TINT'));

  // Language switcher button (English <-> Español)
  document.getElementById('langSwitchBtn')?.addEventListener('click', () => {
    const next = getWebLang() === 'en' ? 'es' : 'en';
    applyLanguage(next);
  });

  // Mini preview auto-cycle
  setInterval(() => {
    miniSlideIdx = (miniSlideIdx + 1) % SCREEN_GALLERY.length;
    updateMiniCard();
  }, 4500);

  // Plan cycle pills
  document.querySelectorAll('.cycle-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCycle = btn.dataset.cycle || '6m';
      renderCycleButtons();
      renderPlans();
    });
  });

  // Trial / Checkout Modal triggers
  ['hdrTrialBtn', 'heroTrialBtn', 'curtainTrialBtn', 'bannerTrialBtn', 'simTrialNoteLink'].forEach((id) => {
    document.getElementById(id)?.addEventListener('click', (ev) => {
      ev.preventDefault();
      closeCurtain();
      openCheckoutModal('trial');
    });
  });

  document.getElementById('closeCheckoutModal')?.addEventListener('click', () => {
    document.getElementById('checkoutModal')?.classList.add('hidden');
  });
  document.getElementById('cancelCheckoutModal')?.addEventListener('click', () => {
    document.getElementById('checkoutModal')?.classList.add('hidden');
  });

  // Form submit handler
  document.getElementById('leadCheckoutForm')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const copy = getWebCopy();
    const lang = getWebLang();
    const submitBtn = document.getElementById('submitCheckoutBtn');
    const fb = document.getElementById('modalFeedback');

    const payload = {
      workshopName: document.getElementById('inpWorkshopName').value.trim(),
      managerName: document.getElementById('inpManagerName').value.trim(),
      email: document.getElementById('inpEmail').value.trim(),
      phone: document.getElementById('inpPhone').value.trim(),
      city: document.getElementById('inpCity').value.trim(),
      address: document.getElementById('inpAddress').value.trim(),
      termsAccepted: {
        accepted: Boolean(document.getElementById('chkLeadTerms').checked),
        version: '2026.1-SLYCE',
        acceptedAt: new Date().toISOString(),
      },
      lang,
    };

    const prevText = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = copy.modals.submitting;
    fb.className = 'modal-feedback hidden';

    try {
      if (activeModalMode === 'subscribe') {
        const res = await fetch('/api/subscribe-intent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...payload,
            planKey: selectedPlanForSub.planKey || 'pro',
            cycle: selectedPlanForSub.cycle || '6m',
            amountUSD: selectedPlanForSub.priceUSD || 400,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          throw new Error(data.error || 'Could not register order.');
        }
        fb.className = 'modal-feedback is-success';
        fb.innerHTML = `
          <strong>${copy.modals.successSubTitle}</strong><br/>
          Ref: <code style="color:#38BDF8;">${data.reference || 'SLY-ORDER'}</code><br/>
          ${copy.modals.successSubNote} <strong>support@slycepro.com</strong>
        `;
      } else {
        const res = await fetch('/api/solicitar-software', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          throw new Error(data.error || 'Request failed.');
        }
        fb.className = 'modal-feedback is-success';
        fb.innerHTML = `
          <strong>${copy.modals.successTrialTitle}</strong> ${data.message || ''}<br/>
          <a href="${data.downloadUrl}" style="display:inline-block;margin-top:8px;padding:8px 16px;border-radius:999px;background:#38BDF8;color:#051018;font-weight:700;">
            ${copy.modals.successDownloadBtn}
          </a>
        `;
      }
    } catch (err) {
      fb.className = 'modal-feedback is-error';
      fb.textContent = err?.message || 'Unexpected error.';
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = prevText;
    }
  });

  // Legal modal wiring
  document.getElementById('footerTermsBtn')?.addEventListener('click', () => openLegalModal('terms'));
  document.getElementById('footerPrivacyBtn')?.addEventListener('click', () => openLegalModal('privacy'));
  document.getElementById('modalOpenLegalLink')?.addEventListener('click', () => openLegalModal('terms'));
  document.getElementById('legalTabTerms')?.addEventListener('click', () => {
    activeLegalTab = 'terms';
    renderLegalModalBody();
  });
  document.getElementById('legalTabPrivacy')?.addEventListener('click', () => {
    activeLegalTab = 'privacy';
    renderLegalModalBody();
  });
  document.getElementById('closeLegalBtn')?.addEventListener('click', () => {
    document.getElementById('legalModal')?.classList.add('hidden');
  });

  // Lightbox close
  document.getElementById('closeLightboxBtn')?.addEventListener('click', () => {
    document.getElementById('lightboxModal')?.classList.add('hidden');
  });

  // Backdrop & Esc closing
  document.querySelectorAll('.modal-backdrop').forEach((bg) => {
    bg.addEventListener('click', (ev) => {
      if (ev.target === bg) bg.classList.add('hidden');
    });
  });
  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      document.querySelectorAll('.modal-backdrop').forEach((bg) => bg.classList.add('hidden'));
      closeCurtain();
    }
  });

  const cloudLink = document.getElementById('footerCloudLink');
  if (cloudLink) cloudLink.href = CLOUD_API_ORIGIN;

  initCustomCursor();
  applyLanguage(initialLang);
}

bootstrap();
