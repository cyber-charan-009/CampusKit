/* CampusKit's presentation layer. Calculators and datasets remain independent. */
(() => {
  'use strict';
  const $ = (selector, context = document) => context.querySelector(selector);
  const $$ = (selector, context = document) => [...context.querySelectorAll(selector)];
  const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');

  const THEME_KEY = 'campuskit-theme';
  const normalizeTheme = value => value === 'light' || value === 'dark' ? value : 'dark';
  function savedTheme() {
    try { return normalizeTheme(localStorage.getItem(THEME_KEY)); }
    catch { return 'dark'; }
  }
  function applyTheme(value) {
    const theme = normalizeTheme(value), root = document.documentElement;
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    root.style.backgroundColor = theme === 'dark' ? '#08090e' : '#dde3f0';
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.content = theme === 'dark' ? '#08090e' : '#dde3f0';
    $$('[data-theme-toggle]').forEach(button => {
      button.textContent = theme === 'dark' ? 'Light' : 'Dark';
      button.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
      button.setAttribute('aria-pressed', String(theme === 'dark'));
    });
  }
  // Runs as soon as this shared script executes; the head bootstrap uses the
  // same rule before stylesheets load, preventing either theme from flashing.
  applyTheme(savedTheme());
  function themeControls() {
    $$('[data-theme-toggle]').forEach(button => {
      if (button.dataset.ckThemeBound) return;
      button.dataset.ckThemeBound = 'true';
      button.addEventListener('click', () => {
        const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        try { localStorage.setItem(THEME_KEY, next); } catch { /* Theme still works for this visit. */ }
      });
    });
    window.addEventListener('storage', event => {
      if (event.key === THEME_KEY || event.key === null) applyTheme(event.newValue);
    });
  }


  /* One inert architectural backdrop for every CampusKit page. */
  function ambientBackground() {
    if ($('#ck-ambient-3d')) return;
    const body = document.body;
    const home = body.classList.contains('flagship-home');
    const categories = new Set(['predictors', 'career', 'studio', 'campus', 'editorial']);
    const path = location.pathname.toLowerCase();
    const inferCategory = () => {
      if (categories.has(body.dataset.category)) return body.dataset.category;
      if (/\/(?:jee|neet|kcet)-predictor\.html$/.test(path)) return 'predictors';
      if (/\/(?:resume-builder|cgpa-calculator)\.html$/.test(path)) return 'career';
      if (/\/(?:image-compressor|pdf-tools)\.html$/.test(path)) return 'studio';
      if (/\/(?:attendance|expense-splitter)\.html$/.test(path)) return 'campus';
      return 'editorial';
    };
    const category = inferCategory();
    const chapterCategories = { '01': 'predictors', '02': 'career', '03': 'studio', '04': 'campus' };
    const chapters = home ? $$('.story-chapter[data-chapter]') : [];
    const stage = document.createElement('div');
    stage.id = 'ck-ambient-3d';
    stage.setAttribute('aria-hidden', 'true');
    stage.setAttribute('inert', '');
    stage.dataset.scene = home ? 'hero' : category;
    stage.dataset.category = category;
    body.dataset.category = category;
    const rings = count => Array.from({length:count}, (_, i) => '<i class="ck-a-ring" style="--i:' + i + '"></i>').join('');
    const gutter = side => '<div class="ck-a-gutter ck-a-' + (side < 0 ? 'left' : 'right') + '" style="--side:' + side + '">' +
      '<div class="ck-a-polyhedron">' + Array.from({length:8}, (_, i) => '<i class="ck-a-face" style="--i:' + i + '"></i>').join('') + '</div>' +
      '<div class="ck-a-sculpture ck-a-compass">' + rings(3) + '</div>' +
      '<div class="ck-a-sculpture ck-a-rank">' + Array.from({length:4}, (_, i) => '<span class="ck-a-prism" style="--i:' + i + '">' + Array.from({length:3}, (_, j) => '<i class="ck-a-prism-face" style="--face:' + j + '"></i>').join('') + '</span>').join('') + '</div>' +
      '<div class="ck-a-sculpture ck-a-blueprint">' + Array.from({length:3}, (_, i) => '<span class="ck-a-sheet" style="--i:' + i + '"><i></i><i></i><i></i></span>').join('') + '</div>' +
      '<div class="ck-a-sculpture ck-a-aperture">' + rings(4) + '</div>' +
      '<div class="ck-a-sculpture ck-a-campus">' + rings(3) + '<b class="ck-a-coin" style="--i:0">₹</b><b class="ck-a-coin" style="--i:1">₹</b></div></div>';
    stage.innerHTML = '<div class="ck-a-aurora"><i class="ck-a-orb ck-a-orb-one"></i><i class="ck-a-orb ck-a-orb-two"></i></div>' +
      '<div class="ck-a-floor"><div class="ck-a-grid"></div></div><div class="ck-a-ceiling"><div class="ck-a-grid"></div></div>' +
      gutter(-1) + gutter(1) + '<div class="ck-a-center-shield"></div>';
    body.prepend(stage);
    body.classList.add('ck-ambient-ready');

    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    const compact = matchMedia('(max-width: 760px)');
    const lowPower = (navigator.deviceMemory && navigator.deviceMemory <= 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
    let motion = true, lite = false, frame = 0, previousTime = 0, lastPaint = 0, dirty = true;
    let current = { progress:0, scroll:0, x:0, y:0 };
    const target = { progress:0, scroll:0, x:0, y:0 };
    let metrics = { height:1, viewport:innerHeight };
    let activeScene = stage.dataset.scene;
    const painted = new Map();
    function setProperty(name, value) {
      if (painted.get(name) !== value) { stage.style.setProperty(name, value); painted.set(name, value); }
    }
    function paint() {
      setProperty('--scroll-progress', current.progress.toFixed(5));
      setProperty('--scroll-y', current.scroll.toFixed(2) + 'px');
      setProperty('--ck-a-rx', (-current.y * (lite ? 1 : 3)).toFixed(3) + 'deg');
      setProperty('--ck-a-ry', (current.x * (lite ? 1.5 : 5)).toFixed(3) + 'deg');
      setProperty('--ck-a-px', (current.x * (lite ? 5 : 18)).toFixed(2) + 'px');
      setProperty('--ck-a-py', (current.y * (lite ? 4 : 12)).toFixed(2) + 'px');
      setProperty('--ck-a-depth', (current.progress * (lite ? 24 : 60)).toFixed(2) + 'px');
      setProperty('--ck-a-hue', (current.progress * 9).toFixed(3) + 'deg');
    }
    function selectScene() {
      if (!home) return;
      let scene = 'hero';
      const focus = metrics.viewport * 0.42;
      chapters.forEach(chapter => {
        if (!chapter.hidden && chapter.getBoundingClientRect().top <= focus) {
          scene = chapterCategories[chapter.dataset.chapter] || 'hero';
        }
      });
      if (scene !== activeScene) {
        activeScene = scene;
        stage.dataset.scene = scene;
        stage.dataset.category = scene === 'hero' ? 'editorial' : scene;
        body.dataset.category = stage.dataset.category;
      }
    }
    function readScroll() {
      dirty = false;
      metrics.viewport = Math.max(1, innerHeight);
      metrics.height = Math.max(1, document.documentElement.scrollHeight - metrics.viewport);
      const y = Math.max(0, scrollY);
      target.scroll = motion ? y : 0;
      target.progress = motion ? clamp(y / metrics.height) : 0.35;
      selectScene();
    }
    function schedule() {
      if (!frame && !document.hidden) frame = requestAnimationFrame(animate);
    }
    function queue() { dirty = true; schedule(); }
    function animate(time) {
      frame = 0;
      if (document.hidden) { previousTime = lastPaint = 0; return; }
      if (dirty) readScroll();
      // Lite mode paints at most 30 fps during a short interpolation, then sleeps.
      if (motion && lite && lastPaint && time - lastPaint < 32) { schedule(); return; }
      const delta = previousTime ? Math.min(64, time - previousTime) : 16;
      previousTime = time;
      const damping = motion ? 1 - Math.exp(-delta / 110) : 1;
      let moving = false;
      for (const key of ['progress', 'scroll', 'x', 'y']) {
        const threshold = key === 'scroll' ? 0.25 : key === 'progress' ? 0.0001 : 0.001;
        current[key] += (target[key] - current[key]) * damping;
        if (Math.abs(target[key] - current[key]) <= threshold) current[key] = target[key];
        else moving = true;
      }
      paint(); lastPaint = time;
      if (moving || dirty) schedule();
      else previousTime = lastPaint = 0;
    }
    function preferences() {
      motion = !reducedMotion.matches && !connection?.saveData;
      lite = Boolean(compact.matches || !finePointer.matches || lowPower || connection?.saveData);
      stage.dataset.quality = lite ? 'lite' : 'full';
      stage.dataset.motion = motion ? 'full' : 'reduced';
      target.x = target.y = 0;
      dirty = true;
      readScroll();
      if (!motion) current = { progress:0.35, scroll:0, x:0, y:0 };
      paint(); schedule();
    }
    function resetPointer() { target.x = target.y = 0; schedule(); }
    window.addEventListener('pointermove', event => {
      if (!motion || lite || !finePointer.matches || event.pointerType === 'touch') return;
      target.x = clamp(event.clientX / Math.max(1, innerWidth) * 2 - 1, -1, 1);
      target.y = clamp(event.clientY / Math.max(1, innerHeight) * 2 - 1, -1, 1);
      schedule();
    }, {passive:true});
    document.documentElement.addEventListener('pointerleave', resetPointer, {passive:true});
    window.addEventListener('blur', resetPointer);
    window.addEventListener('scroll', () => { if (motion || home) queue(); }, {passive:true});
    window.addEventListener('resize', () => { preferences(); queue(); }, {passive:true});
    reducedMotion.addEventListener('change', preferences);
    finePointer.addEventListener('change', preferences);
    compact.addEventListener('change', preferences);
    connection?.addEventListener?.('change', preferences);
    if ('IntersectionObserver' in window && chapters.length) {
      const observer = new IntersectionObserver(queue, {rootMargin:'-12% 0px -32% 0px',threshold:[0,0.2,0.5,0.8,1]});
      chapters.forEach(chapter => observer.observe(chapter));
    }
    if ('ResizeObserver' in window) new ResizeObserver(queue).observe(body);
    // Search hides chapter sections. Re-evaluate the active palette without
    // coupling this ambient layer to the existing search or calculator logic.
    if (home) new MutationObserver(queue).observe(body, {attributes:true,attributeFilter:['class']});
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { if (frame) cancelAnimationFrame(frame); frame = 0; previousTime = lastPaint = 0; }
      else { resetPointer(); queue(); }
    });
    window.addEventListener('pageshow', queue);
    preferences();
  }

  function storytelling() {
    const home = document.body.classList.contains('flagship-home');
    const chapters = $$('.story-chapter[data-chapter]');
    const stages = $$('.hero-stage, .art-stage');
    const cards = $$('.chapter-tool');
    const revealables = $$('.reveal, .chapter-tool');
    const tiltNodes = [...new Set([...stages, ...cards])];
    const tilts = new Map();
    let frame = 0;
    let dirtyScroll = true;
    let lastTime = 0;

    function paintScroll() {
      dirtyScroll = false;
      const viewport = window.innerHeight;
      const available = document.documentElement.scrollHeight - viewport;
      document.body.style.setProperty('--scroll-p', (available > 0 ? clamp(scrollY / available) : 0).toFixed(4));
      stages.forEach(stage => {
        const rect = stage.getBoundingClientRect();
        const progress = stage.classList.contains('hero-stage')
          ? clamp(scrollY / Math.max(viewport * 0.7, rect.height))
          : clamp((viewport - rect.top) / (viewport + rect.height));
        stage.style.setProperty('--scroll-p', (reducedMotion.matches ? 0.5 : progress).toFixed(4));
      });
      let current = chapters.find(chapter => !chapter.hidden);
      let closest = Infinity;
      chapters.filter(chapter => !chapter.hidden).forEach(chapter => {
        const rect = chapter.getBoundingClientRect();
        const progress = clamp((viewport - rect.top) / (viewport + rect.height));
        chapter.style.setProperty('--scroll-p', (reducedMotion.matches ? 0.5 : progress).toFixed(4));
        chapter.style.setProperty('--chapter-p', progress.toFixed(4));
        const distance = rect.top <= 150 && rect.bottom > 150 ? 0 : Math.abs(rect.top - 150);
        if (distance < closest) { closest = distance; current = chapter; }
      });
      if (home && current) {
        document.body.dataset.activeChapter = current.dataset.chapter;
        $$('[data-chapter-link]').forEach(link => {
          const active = link.dataset.chapterLink === current.dataset.chapter || link.getAttribute('href') === '#' + current.id;
          if (active) link.setAttribute('aria-current', 'location');
          else link.removeAttribute('aria-current');
        });
      }
    }

    function animate(time) {
      frame = 0;
      if (document.hidden) { lastTime = 0; return; }
      if (dirtyScroll) paintScroll();
      const delta = lastTime ? Math.min(64, time - lastTime) : 16;
      lastTime = time;
      const damping = 1 - Math.exp(-delta / 68);
      let moving = false;
      tilts.forEach((state, element) => {
        state.x += (state.targetX - state.x) * damping;
        state.y += (state.targetY - state.y) * damping;
        if (Math.abs(state.targetX - state.x) + Math.abs(state.targetY - state.y) < 0.015) {
          state.x = state.targetX; state.y = state.targetY;
        } else moving = true;
        element.style.setProperty('--tilt-x', state.x.toFixed(3) + 'deg');
        element.style.setProperty('--tilt-y', state.y.toFixed(3) + 'deg');
        if (!state.x && !state.y && !state.targetX && !state.targetY) tilts.delete(element);
      });
      if (moving || dirtyScroll) frame = requestAnimationFrame(animate);
      else lastTime = 0;
    }
    function schedule() { if (!frame && !document.hidden) frame = requestAnimationFrame(animate); }
    function queueScroll() { dirtyScroll = true; schedule(); }
    function resetTilt() {
      tilts.clear();
      tiltNodes.forEach(node => { node.style.setProperty('--tilt-x', '0deg'); node.style.setProperty('--tilt-y', '0deg'); });
      queueScroll();
    }

    tiltNodes.forEach(element => {
      const reset = () => {
        const state = tilts.get(element);
        if (state) { state.targetX = 0; state.targetY = 0; schedule(); }
      };
      element.addEventListener('pointermove', event => {
        if (reducedMotion.matches || !finePointer.matches || event.pointerType === 'touch') return;
        const rect = element.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const reach = element.classList.contains('chapter-tool') ? 6 : 12;
        const state = tilts.get(element) || { x: 0, y: 0, targetX: 0, targetY: 0 };
        state.targetX = -clamp((event.clientY - rect.top) / rect.height - 0.5, -0.5, 0.5) * reach;
        state.targetY = clamp((event.clientX - rect.left) / rect.width - 0.5, -0.5, 0.5) * reach;
        tilts.set(element, state); schedule();
      }, { passive: true });
      element.addEventListener('pointerleave', reset, { passive: true });
      element.addEventListener('pointercancel', reset, { passive: true });
    });

    if ('IntersectionObserver' in window && !reducedMotion.matches) {
      document.documentElement.classList.add('js-reveal');
      const observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
          entry.target.classList.toggle('is-approaching', entry.isIntersecting);
          if (entry.isIntersecting) entry.target.classList.add('is-visible');
        });
      }, { rootMargin: '0px 0px 100px 0px', threshold: 0.08 });
      revealables.forEach(element => observer.observe(element));
    } else revealables.forEach(element => element.classList.add('is-visible', 'is-approaching'));

    reducedMotion.addEventListener('change', () => {
      resetTilt();
      if (reducedMotion.matches) revealables.forEach(element => element.classList.add('is-visible', 'is-approaching'));
    });
    finePointer.addEventListener('change', resetTilt);
    window.addEventListener('scroll', queueScroll, { passive: true });
    window.addEventListener('resize', queueScroll, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { if (frame) cancelAnimationFrame(frame); frame = 0; lastTime = 0; }
      else queueScroll();
    });

    const search = $('#tool-search');
    if (home && search && cards.length) {
      const status = $('#search-status');
      const clear = $('#search-clear');
      const normalize = value => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const searchable = new Map(cards.map(card => [card, normalize([card.dataset.toolName, card.dataset.search, card.dataset.tool, card.textContent].join(' '))]));
      function filter() {
        const query = normalize(search.value.trim());
        document.body.classList.toggle('is-searching', Boolean(query));
        const terms = query.split(/\s+/).filter(Boolean);
        let count = 0;
        cards.forEach(card => { card.hidden = !terms.every(term => searchable.get(card).includes(term)); if (!card.hidden) count++; });
        chapters.forEach(chapter => { chapter.hidden = !cards.some(card => chapter.contains(card) && !card.hidden); });
        if (status) {
          status.setAttribute('role', 'status');
          status.textContent = query ? count ? `${count} ${count === 1 ? 'tool' : 'tools'} found for “${search.value.trim()}”.` : 'No matching tools. Try “rank”, “PDF”, “grades” or “attendance”.' : `${cards.length} free tools. Choose your next step.`;
        }
        const empty = $('#tool-empty');
        if (empty) empty.hidden = count > 0;
        if (clear) clear.hidden = !search.value;
        const jump = $('#chapter-jump');
        if (jump) [...jump.options].forEach(option => {
          const chapter = document.getElementById(option.value.replace(/^#/, '')) || chapters.find(item => item.dataset.chapter === option.value);
          if (chapter) option.disabled = chapter.hidden;
        });
        queueScroll();
      }
      search.addEventListener('input', filter);
      search.addEventListener('search', filter);
      document.addEventListener('click', event => {
        const link = event.target.closest('a[href^="#chapter-"]');
        if (link && search.value) { search.value = ''; filter(); }
      });
      const reset = () => { search.value = ''; filter(); search.focus(); };
      clear?.addEventListener('click', reset);
      search.addEventListener('keydown', event => {
        if (event.key === 'Escape' && search.value) { event.preventDefault(); reset(); }
        if (event.key === 'Enter') { event.preventDefault(); $('#chapters')?.scrollIntoView({ behavior: reducedMotion.matches ? 'instant' : 'smooth', block: 'start' }); }
      });
      filter();
    }
    $('#chapter-jump')?.addEventListener('change', event => {
      const value = event.target.value.replace(/^#/, '');
      const destination = document.getElementById(value) || chapters.find(chapter => chapter.dataset.chapter === value);
      if (destination && !destination.hidden) destination.scrollIntoView({ behavior: reducedMotion.matches ? 'instant' : 'smooth', block: 'start' });
    });
    queueScroll();
  }

  function tactileOptions() {
    const ids = ['image-preset', 'image-ratio', 'formula', 'jee-exam', 'jee-input-mode', 'jee-shift', 'neet-input-mode', 'kcet-exam', 'kcet-input-mode'];
    const icons = { 'image-preset': '▧', 'image-ratio': '⌗', formula: 'ƒ', 'jee-exam': '↗', 'jee-input-mode': '◎', 'jee-shift': '≋', 'neet-input-mode': '◎', 'kcet-exam': '↗', 'kcet-input-mode': '◎' };
    const syncs = [];
    ids.forEach(id => {
      const select = document.getElementById(id);
      if (!(select instanceof HTMLSelectElement) || select.multiple || select.options.length > 9) return;
      const group = document.createElement('div');
      group.className = 'visual-options'; group.dataset.selectId = id;
      group.setAttribute('role', 'group');
      const label = $$('label').find(item => item.htmlFor === id);
      if (label) { label.id ||= id + '-visual-label'; group.setAttribute('aria-labelledby', label.id); }
      else group.setAttribute('aria-label', 'Quick choices for ' + id.replace(/-/g, ' '));
      select.insertAdjacentElement('afterend', group);
      select.classList.add('has-visual-options');
      function sync() {
        const options = [...select.options];
        const signature = options.map(option => [option.value, option.textContent, option.disabled, option.hidden].join('|')).join('\n');
        if (group.dataset.signature !== signature) {
          group.replaceChildren();
          options.forEach(option => {
            const button = document.createElement('button');
            button.type = 'button'; button.className = 'visual-option'; button.dataset.value = option.value;
            const icon = document.createElement('span'); icon.className = 'visual-option-icon'; icon.setAttribute('aria-hidden', 'true'); icon.textContent = icons[id];
            const text = document.createElement('span'); text.textContent = option.textContent;
            button.append(icon, text); group.append(button);
          });
          group.dataset.signature = signature;
        }
        [...group.children].forEach((button, index) => {
          const option = options[index];
          button.disabled = select.disabled || option.disabled;
          button.hidden = option.hidden;
          button.setAttribute('aria-pressed', String(option.selected));
          button.classList.toggle('is-selected', option.selected);
          if (id === 'image-ratio') {
            const exam = $('#image-preset')?.value;
            const recommended = exam === 'custom' ? 'original' : ['signature', 'kea-sign'].includes(exam) ? 'custom' : 'passport';
            button.classList.toggle('is-recommended', option.value === recommended);
            button.title = option.value === recommended ? 'Recommended starting ratio for the selected preset' : '';
          }
        });
      }
      group.addEventListener('click', event => {
        const button = event.target.closest('button[data-value]');
        if (!button || button.disabled || select.disabled || select.value === button.dataset.value) return;
        select.value = button.dataset.value;
        select.dispatchEvent(new Event('input', { bubbles: true }));
        select.dispatchEvent(new Event('change', { bubbles: true }));
        syncs.forEach(update => update());
      });
      select.addEventListener('change', () => queueMicrotask(() => syncs.forEach(update => update())));
      select.form?.addEventListener('reset', () => setTimeout(() => syncs.forEach(update => update()), 0));
      new MutationObserver(sync).observe(select, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'hidden', 'selected', 'label'] });
      syncs.push(sync); sync();
    });
  }

  function imageReductionBadge() {
    const result = $('#compress-result');
    if (!result) return;
    const badge = document.createElement('div'); badge.className = 'studio-reduction-badge'; badge.hidden = true;
    badge.setAttribute('aria-live', 'polite');
    $('#image-after-meta')?.closest('figure')?.prepend(badge);
    const refresh = () => {
      const match = result.textContent.match(/(\d+(?:\.\d+)?)%\s+(smaller|larger)/i);
      badge.hidden = !match;
      if (match) { badge.textContent = match[2].toLowerCase() === 'smaller' ? '↓ ' + match[1] + '% file size' : '↑ ' + match[1] + '% file size'; badge.dataset.direction = match[2].toLowerCase(); }
    };
    new MutationObserver(refresh).observe(result, { childList: true, subtree: true, characterData: true });
    refresh();
  }

  function pdfPagePreviews() {
    const input = $('#split-file'), list = $('#pdf-page-list');
    if (!input || !list) return;
    const toolbar = document.createElement('div'); toolbar.className = 'pdf-thumbnail-toolbar';
    const button = document.createElement('button'); button.type = 'button'; button.id = 'pdf-load-previews'; button.className = 'button secondary'; button.disabled = true; button.textContent = 'Load page previews';
    const status = document.createElement('p'); status.id = 'pdf-preview-status'; status.className = 'small'; status.setAttribute('role', 'status');
    status.textContent = 'Optional visual previews load Mozilla PDF.js from a CDN. Your PDF stays in this browser.';
    toolbar.append(button, status); list.before(toolbar);
    const base = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/';
    let libraryPromise, sourceFile, loadingTask, pdf, version = 0, generation = 0;
    let enabled = false, rendering = false, renderTask, pending = [];
    const cache = new Map();
    const getLibrary = () => libraryPromise ||= import(base + 'legacy/build/pdf.min.mjs').then(library => {
      library.GlobalWorkerOptions.workerSrc = base + 'legacy/build/pdf.worker.min.mjs';
      return library;
    }).catch(error => { libraryPromise = null; throw error; });
    const visibleObserver = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
      entries.forEach(entry => { if (entry.isIntersecting) { visibleObserver.unobserve(entry.target); enqueue(entry.target); } });
    }, { root: list, rootMargin: '160px', threshold: 0.01 }) : null;

    function cancelRendering() {
      generation++; pending = []; visibleObserver?.disconnect();
      try { renderTask?.cancel(); } catch { /* A finished render has nothing to cancel. */ }
    }
    function registerCards() {
      cancelRendering();
      if (!enabled || !pdf) return;
      $$('.ut-page-card', list).forEach(card => visibleObserver ? visibleObserver.observe(card) : enqueue(card));
    }
    function enqueue(card) {
      if (!enabled || !pdf || !card.isConnected || $('.pdf-page-thumbnail', card) || pending.includes(card)) return;
      pending.push(card); drain();
    }
    function remember(key, image) {
      cache.delete(key); cache.set(key, image);
      if (cache.size > 48) cache.delete(cache.keys().next().value);
    }
    async function drain() {
      if (rendering) return;
      rendering = true;
      try {
        while (pending.length && enabled && pdf) {
          const card = pending.shift(), paper = $('.ut-page-paper', card);
          const index = Number($('[data-rotate-page]', card)?.dataset.rotatePage);
          const turn = Number.parseFloat(paper?.style.getPropertyValue('--page-turn')) || 0;
          if (!paper || !card.isConnected || !Number.isInteger(index) || index < 0 || index >= pdf.numPages) continue;
          const stamp = generation, run = version, documentRef = pdf, key = index + ':' + turn;
          try {
            const canvas = document.createElement('canvas'); canvas.className = 'pdf-page-thumbnail'; canvas.setAttribute('aria-hidden', 'true');
            const cached = cache.get(key);
            if (cached) {
              canvas.width = cached.width; canvas.height = cached.height;
              canvas.getContext('2d').putImageData(cached, 0, 0);
            } else {
              const page = await documentRef.getPage(index + 1);
              if (stamp !== generation || run !== version) continue;
              const raw = page.getViewport({ scale: 1, rotation: turn });
              const viewport = page.getViewport({ scale: Math.min(1, 220 / Math.max(raw.width, raw.height)), rotation: turn });
              canvas.width = Math.max(1, Math.ceil(viewport.width)); canvas.height = Math.max(1, Math.ceil(viewport.height));
              const context = canvas.getContext('2d', { alpha: false });
              if (!context) throw new Error('Canvas is unavailable.');
              renderTask = page.render({ canvasContext: context, canvas, viewport, background: 'rgb(255,255,255)' });
              await renderTask.promise; renderTask = null;
              if (stamp === generation && run === version) remember(key, context.getImageData(0, 0, canvas.width, canvas.height));
              page.cleanup();
            }
            if (stamp !== generation || run !== version || !paper.isConnected) continue;
            paper.replaceChildren(canvas); paper.classList.add('has-thumbnail');
          } catch (error) {
            if (error?.name !== 'RenderingCancelledException' && run === version) {
              status.textContent = 'Some pages could not be previewed. Page labels and PDF editing still work; check the downloaded file.';
            }
          }
        }
      } finally { rendering = false; if (pending.length && enabled && pdf) drain(); }
    }
    new MutationObserver(registerCards).observe(list, { childList: true });
    input.addEventListener('change', () => {
      version++; enabled = false; cancelRendering(); cache.clear(); sourceFile = input.files?.[0] || null;
      const oldTask = loadingTask; loadingTask = null; pdf = null;
      if (oldTask) Promise.resolve(oldTask.destroy()).catch(() => {});
      button.disabled = !sourceFile || sourceFile.size > 100 * 1024 * 1024;
      button.removeAttribute('aria-busy'); button.textContent = 'Load page previews';
      status.textContent = sourceFile ? 'Load optional visual thumbnails after the source PDF is ready. File contents stay on your device.' : 'Optional visual previews load Mozilla PDF.js from a CDN. Your PDF stays in this browser.';
    });
    button.addEventListener('click', async () => {
      const file = sourceFile;
      if (!file || button.disabled) return;
      const run = version;
      button.disabled = true; button.setAttribute('aria-busy', 'true'); button.textContent = 'Loading previews…';
      status.textContent = 'Loading the preview library, then rendering PDF pages locally…';
      try {
        const library = await getLibrary();
        if (run !== version) return;
        const data = new Uint8Array(await file.arrayBuffer());
        if (run !== version) return;
        loadingTask = library.getDocument({ data, isEvalSupported: false, useWorkerFetch: false, cMapUrl: base + 'cmaps/', cMapPacked: true, standardFontDataUrl: base + 'standard_fonts/', wasmUrl: base + 'wasm/' });
        const doc = await loadingTask.promise;
        if (run !== version) { await doc.destroy(); return; }
        pdf = doc; enabled = true; button.textContent = 'Page previews enabled';
        status.textContent = `${doc.numPages} pages available. Thumbnails render as you scroll; rotate and remove controls work as usual.`;
        registerCards();
      } catch {
        if (run === version) {
          enabled = false; button.disabled = false; button.textContent = 'Retry page previews';
          status.textContent = 'Visual previews are unavailable. The library may be blocked, this browser may be unsupported, or the PDF may need a password. Page labels and PDF editing remain available.';
        }
      } finally { if (run === version) button.removeAttribute('aria-busy'); }
    });
    window.addEventListener('pagehide', event => {
      if (event.persisted) return;
      enabled = false; cancelRendering(); cache.clear();
      if (loadingTask) Promise.resolve(loadingTask.destroy()).catch(() => {});
    });
  }

  async function copy(text) {
    try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return; } } catch { /* Use selection fallback. */ }
    const active = document.activeElement;
    const area = document.createElement('textarea'); area.value = text; area.readOnly = true;
    area.style.cssText = 'position:fixed;top:0;left:-9999px;opacity:0';
    document.body.append(area); area.select(); area.setSelectionRange(0, area.value.length);
    const copied = document.execCommand('copy'); area.remove(); active?.focus();
    if (!copied) throw new Error('Copy is unavailable. Please select the email address and copy it.');
  }
  function contactDraft() {
    const form = $('#contact-draft-form[data-contact-draft]');
    const status = $('#contact-status');
    $$('[data-copy-email]').forEach(button => {
      button.addEventListener('click', async () => {
        const original = button.textContent;
        try {
          await copy(button.dataset.copyEmail || 'charansais490@gmail.com');
          button.textContent = 'Email copied';
          if (status) status.textContent = 'Email address copied. Paste it into your email app.';
          setTimeout(() => { button.textContent = original; }, 2200);
        } catch (error) { if (status) status.textContent = error.message; }
      });
    });
    form?.addEventListener('submit', event => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const value = id => (document.getElementById(id)?.value || '').trim();
      const name = value('contact-name'), email = value('contact-email'), topic = value('contact-topic'), message = value('contact-message');
      if (message.length < 10) { if (status) status.textContent = 'Please describe your question or issue in at least 10 characters.'; $('#contact-message')?.focus(); return; }
      const subject = topic || 'CampusKit · Website feedback';
      const body = `Name: ${name}\nReply email: ${email}\nTopic: ${topic}\n\n${message}\n\nSent using CampusKit's local email draft form.`;
      const link = document.createElement('a');
      link.href = 'mailto:charansais490@gmail.com?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
      document.body.append(link); link.click(); link.remove();
      if (status) status.textContent = 'Your email app was requested. Review and send the draft there. Nothing has been submitted by this form; if no app opens, copy the email address and send your message manually.';
    });
  }

  function navigation() {
    const menus = $$('.trust-menu');
    menus.forEach(menu => {
      menu.addEventListener('toggle', () => { if (menu.open) menus.forEach(other => { if (other !== menu) other.open = false; }); });
    });
    document.addEventListener('pointerdown', event => menus.forEach(menu => { if (!menu.contains(event.target)) menu.open = false; }));
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      const open = menus.find(menu => menu.open);
      if (open) { open.open = false; $('summary', open)?.focus(); }
    });
    const button = $('[data-nav-toggle]');
    const navigation = button?.getAttribute('aria-controls') ? document.getElementById(button.getAttribute('aria-controls')) : null;
    if (!button || !navigation) return;
    const close = () => { button.setAttribute('aria-expanded', 'false'); navigation.classList.remove('is-open'); };
    button.addEventListener('click', () => { const open = button.getAttribute('aria-expanded') !== 'true'; button.setAttribute('aria-expanded', String(open)); navigation.classList.toggle('is-open', open); });
    navigation.addEventListener('click', event => { if (event.target.closest('a')) close(); });
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && button.getAttribute('aria-expanded') === 'true') { close(); button.focus(); } });
    document.addEventListener('click', event => { if (!navigation.contains(event.target) && !button.contains(event.target)) close(); });
  }

  function ready() {
    themeControls(); ambientBackground(); storytelling(); tactileOptions(); imageReductionBadge(); pdfPagePreviews(); contactDraft(); navigation();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready, { once: true });
  else ready();
})();
