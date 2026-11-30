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
    clearSelectedUnit();
    $('proyecto').value = button.dataset.inquiry;
    $('interes').value = topic;
    invalidateMessage();
    goToForm();
    track('inquiry_start', {project: button.dataset.inquiry, topic});
  }));

  /* ---------- Demonstration unit grid ----------
     Positions are illustrative and stable across visits (same formula as the
     previous version). They never model real inventory. Opening a unit,
     adding it to "Mi selección" or asking about it never changes its state. */
  const projectLabels = {bani2: 'Baní II', bani1: 'Baní I', azua: 'Azua'};
  const statusLabels = {free: 'Disponible', reserved: 'Reservada', sold: 'Vendida'};
  // Project photographs (not photographs of any individual unit).
  const projectPhotos = {
    bani2: [
      ['04', [640, 1024], 'Edificios de apartamentos del proyecto Baní II'],
      ['05', [640, 1024], 'Vista general del proyecto Baní II'],
      ['06', [640, 1024], 'Viviendas y avance de obra del proyecto Baní II'],
      ['07', [640, 1024], 'Avance de construcción del proyecto Baní II'],
      ['21', [640, 1024], 'Panorámica del proyecto Baní II en construcción'],
      ['20', [640, 800], 'Vista aérea del entorno del proyecto Baní II']
    ],
    bani1: [['08', [640, 800], 'Vista aérea del residencial Baní I']],
    azua: [['11', [640, 800], 'Vista aérea del proyecto de Azua']]
  };
  const MAX_SELECTION = 3;
  const grid = $('unit-grid');
  const sheet = $('unit-sheet');
  let gridProject = 'bani2', gridFilter = 'all', focusIndex = 0;
  let formRefs = [];      // references attached to the inquiry form
  let selection = [];     // "Mi selección" (max 3)
  let sheetUnit = null, sheetOpener = null;
  const refKey = r => `${r.project}#${r.number}`;
  const refText = r => `${projectLabels[r.project]} · #${r.number}`;
  const inSelection = r => selection.some(s => refKey(s) === refKey(r));
  const announce = text => { $('sr-status').textContent = ''; setTimeout(() => { $('sr-status').textContent = text; }, 30); };

  function projectData(key) {
    const card = document.querySelector(`[data-inventory-project="${key}"]`);
    return {total: Number(card.dataset.total), free: Number(card.dataset.free), reserved: Number(card.dataset.reserved), sold: Number(card.dataset.sold)};
  }
  function unitStatus(index, d) {
    const rank = (index * 137 + 37) % d.total;
    return rank < d.free ? 'free' : rank < d.free + d.reserved ? 'reserved' : 'sold';
  }
  function cells() { return [...grid.querySelectorAll('.unit-cell')]; }
  function cellFor(r) { return r.project === gridProject ? grid.querySelector(`.unit-cell[data-unit="${r.number}"]`) : null; }
  function setFocusable(index, focus = false) {
    const list = cells();
    if (!list.length) return;
    focusIndex = Math.max(0, Math.min(index, list.length - 1));
    list.forEach((c, i) => { c.tabIndex = i === focusIndex ? 0 : -1; });
    if (focus) { list[focusIndex].focus({preventScroll: true}); list[focusIndex].scrollIntoView({block: 'nearest'}); }
  }
  function decorateCell(cell) {
    if (cell.dataset.status !== 'free') return;
    const r = {project: gridProject, number: cell.dataset.unit};
    const picked = inSelection(r);
    const isRef = formRefs.some(f => refKey(f) === refKey(r));
    cell.classList.toggle('in-selection', picked);
    cell.classList.toggle('is-ref', isRef);
    cell.setAttribute('aria-label', `Vivienda ${r.number}, ${projectLabels[gridProject]}. Disponible en la demostración${picked ? '. En tu selección' : ''}. Ver ficha`);
  }
  function renderUnitGrid() {
    const d = projectData(gridProject);
    const label = projectLabels[gridProject];
    document.querySelectorAll('[data-count]').forEach(el => { el.textContent = d[el.dataset.count === 'all' ? 'total' : el.dataset.count]; });
    const fragment = document.createDocumentFragment();
    let shown = 0, firstFree = -1;
    for (let index = 0; index < d.total; index++) {
      const status = unitStatus(index, d);
      if (gridFilter !== 'all' && gridFilter !== status) continue;
      const number = String(index + 1).padStart(3, '0');
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = `unit-cell unit-${status}`;
      cell.dataset.unit = number;
      cell.dataset.status = status;
      cell.tabIndex = -1;
      if (status === 'free') {
        cell.setAttribute('aria-haspopup', 'dialog');
        if (firstFree < 0) firstFree = shown;
      } else {
        cell.setAttribute('aria-disabled', 'true');
        cell.setAttribute('aria-label', `Vivienda ${number}, ${label}. ${statusLabels[status]} en la demostración`);
      }
      cell.innerHTML = `<span class="unit-number">${number}</span><span class="unit-tag" aria-hidden="true">${status === 'free' ? 'Libre' : status === 'reserved' ? 'Reserv.' : 'Vendida'}</span><span class="unit-pick" aria-hidden="true">★</span>`;
      fragment.appendChild(cell);
      shown++;
    }
    grid.replaceChildren(fragment);
    cells().forEach(decorateCell);
    grid.setAttribute('aria-label', `Viviendas de demostración de ${label}`);
    const filterText = gridFilter === 'all' ? '' : ` · filtro: ${statusLabels[gridFilter].toLowerCase()}s`;
    $('unit-grid-summary').textContent = `${label} · ${d.free} disponibles · ${d.reserved} reservadas · ${d.sold} vendidas (recuento de referencia). Mostrando ${shown} de ${d.total} casillas${filterText}.`;
    $('unit-empty').hidden = shown !== 0;
    grid.hidden = shown === 0;
    grid.scrollTop = 0;
    setFocusable(Math.max(firstFree, 0));
  }
  function refreshCells() { cells().forEach(decorateCell); }
  function columns() {
    const list = cells();
    if (list.length < 2) return 1;
    const top = list[0].offsetTop;
    const n = list.findIndex(c => c.offsetTop !== top);
    return n === -1 ? list.length : n;
  }
  grid.addEventListener('click', event => {
    const cell = event.target.closest('.unit-cell');
    if (!cell) return;
    setFocusable(cells().indexOf(cell));
    if (cell.dataset.status === 'free') openSheet({project: gridProject, number: cell.dataset.unit}, cell);
  });
  grid.addEventListener('keydown', event => {
    const list = cells();
    const current = list.indexOf(document.activeElement);
    if (current < 0) return;
    const cols = columns();
    const moves = {ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols, Home: -current, End: list.length - 1 - current, PageDown: cols * 5, PageUp: -cols * 5};
    if (event.key in moves) { event.preventDefault(); setFocusable(current + moves[event.key], true); }
  });
  function setGridProject(key) {
    gridProject = key;
    document.querySelectorAll('[data-grid-project]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.gridProject === key)));
    renderUnitGrid();
  }
  document.querySelectorAll('[data-grid-project]').forEach(button => button.addEventListener('click', () => setGridProject(button.dataset.gridProject)));
  document.querySelectorAll('[data-filter]').forEach(button => button.addEventListener('click', () => {
    gridFilter = button.dataset.filter;
    document.querySelectorAll('[data-filter]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
    renderUnitGrid();
  }));

  /* ---------- Unit sheet (side panel on desktop, sheet on mobile) ---------- */
  function photoSrc(n, w) { return `assets/photo-${n}-${w}.webp`; }
  function showSheetPhoto(index) {
    const photos = projectPhotos[sheetUnit.project];
    const [n, widths, alt] = photos[index];
    const img = $('sheet-photo');
    img.src = photoSrc(n, widths[widths.length - 1]);
    img.srcset = widths.map(w => `${photoSrc(n, w)} ${w}w`).join(', ');
    img.alt = `${alt}. Fotografía del proyecto, no de esta vivienda.`;
    $('sheet-photo-count').textContent = photos.length > 1 ? `Foto ${index + 1} de ${photos.length}` : '';
    $('sheet-thumbs').querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-current', String(i === index)));
  }
  function updateSheetActions() {
    if (!sheetUnit || !sheet.open) return;
    const picked = inSelection(sheetUnit);
    const full = selection.length >= MAX_SELECTION;
    const add = $('sheet-add');
    add.textContent = picked ? 'Quitar de mi selección' : 'Añadir a mi selección';
    add.setAttribute('aria-pressed', String(picked));
    add.disabled = !picked && full;
    $('sheet-selection-note').textContent = picked
      ? `En tu selección (${selection.length} de ${MAX_SELECTION}).`
      : full ? `Tu selección está completa (${MAX_SELECTION} de ${MAX_SELECTION}). Quita una referencia para añadir otra.`
        : `Puedes guardar hasta ${MAX_SELECTION} referencias para consultarlas juntas (${selection.length} de ${MAX_SELECTION}).`;
  }
  function openSheet(ref, opener) {
    sheetUnit = ref;
    sheetOpener = opener;
    $('sheet-project').textContent = projectLabels[ref.project];
    $('sheet-ref').textContent = `#${ref.number}`;
    $('sheet-title').textContent = `Vivienda ${ref.number} · ${projectLabels[ref.project]}`;
    const photos = projectPhotos[ref.project];
    $('sheet-thumbs').replaceChildren(...photos.map(([n, , alt], i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sheet-thumb';
      b.setAttribute('aria-label', `Ver foto ${i + 1} del proyecto: ${alt}`);
      b.innerHTML = `<img src="${photoSrc(n, 640)}" alt="" loading="lazy" decoding="async">`;
      b.addEventListener('click', () => showSheetPhoto(i));
      return b;
    }));
    $('sheet-thumbs').hidden = photos.length < 2;
    showSheetPhoto(0);
    sheet.showModal();
    updateSheetActions();
    $('sheet-title').focus();
    track('unit_sheet_open', {project: projectLabels[ref.project]});
  }
  sheet.addEventListener('close', () => {
    if (sheet.open) return; // reopened before this event was delivered
    const r = sheetUnit;
    if (sheet.dataset.keepFocus === 'true') { delete sheet.dataset.keepFocus; return; }
    const target = (r && cellFor(r)) || sheetOpener;
    if (target && document.contains(target)) target.focus({preventScroll: true});
  });
  $('sheet-info').addEventListener('click', () => {
    const r = sheetUnit;
    if (!r) return;
    sheet.dataset.keepFocus = 'true';
    sheet.close();
    attachRefsToForm([r], 'unit_information_start');
  });
  $('sheet-add').addEventListener('click', () => {
    const r = sheetUnit;
    if (!r) return;
    if (inSelection(r)) removeFromSelection(r);
    else addToSelection(r);
    updateSheetActions();
  });

  /* ---------- Mi selección (max 3, never reserves) ---------- */
  function addToSelection(r) {
    if (inSelection(r) || selection.length >= MAX_SELECTION) return;
    selection.push({...r});
    renderSelection();
    announce(`${refText(r)} añadida a tu selección (${selection.length} de ${MAX_SELECTION}).`);
    track('selection_add', {project: projectLabels[r.project], size: selection.length});
  }
  function removeFromSelection(r) {
    selection = selection.filter(s => refKey(s) !== refKey(r));
    renderSelection();
    announce(`${refText(r)} quitada de tu selección (${selection.length} de ${MAX_SELECTION}).`);
  }
  function renderSelection() {
    const bar = $('selection-bar');
    bar.hidden = selection.length === 0;
    document.body.classList.toggle('has-selection', selection.length > 0);
    $('selection-count').textContent = `${selection.length}/${MAX_SELECTION}`;
    $('selection-items').replaceChildren(...selection.map(r => {
      const li = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = refText(r);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'selection-remove';
      remove.setAttribute('aria-label', `Quitar ${projectLabels[r.project]}, referencia ${r.number}, de mi selección`);
      remove.textContent = '×';
      remove.addEventListener('click', () => {
        const idx = selection.findIndex(s => refKey(s) === refKey(r));
        removeFromSelection(r);
        const buttons = $('selection-items').querySelectorAll('.selection-remove');
        const next = buttons[Math.min(idx, buttons.length - 1)];
        if (next) next.focus(); else setFocusable(focusIndex, true);
      });
      li.append(label, remove);
      return li;
    }));
    refreshCells();
    updateSheetActions();
  }
  $('selection-consult').addEventListener('click', () => {
    if (!selection.length) return;
    attachRefsToForm(selection.map(r => ({...r})), 'selection_consult');
  });

  /* ---------- References attached to the form ---------- */
  function attachRefsToForm(refs, event) {
    formRefs = refs;
    const projects = [...new Set(refs.map(r => r.project))];
    $('proyecto').value = projectLabels[projects[0]];
    $('interes').value = 'Precios y disponibilidad';
    const list = $('unit-selection-list');
    list.replaceChildren(...refs.map(r => { const li = document.createElement('li'); li.textContent = `${refText(r)} (demostración)`; return li; }));
    $('unit-selection-label').textContent = refs.length === 1 ? 'Referencia de vivienda' : `${refs.length} referencias de vivienda`;
    $('unit-selection').hidden = false;
    refreshCells();
    invalidateMessage();
    goToForm();
    track(event, {projects: projects.map(p => projectLabels[p]).join(', '), size: refs.length});
  }
  function clearSelectedUnit() {
    formRefs = [];
    $('unit-selection').hidden = true;
    refreshCells();
    invalidateMessage();
  }
  $('clear-unit').addEventListener('click', () => { clearSelectedUnit(); $('nombre').focus(); });
  $('proyecto').addEventListener('change', () => {
    if (formRefs.length && !formRefs.some(r => projectLabels[r.project] === $('proyecto').value)) clearSelectedUnit();
  });
  $('back-to-grid').addEventListener('click', event => {
    event.preventDefault();
    const first = formRefs[0];
    if (first && first.project !== gridProject) setGridProject(first.project);
    $('disponibilidad').querySelector('.unit-explorer').scrollIntoView({behavior: scrollBehavior()});
    const target = first && cellFor(first);
    setFocusable(target ? cells().indexOf(target) : focusIndex, true);
  });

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
    const refProjects = [...new Set(formRefs.map(r => projectLabels[r.project]))];
    const interestLine = refProjects.length > 1 ? `Me interesan: ${refProjects.join(', ')}.` : `Me interesa: ${project}.`;
    const lines = [`Hola, equipo de Grupo Servinta. Soy ${name}.`, '', interestLine, `Quisiera conocer: ${topic}.`];
    if (place) lines.push(`Te escribo desde: ${place}.`);
    if (formRefs.length === 1) {
      const r = formRefs[0];
      lines.push('', `Referencia de vivienda: #${r.number} · ${projectLabels[r.project]}.`,
        'La elegí en la cuadrícula de demostración de la web. Entiendo que es ilustrativa: por favor, confirmadme a qué unidad real corresponde y si está disponible.');
    } else if (formRefs.length > 1) {
      lines.push('', 'Referencias de vivienda que me interesan:', ...formRefs.map(r => `• ${projectLabels[r.project]} · #${r.number}`),
        'Las elegí en la cuadrícula de demostración de la web. Entiendo que son ilustrativas: por favor, confirmadme a qué unidades reales corresponden y si están disponibles.');
    }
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

  renderUnitGrid();
  updateCalculator();
})();
