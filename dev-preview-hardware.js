/* Portable preview hardware. Keep copies identical; source: Dev Tools shared/. */
(() => {
  const shapes = {
    none: { width: 0, height: 0, gap: 0, safe: 0 },
    notch: { width: 154, height: 31, gap: 0, safe: 50 },
    island: { width: 126, height: 36, gap: 11, safe: 62 },
    punch: { width: 13, height: 13, gap: 10, safe: 36 },
  };
  function geometry({ kind = 'none', home = false, rotated = false, width, height } = {}) {
    if (!Object.hasOwn(shapes, kind)) throw new Error(`Unknown cutout: ${kind}`);
    const shape = { ...shapes[kind] };
    if (kind !== 'none') {
      if (Number(width) > 0) shape.width = Math.min(400, Number(width));
      if (Number(height) > 0) shape.height = Math.min(200, Number(height));
      shape.safe = Math.max(shape.safe, shape.gap + shape.height + 12);
    }
    return { kind, home, rotated, ...shape, insets: rotated
      ? { top: 0, right: shape.safe, bottom: home ? 21 : 0, left: shape.safe }
      : { top: shape.safe, right: 0, bottom: home ? 34 : 0, left: 0 } };
  }
  function fitScale(availableWidth, availableHeight, naturalWidth, naturalHeight, cabinet = false) {
    const longest = Math.max(naturalWidth, naturalHeight);
    const value = cabinet ? Math.min(1, availableWidth / naturalWidth, availableHeight / naturalHeight)
      : Math.min(1, availableWidth / longest, availableHeight / longest);
    return Math.floor(Math.max(0.0001, value) * 10000) / 10000;
  }
  const api = { geometry, fitScale, rotated: false };
  globalThis.PreviewHardware = api;
  if (typeof document === 'undefined') return;
  const preset = document.querySelector('#preset');
  const device = document.querySelector('#device');
  let frame = (document.querySelector('#app-preview') || document.querySelector('iframe#preview'));
  if (!preset || !device || !frame) return;
  const style = document.createElement('style');
  style.textContent = `
    .preview-hardware { position: absolute; z-index: 100; pointer-events: none; overflow: hidden; border-radius: 15px; }
    .preview-hardware .screen-cutout, .preview-hardware .home-indicator { position: absolute; z-index: 1; margin: 0; background: #050506; opacity: 1; transition: none; box-shadow: none; }
    .preview-hardware .screen-cutout { pointer-events: auto; border-radius: 999px; }
    .preview-hardware .screen-cutout.notch { border-radius: 0 0 18px 18px; }
    .preview-hardware .screen-cutout.notch.landscape { border-radius: 0 18px 18px 0; }
    .preview-hardware .home-indicator { bottom: 7px; left: 50%; width: 126px; height: 5px; border-radius: 999px; transform: translateX(-50%); }
    .preview-hardware [hidden], .preview-hardware[hidden] { display: none !important; }
    .device:not(.cabinet) { background: transparent; border: 0; outline: 0; box-shadow: none; }
    .device:not(.cabinet) iframe { background: #080808; border: 0 !important; outline: 0; box-shadow: none !important; border-radius: 0; color-scheme: light; }
    .preview-display { width: 100%; height: 100%; }
    .device:not(.cabinet) .preview-display { position: relative; overflow: hidden; border-radius: 15px; background: transparent; isolation: isolate; }
    .preview-edge-mask { position: absolute; z-index: 99; pointer-events: none; border: 4px solid var(--preview-canvas, #10131a); border-radius: 17px; box-sizing: border-box; }
    .preview-edge-mask[hidden] { display: none !important; }
    .device.current-device .preview-display { border-radius: 0; clip-path: none; }
    .device:not(.cabinet) .app-screen { outline: 0; box-shadow: none; }
    .preview-hardware-status { display: block; font-size: 9pt; color: #aeb8ca; }
    .preview-hardware-status.warning { color: #ffb36a; }
  `;
  document.head.append(style);
  // Trim the composited iframe fringe without changing its CSS viewport dimensions.
  const display = document.createElement('div');
  display.className = 'preview-display';
  const edgeMask = document.createElement('div');
  edgeMask.className = 'preview-edge-mask';
  edgeMask.setAttribute('aria-hidden', 'true');
  edgeMask.style.setProperty('--preview-canvas', getComputedStyle(document.body).backgroundColor);
  device.append(edgeMask);
  frame.before(display);
  display.append(frame);
  const layer = document.createElement('div');
  layer.className = 'preview-hardware';
  layer.setAttribute('aria-hidden', 'true');
  const cutout = document.querySelector('#screen-cutout') || document.createElement('div');
  const homeIndicator = document.querySelector('#home-indicator') || document.createElement('div');
  cutout.id = 'screen-cutout'; homeIndicator.id = 'home-indicator';
  layer.append(cutout, homeIndicator);
  device.append(layer);
  const status = document.createElement('span');
  status.className = 'preview-hardware-status';
  status.setAttribute('role', 'status');
  document.querySelector('#dimensions')?.after(status);
  let active;
  const originalProperties = new WeakMap();
  const edges = ['top', 'right', 'bottom', 'left'];
  const properties = [...edges.flatMap(edge => [`--safe-area-${edge}`, `--safe-area-inset-${edge}`]), '--display-cutout-width'];
  function insetDocuments(doc, insets, simulated, seen = new Set()) {
    if (!doc || seen.has(doc) || !doc.documentElement) return;
    seen.add(doc);
    const root = doc.documentElement;
    if (!originalProperties.has(root)) originalProperties.set(root, properties.map(name => [name, root.style.getPropertyValue(name), root.style.getPropertyPriority(name)]));
    if (simulated) for (const edge of edges) {
      root.style.setProperty(`--safe-area-${edge}`, `${insets[edge]}px`);
      root.style.setProperty(`--safe-area-inset-${edge}`, `${insets[edge]}px`);
    } else for (const [name, value, priority] of originalProperties.get(root)) {
      if (value) root.style.setProperty(name, value, priority);
      else root.style.removeProperty(name);
    }
    if (simulated) root.style.setProperty('--display-cutout-width', `${insets.top > 0 ? active.width : 0}px`);
    for (const child of doc.querySelectorAll('iframe')) {
      try {
        const r = child.getBoundingClientRect();
        const clamp = (value, limit) => Math.max(0, Math.min(limit, value));
        const childInsets = {
          top: clamp(insets.top - r.top - child.clientTop, child.clientHeight),
          left: clamp(insets.left - r.left - child.clientLeft, child.clientWidth),
          right: clamp(insets.right - (root.clientWidth - r.right) - child.clientLeft, child.clientWidth),
          bottom: clamp(insets.bottom - (root.clientHeight - r.bottom) - child.clientTop, child.clientHeight),
        };
        insetDocuments(child.contentDocument, childInsets, simulated, seen);
      } catch { /* Cross-origin frames cannot be inspected. */ }
    }
  }
  function positionLayer() {
    // Use layout offsets, not screen pixels: the surrounding shell may be scaled.
    let x = 0, y = 0, node = frame;
    while (node && node !== device) { x += node.offsetLeft; y += node.offsetTop; node = node.offsetParent; }
    Object.assign(layer.style, { left: `${x}px`, top: `${y}px`, width: `${frame.clientWidth}px`, height: `${frame.clientHeight}px` });
    Object.assign(edgeMask.style, { left: `${x - 2}px`, top: `${y - 2}px`, width: `${frame.clientWidth + 4}px`, height: `${frame.clientHeight + 4}px` });
  }
  function apply() {
    const option = preset.selectedOptions[0];
    const custom = preset.value === 'custom';
    const native = preset.value === 'current';
    const cabinet = option?.hasAttribute('data-cabinet') || device.classList.contains('cabinet');
    const kind = native || cabinet ? 'none' : custom
      ? document.querySelector('#custom-cutout')?.value || 'none' : option?.dataset.cutout || 'none';
    active = geometry({ kind, home: !native && !cabinet && !!option?.hasAttribute('data-home-indicator'), rotated: api.rotated,
      width: custom ? document.querySelector('#cutout-width')?.value : undefined,
      height: custom ? document.querySelector('#cutout-height')?.value : undefined });
    layer.hidden = native || cabinet;
    edgeMask.hidden = native || cabinet;
    cutout.hidden = kind === 'none';
    cutout.className = `screen-cutout ${kind}${api.rotated ? ' landscape' : ''}`;
    Object.assign(cutout.style, {
      width: `${api.rotated ? active.height : active.width}px`, height: `${api.rotated ? active.width : active.height}px`,
      top: api.rotated ? '50%' : `${active.gap}px`, left: api.rotated ? `${active.gap}px` : '50%',
      transform: api.rotated ? 'translateY(-50%)' : 'translateX(-50%)',
    });
    homeIndicator.hidden = !active.home;
    homeIndicator.className = 'home-indicator';
    try { insetDocuments(frame.contentDocument, active.insets, !native); } catch { /* Audit reports unavailable content. */ }
    positionLayer();
    audit();
  }
  function audit() {
    if (!active) return;
    if (api.nativePage) { status.textContent = 'Native page - hardware overlay active'; status.classList.remove('warning'); return; }
    if (preset.value === 'current') { status.textContent = 'Native browser safe areas'; status.classList.remove('warning'); return; }
    if (layer.hidden || active.kind === 'none') { status.textContent = ''; status.classList.remove('warning'); return; }
    const rect = frame.getBoundingClientRect();
    const hardware = cutout.getBoundingClientRect();
    const scale = rect.width / frame.clientWidth;
    if (!scale) return;
    const bounds = { left: (hardware.left - rect.left) / scale, right: (hardware.right - rect.left) / scale,
      top: (hardware.top - rect.top) / scale, bottom: (hardware.bottom - rect.top) / scale };
    const overlaps = [];
    function inspect(doc, offsetX = 0, offsetY = 0) {
      if (!doc?.defaultView) return;
      for (const control of doc.querySelectorAll('button, a, input, select, textarea, [role="button"], h1, h2')) {
        const r = control.getBoundingClientRect();
        const css = doc.defaultView.getComputedStyle(control);
        if (!r.width || !r.height || css.visibility === 'hidden' || css.display === 'none' || css.opacity === '0') continue;
        if (r.left + offsetX < bounds.right && r.right + offsetX > bounds.left && r.top + offsetY < bounds.bottom && r.bottom + offsetY > bounds.top)
          overlaps.push(control.getAttribute('aria-label') || control.textContent.trim().slice(0, 60) || control.tagName);
      }
      for (const child of doc.querySelectorAll('iframe')) {
        const r = child.getBoundingClientRect();
        try { inspect(child.contentDocument, offsetX + r.left + child.clientLeft, offsetY + r.top + child.clientTop); } catch { /* Cross-origin frame. */ }
      }
    }
    let available = false;
    try { available = !!frame.contentDocument?.documentElement; inspect(frame.contentDocument); } catch { /* Cross-origin frame. */ }
    status.textContent = !available ? 'Simulated hardware - app audit unavailable' : overlaps.length
      ? `Simulated hardware - ${overlaps.length} cutout overlap(s)` : 'Simulated hardware - cutout clear';
    status.title = overlaps.length ? `Under display cutout: ${overlaps.join(', ')}`
      : 'CSS-pixel simulation. Verify exact hardware and browser chrome on the device or platform simulator.';
    status.classList.toggle('warning', !available || overlaps.length > 0);
  }
  api.apply = apply;
  api.audit = audit;
  api.getGeometry = () => active;
  api.dimensions = (size) => api.rotated ? [...size].reverse() : size;
  preset.addEventListener('change', event => {
    api.rotated = false;
    // User-entered Custom mode starts from the available desktop preview screen.
    // Programmatic handoffs retain their explicitly supplied dimensions.
    if (preset.value === 'custom' && globalThis.nativeDevicePreview && !api.restoringSelection) {
      const canvas = document.querySelector('main');
      const width = document.querySelector('#width'), height = document.querySelector('#height');
      if (canvas && width && height) {
        width.value = Math.max(240, canvas.clientWidth);
        height.value = Math.max(240, canvas.clientHeight);
      }
    }
  }, true);
  const frameObserver = new ResizeObserver(() => { positionLayer(); audit(); });
  const attachedFrames = new WeakSet();
  function attachFrame(nextFrame) {
    if (!nextFrame || nextFrame === frame && attachedFrames.has(nextFrame)) return;
    frameObserver.unobserve(frame);
    frame = nextFrame;
    frameObserver.observe(frame);
    if (!attachedFrames.has(frame)) {
      attachedFrames.add(frame);
      const observedFrame = frame;
      observedFrame.addEventListener('load', () => {
        if (observedFrame !== frame) return;
        apply();
        try {
          frame.contentDocument?.addEventListener('scroll', audit, { capture: true, passive: true });
          frame.contentDocument?.addEventListener('click', () => requestAnimationFrame(() => { apply(); audit(); }));
        } catch { /* Cross-origin frame. */ }
      });
    }
    apply();
  }
  api.setFrame = attachFrame;
  attachFrame(frame);
  const browserScript = document.createElement('script');
  browserScript.src = new URL('./dev-preview-browser.js', document.currentScript.src).href;
  document.head.append(browserScript);
  window.addEventListener('resize', apply);
})();
