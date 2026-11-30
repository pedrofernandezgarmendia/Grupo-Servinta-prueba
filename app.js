'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const WHATSAPP = '18098637178';
  const GA_ID = 'G-Y5X4JWJPXQ';
  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scrollBehavior = () => (reducedMotion() ? 'auto' : 'smooth');
  const fmt = new Intl.NumberFormat('es-DO', {maximumFractionDigits: 0});
  const currency = n => 'RD$ ' + fmt.format(Math.round(n));
  const host = location.hostname;
  // Local files, localhost and Vercel preview domains never load analytics.
  const isPreview = location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(host) || host.endsWith('.vercel.app');
  let simulation = null;
  let analyticsEnabled = false;
  const track = (event, extra = {}) => { if (analyticsEnabled && typeof window.gtag === 'function') window.gtag('event', event, extra); };

  /* ---------- Mobile menu ---------- */
  const menuToggle = document.querySelector('.menu-toggle');
  const mobileMenu = $('mobile-menu');
  function setMenu(open) {
    menuToggle.setAttribute('aria-expanded', String(open));
    menuToggle.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
    mobileMenu.hidden = !open;
  }
  menuToggle.addEventListener('click', () => setMenu(menuToggle.getAttribute('aria-expanded') !== 'true'));
  mobileMenu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setMenu(false)));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !mobileMenu.hidden) { setMenu(false); menuToggle.focus(); }
  });
  document.addEventListener('click', event => {
    if (!mobileMenu.hidden && !mobileMenu.contains(event.target) && !menuToggle.contains(event.target)) setMenu(false);
  });
  matchMedia('(min-width: 801px)').addEventListener('change', e => { if (e.matches) setMenu(false); });

  /* ---------- Active section in desktop navigation ---------- */
  const navLinks = [...document.querySelectorAll('.desktop-nav a')];
  if ('IntersectionObserver' in window && navLinks.length) {
    const byId = new Map(navLinks.map(a => [a.getAttribute('href').slice(1), a]));
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        navLinks.forEach(a => a.removeAttribute('aria-current'));
        const link = byId.get(entry.target.id);
        if (link) link.setAttribute('aria-current', 'true');
      });
    }, {rootMargin: '-45% 0px -50% 0px'});
    byId.forEach((_, id) => { const section = $(id); if (section) observer.observe(section); });
  }

  /* ---------- Inquiry shortcuts ---------- */
  function goToForm() {
    $('contacto').scrollIntoView({behavior: scrollBehavior()});
    $('nombre').focus({preventScroll: true});
  }
  document.querySelectorAll('[data-inquiry]').forEach(button => button.addEventListener('click', () => {
    const topic = button.dataset.interest || 'Precios y disponibilidad';
    $('proyecto').value = button.dataset.inquiry;
    $('interes').value = topic;
    invalidateMessage();
    goToForm();
    track('inquiry_start', {project: button.dataset.inquiry, topic});
  }));

  /* ---------- Mortgage calculator ---------- */
  const PRICE_MIN = 1000000, PRICE_MAX = 10000000;
  const parseNumber = raw => {
    // Accepts "2,100,000", "2.100.000", "2100000" for amounts.
    const digits = String(raw).replace(/[^\d]/g, '');
    return digits ? Number(digits) : NaN;
  };
  const parseRate = raw => {
    // Accepts "10", "9.5" and "9,5".
    const clean = String(raw).trim().replace('%', '').replace(',', '.');
    if (!/^\d{1,2}(\.\d{1,2})?$/.test(clean)) return NaN;
    return Number(clean);
  };
  const priceText = $('precio-texto');
  const priceRange = $('precio');

  function setCalcError(message) {
    $('calc-error').textContent = message;
    simulation = null;
    ['cuota', 'inicial', 'financiado'].forEach(id => { $(id).textContent = '—'; });
    $('share-calculation').disabled = true;
    updateSimulationSummary();
    invalidateMessage();
  }

  function updateCalculator() {
    const price = parseNumber(priceText.value);
    const down = Number($('entrada').value);
    const years = Number($('plazo').value);
    const annual = parseRate($('tasa').value);
    const initial = Number.isFinite(price) ? price * down / 100 : NaN;
    $('entrada-output').textContent = Number.isFinite(initial) ? `${down} % · ${currency(initial)}` : `${down} %`;
    priceText.setAttribute('aria-invalid', String(!(price >= PRICE_MIN && price <= PRICE_MAX)));
    $('tasa').setAttribute('aria-invalid', String(!(annual >= 0 && annual <= 30)));
    if (!(price >= PRICE_MIN && price <= PRICE_MAX)) return setCalcError('Introduce un precio de ejemplo entre RD$ 1,000,000 y RD$ 10,000,000.');
    if (!(annual >= 0 && annual <= 30)) return setCalcError('Introduce una tasa anual entre 0 y 30 (por ejemplo, 9,5).');
    $('calc-error').textContent = '';
    $('share-calculation').disabled = false;
    const principal = price - initial, months = years * 12, monthly = annual / 1200;
    const payment = monthly === 0 ? principal / months : principal * monthly / (1 - Math.pow(1 + monthly, -months));
    simulation = {price, down, years, annual, initial, principal, payment};
    $('cuota').textContent = currency(payment);
    $('inicial').textContent = currency(initial);
    $('financiado').textContent = currency(principal);
    updateSimulationSummary();
    invalidateMessage();
  }

  priceRange.addEventListener('input', () => { priceText.value = fmt.format(Number(priceRange.value)); updateCalculator(); });
  priceText.addEventListener('input', () => {
    const price = parseNumber(priceText.value);
    if (price >= PRICE_MIN && price <= PRICE_MAX) priceRange.value = String(price);
    updateCalculator();
  });
  priceText.addEventListener('blur', () => {
    const price = parseNumber(priceText.value);
    if (Number.isFinite(price)) priceText.value = fmt.format(price);
  });
  ['entrada', 'plazo', 'tasa'].forEach(id => $(id).addEventListener('input', updateCalculator));
  $('plazo').addEventListener('change', updateCalculator);

  function simulationLine(s) {
    const rate = String(s.annual).replace('.', ',');
    return `Ejemplo: ${currency(s.price)} · entrada ${s.down} % · ${s.years} años · tasa ${rate} % · cuota ${currency(s.payment)}/mes.`;
  }
  function updateSimulationSummary() {
    $('simulation-option').hidden = !simulation;
    if (!simulation) $('incluir-simulacion').checked = false;
    $('selected-simulation').hidden = !simulation || !$('incluir-simulacion').checked;
    if (simulation) $('selected-simulation').textContent = simulationLine(simulation);
  }
  $('share-calculation').addEventListener('click', () => {
    updateCalculator();
    if (!simulation) return;
    $('incluir-simulacion').checked = true;
    $('interes').value = 'Financiación';
    updateSimulationSummary();
    invalidateMessage();
    goToForm();
    track('calculator_consult');
  });
  $('incluir-simulacion').addEventListener('change', () => { updateSimulationSummary(); invalidateMessage(); });

  /* ---------- Inquiry form → WhatsApp message ---------- */
  function invalidateMessage() {
    $('message-result').hidden = true;
    $('whatsapp-result').removeAttribute('href');
    $('copy-status').textContent = '';
  }
  $('inquiry-form').addEventListener('input', invalidateMessage);
  $('inquiry-form').addEventListener('change', invalidateMessage);
  $('nombre').addEventListener('input', () => $('nombre').setCustomValidity(''));
  $('inquiry-form').addEventListener('submit', event => {
    event.preventDefault();
    const name = $('nombre').value.trim().replace(/\s+/g, ' ');
    $('nombre').setCustomValidity(name.length >= 2 ? '' : 'Escribe tu nombre para preparar la consulta.');
    if (!$('inquiry-form').reportValidity()) return;
    const project = $('proyecto').value, topic = $('interes').value;
    const place = $('ubicacion-cliente').value.trim();
    const message = $('mensaje').value.trim();
    const lines = [`Hola, equipo de Grupo Servinta. Soy ${name}.`, '', `Me interesa: ${project}.`, `Quisiera conocer: ${topic}.`];
    if (place) lines.push(`Te escribo desde: ${place}.`);
    if (message) lines.push('', message);
    if ($('incluir-simulacion').checked && simulation) {
      const s = simulation;
      lines.push('', 'SIMULACIÓN ORIENTATIVA',
        `Precio de ejemplo: ${currency(s.price)}`,
        `Entrada: ${s.down} % (${currency(s.initial)})`,
        `Monto a financiar: ${currency(s.principal)}`,
        `Plazo: ${s.years} años`,
        `Tasa anual de ejemplo: ${String(s.annual).replace('.', ',')} %`,
        `Cuota estimada: ${currency(s.payment)}/mes`,
        'Sin seguros, comisiones, impuestos ni gastos de cierre. No es una oferta de crédito.');
    }
    lines.push('', 'Entiendo que esta consulta no confirma una reserva.');
    const text = lines.join('\n');
    $('message-preview').textContent = text;
    $('whatsapp-result').href = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(text)}`;
    $('message-result').hidden = false;
    $('message-result').scrollIntoView({behavior: scrollBehavior(), block: 'center'});
    $('message-result').focus({preventScroll: true});
    track('inquiry_prepared', {project, topic});
  });
  $('copy-message').addEventListener('click', async () => {
    const text = $('message-preview').textContent;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('No clipboard API');
      await navigator.clipboard.writeText(text);
      $('copy-status').textContent = 'Mensaje copiado.';
    } catch {
      const selection = window.getSelection(), range = document.createRange();
      range.selectNodeContents($('message-preview'));
      selection.removeAllRanges(); selection.addRange(range);
      $('copy-status').textContent = 'Texto seleccionado. Usa Copiar en tu dispositivo.';
    }
  });
  $('whatsapp-result').addEventListener('click', () => track('whatsapp_open', {source: 'inquiry_form'}));
  document.querySelector('.whatsapp-float').addEventListener('click', () => track('whatsapp_open', {source: 'floating_button'}));

  /* ---------- Gallery lightbox ---------- */
  const images = [...document.querySelectorAll('[data-image]')];
  const lightbox = $('lightbox');
  let imageIndex = 0, opener = null;
  $('photo-total').textContent = `(${images.length})`;
  function preload(index) { const item = images[(index + images.length) % images.length]; const img = new Image(); img.src = item.dataset.image; }
  function showImage(index) {
    imageIndex = (index + images.length) % images.length;
    const item = images[imageIndex];
    $('lightbox-image').src = item.dataset.image;
    $('lightbox-image').alt = item.dataset.caption;
    $('lightbox-caption').textContent = item.dataset.caption;
    $('gallery-count').textContent = `${imageIndex + 1} / ${images.length}`;
    preload(imageIndex + 1); preload(imageIndex - 1);
  }
  function openLightbox(index, trigger) {
    opener = trigger;
    showImage(index);
    lightbox.showModal();
    track('gallery_open', {photo: imageIndex + 1});
  }
  images.forEach((button, index) => button.addEventListener('click', () => openLightbox(index, button)));
  $('open-gallery').addEventListener('click', event => openLightbox(0, event.currentTarget));
  $('gallery-prev').addEventListener('click', () => showImage(imageIndex - 1));
  $('gallery-next').addEventListener('click', () => showImage(imageIndex + 1));
  lightbox.addEventListener('keydown', event => {
    if (event.key === 'ArrowRight') { event.preventDefault(); showImage(imageIndex + 1); }
    if (event.key === 'ArrowLeft') { event.preventDefault(); showImage(imageIndex - 1); }
  });
  lightbox.addEventListener('close', () => { if (opener && document.contains(opener)) opener.focus({preventScroll: true}); });
  let touchX = null, touchY = null;
  $('lightbox-image').addEventListener('touchstart', e => { touchX = e.touches[0].clientX; touchY = e.touches[0].clientY; }, {passive: true});
  $('lightbox-image').addEventListener('touchend', e => {
    if (touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX, dy = e.changedTouches[0].clientY - touchY;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) showImage(imageIndex + (dx < 0 ? 1 : -1));
    touchX = touchY = null;
  }, {passive: true});

  /* ---------- Dialogs ---------- */
  document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => $(button.dataset.close).close()));
  document.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('click', event => {
    const b = dialog.getBoundingClientRect();
    if (event.target === dialog && (event.clientX < b.left || event.clientX > b.right || event.clientY < b.top || event.clientY > b.bottom)) dialog.close();
  }));
  [$('privacy-open'), $('footer-privacy')].forEach(button => button.addEventListener('click', () => $('privacy-dialog').showModal()));

  /* ---------- Analytics (opt-in, never on previews) ---------- */
  function storageRead() { try { return localStorage.getItem('servinta-analytics'); } catch { return null; } }
  function storageWrite(value) { try { localStorage.setItem('servinta-analytics', value); } catch { /* choice applies to this page only */ } }
  function allowAnalytics() {
    if (isPreview || analyticsEnabled) return;
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
    window.gtag('consent', 'update', {analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied'});
    window.gtag('js', new Date());
    window.gtag('config', GA_ID, {send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false, page_location: location.origin + location.pathname, page_referrer: ''});
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
    document.head.appendChild(script);
    analyticsEnabled = true;
    track('page_view', {page_location: location.origin + location.pathname, page_title: document.title});
  }
  $('analytics-accept').addEventListener('click', () => { storageWrite('accepted'); $('analytics-banner').hidden = true; allowAnalytics(); });
  $('analytics-reject').addEventListener('click', () => {
    storageWrite('rejected'); $('analytics-banner').hidden = true; analyticsEnabled = false;
    if (typeof window.gtag === 'function') window.gtag('consent', 'update', {analytics_storage: 'denied'});
  });
  if (isPreview) {
    $('analytics-preferences').hidden = true;
  } else {
    $('analytics-preferences').addEventListener('click', () => { $('analytics-banner').hidden = false; });
    const previousChoice = storageRead();
    if (previousChoice === 'accepted') allowAnalytics();
    else if (previousChoice !== 'rejected') $('analytics-banner').hidden = false;
  }

  updateCalculator();
})();
