/* Portable preview URL bar and independent page tabs. */
(() => {
  function normalizeURL(value, base) {
    const input = String(value).trim();
    if (!input) throw new Error('Enter a website address.');
    const relative = /^(\/|\.\/|\.\.\/|\?|#)/.test(input);
    const local = /^(localhost|127\.0\.0\.1|\[::1\])(?=[:/]|$)/i.test(input);
    const explicit = /^[a-z][a-z\d+.-]*:/i.test(input);
    const hostPort = /^(?:[\w.-]+|\[[\da-f:]+\]):\d+(?:[/?#]|$)/i.test(input);
    const url = new URL(relative || explicit && !local && !hostPort ? input : `${local ? 'http' : 'https'}://${input}`, base);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Use an http or https website address.');
    return url.href;
  }
  function navigationMode(url, project, hasNative) {
    return new URL(url).origin === new URL(project).origin ? 'project' : hasNative ? 'desktop' : 'embedded';
  }
  globalThis.PreviewBrowser = { normalizeURL, navigationMode };
  if (typeof document === 'undefined') return;
  const original = (document.querySelector('#app-preview') || document.querySelector('iframe#preview'));
  const header = document.querySelector('header');
  if (!original || !header || document.querySelector('.preview-browser')) return;
  const projectURL = new URL(original.getAttribute('src') || '/', location.href).href;
  const originalAudit = document.querySelector('#audit');
  const style = document.createElement('style');
  style.textContent = `
    .preview-browser { flex: 0 0 auto; padding: 8px 12px; background: #191e29; color: #f5f7fb; border-bottom: 1px solid #30394a; font-size: 10pt; }
    .preview-browser-tabs { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 8px; }
    .preview-browser-tab { display: flex; flex: 0 0 auto; max-width: 240px; border: 1px solid #465269; border-radius: 7px; }
    .preview-browser-tab[aria-current="true"] { background: #39485f; border-color: #a9c5f0; }
    .preview-browser button, .preview-browser .preview-browser-action { color: inherit; background: #252c3a; border: 1px solid #465269; border-radius: 6px; min-height: 34px; padding: 4px 10px; font: inherit; cursor: pointer; }
    .preview-browser-tab button { background: transparent; border: 0; }
    .preview-browser-tab .preview-tab-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .preview-browser-actions { display: grid; grid-template-columns: minmax(0, 1fr); gap: 4px; width: max-content; max-width: 100%; min-width: 0; flex: 0 1 auto; }
    .preview-browser .preview-browser-actions > p { margin: 0; max-width: none; min-width: 0; white-space: nowrap; overflow-x: auto; }
    .preview-browser-buttons { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .preview-browser form { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
    .preview-browser label { display: block; flex: 1 1 220px; }
    .preview-browser input { box-sizing: border-box; width: 100%; min-width: 0; height: 36px; font: inherit; color: #f5f7fb; background: #10131a; border: 1px solid #62748e; border-radius: 6px; padding: 6px 10px; }
    .preview-browser .preview-browser-action { display: inline-flex; align-items: center; justify-content: center; text-decoration: none; box-sizing: border-box; }
    .preview-browser button:hover, .preview-browser .preview-browser-action:hover { background: #323c4f; }
    .preview-browser button:disabled { opacity: .6; cursor: wait; }
    .preview-browser [hidden] { display: none !important; }
    .preview-browser p { margin: 6px 0 0; color: #c0cadb; font-size: 9pt; }
/* suite-keyboard-focus:start */
/* Shared keyboard indicator: inset to avoid clipping, white with dark contrast. */
@layer suite-keyboard-focus {
  @media screen {
    :focus-visible,
    :is(.business-switcher, .switch, .toggle-switch, .checkbox-wrapper, .toggle-control, .context-visibility-control, .file-btn, .visual-color-picker, .custom-color, .generator-choices label, .settings-toggle, .add-photos-control):has(> :is(input, select):focus-visible),
    .size-pill:has(> input:focus-visible):not(:has(> .size-pill-card)),
    .size-pill input:focus-visible + .size-pill-card,
    .btn-check:focus-visible + .btn,
    .uses-native-date-control:has(> input:focus-visible) > .date-calendar-btn {
      outline: 2px solid #fff !important;
      outline-offset: -3px !important;
      box-shadow: inset 0 0 0 4px #161616 !important;
      scroll-margin-block: 5rem;
    }
    /* The native field owns focus inside composite inputs; remove older outer glows. */
    :is(.markup-custom-percent, .bill-summary-custom-percent, .bill-summary-tax-rate, .money-input, .dealer-search, .rule-option-card, .job-credit-custom-percent, .job-tax-rate, .service-billing-overlay-credit-input, .service-billing-overlay-percent-select, .service-billing-overlay-custom-percent, .document-type-control, .settings-search, .settings-number-control, .pos-search):has(:focus-visible),
    :is(.invoice-contents, .app-dialog-copy-options) label:has(:focus-visible) {
      outline: none !important;
      box-shadow: none !important;
    }
    main fieldset label:has(> input:focus-visible) { opacity: 1 !important; }
    /* Hover-revealed editor actions must also remain visible to keyboard users. */
    :is(.drag-handle, .add-paper-item):focus-visible,
    .paper-item-actions:has(:focus-visible) {
      opacity: 1 !important;
      pointer-events: auto;
    }
    @media (forced-colors: active) {
      :focus-visible,
      :is(.business-switcher, .switch, .toggle-switch, .checkbox-wrapper, .toggle-control, .context-visibility-control, .file-btn, .visual-color-picker, .custom-color, .generator-choices label, .settings-toggle, .add-photos-control):has(> :is(input, select):focus-visible),
      .size-pill:has(> input:focus-visible):not(:has(> .size-pill-card)),
      .size-pill input:focus-visible + .size-pill-card,
      .btn-check:focus-visible + .btn,
      .uses-native-date-control:has(> input:focus-visible) > .date-calendar-btn {
        outline-color: Highlight !important;
        box-shadow: none !important;
        forced-color-adjust: auto;
      }
    }
  }
}
/* suite-keyboard-focus:end */
    .preview-page-inactive { display: none !important; }
  `;
  document.head.append(style);
  const bar = document.createElement('section');
  bar.className = 'preview-browser';
  bar.setAttribute('aria-label', 'Preview browser');
  const tabs = document.createElement('div');
  tabs.className = 'preview-browser-tabs';
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', 'Preview tabs');
  const form = document.createElement('form');
  const label = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'text'; input.inputMode = 'url'; input.autocomplete = 'off'; input.spellcheck = false;
  input.setAttribute('aria-label', 'Website URL'); input.placeholder = 'Enter a website URL';
  label.append(input);
  function button(text, action) {
    const element = document.createElement('button'); element.type = 'button'; element.textContent = text;
    element.addEventListener('click', action); return element;
  }
  const go = document.createElement('button'); go.type = 'submit'; go.textContent = 'Go';
  const electron = button('Open in Electron', async () => {
    electron.disabled = true;
    try {
      const url = normalizeURL(input.value || active.url, location.href);
      const response = await fetch('/__dev/open-electron-preview', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, preset: document.querySelector('#preset').value,
          width: Math.max(240, active.frame.clientWidth), height: Math.max(240, active.frame.clientHeight),
          rotated: !!globalThis.PreviewHardware?.rotated,
          cutout: document.querySelector('#custom-cutout')?.value || 'none',
          cutoutWidth: document.querySelector('#cutout-width')?.value, cutoutHeight: document.querySelector('#cutout-height')?.value }),
      });
      if (response.status === 404) throw new Error('Electron preview is unavailable on this server.');
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || 'Could not open Electron.');
      showStatus('Opened in Electron.');
    } catch (error) { showStatus(error.message || 'Could not open Electron.'); }
    finally { electron.disabled = false; }
  });
  const open = document.createElement('a'); open.className = 'preview-browser-action'; open.textContent = 'Open in Browser'; open.target = '_blank'; open.rel = 'noopener noreferrer';
  const help = document.createElement('p');
  help.hidden = true;
  help.setAttribute('role', 'status');
  function showStatus(message) { help.textContent = message; help.hidden = !message; }
  const pages = [];
  let active;
  let nextID = 1;
  const native = globalThis.nativeDevicePreview;
  electron.hidden = !!native;
  let layoutRequest;
  let lastNativeState;
  function activateNative(state) {
    const key=JSON.stringify(state);
    if (key===lastNativeState) return;
    lastNativeState=key;
    native.activate(state).then(result=>{
      if (result?.pending) { lastNativeState=undefined; return; }

    }).catch(error=>{lastNativeState=undefined;showNativeError(error);});
  }
  function syncNative() {
    if (!native) return;
    cancelAnimationFrame(layoutRequest);
    layoutRequest = requestAnimationFrame(() => {
      globalThis.PreviewHardware.nativePage = !!active?.native;
      globalThis.PreviewHardware.audit();
      if (!active?.native) { activateNative({}); return; }
      const frame = active.frame, rect = frame.getBoundingClientRect();
      const preset = document.querySelector('#preset');
      const current = preset?.value === 'current';
      const hardware = [];
      for (const element of document.querySelectorAll('.preview-hardware .screen-cutout, .preview-hardware .home-indicator')) {
        if (element.hidden || element.closest('.preview-hardware')?.hidden) continue;
        const r = element.getBoundingClientRect();
        hardware.push({ x:r.x,y:r.y,width:r.width,height:r.height,notch:element.classList.contains('notch'),landscape:element.classList.contains('landscape') });
      }
      activateNative({id:active.id,bounds:{x:rect.x,y:rect.y,width:rect.width,height:rect.height},device:{width:frame.clientWidth,height:frame.clientHeight,mobile:!current && frame.clientWidth<1024,current},hardware,insets:globalThis.PreviewHardware.getGeometry()?.insets});
    });
  }
  function showNativeError(error) { showStatus(`Electron preview: ${error.message || error}`); }
  if (native) {
    native.onState(state => {
      if (state.type === 'new-tab') { const page=addPage(); navigate(page,state.url); return; }
      const page=pages.find(item=>item.id===state.id);
      if (!page?.native) return;
      if (state.url && /^https?:/.test(state.url)) page.url=state.url;
      if (state.title) page.select.textContent=state.title;
      if (state.error && page===active) showNativeError(state.error);
      updateAddress(page); syncNative();
    });
    window.addEventListener('resize',syncNative);
    document.querySelector('#preset')?.addEventListener('change',syncNative);
    document.querySelector('#rotate')?.addEventListener('click',syncNative);
    new MutationObserver(syncNative).observe(document.querySelector('#device'),{attributes:true,attributeFilter:['style','class']});
    document.querySelector('main')?.addEventListener('scroll',syncNative);
    new ResizeObserver(syncNative).observe(document.querySelector('#device'));
  }
  function navigate(page,url) {
    const mode = navigationMode(url, projectURL, !!native);
    page.url = url;
    page.draft = undefined;
    showStatus('');
    if (mode === 'desktop') {
      page.native = true;
      native.navigate(page.id,url).then(syncNative).catch(showNativeError);
    } else {
      if (page.native) native.close(page.id).catch(showNativeError);
      page.native = false;
      page.frame.inert = false;
      page.frame.removeAttribute('aria-hidden');
      page.frame.src = url;
      syncNative();
    }
    return mode;
  }
  function updateAddress(page, loaded = false) {
    if (page !== active) return;
    try { if (loaded && !page.native && page.frame.contentWindow.location.href !== 'about:blank') page.url = page.frame.contentWindow.location.href; } catch { /* Cross-origin URLs stay at their entered address. */ }
    input.value = page.draft ?? page.url;
    try { open.href = normalizeURL(input.value || page.url, location.href); } catch { open.removeAttribute('href'); }
    input.setCustomValidity('');
    if (originalAudit) {
      let readable = false;
      try { readable = !!page.frame.contentDocument?.documentElement; } catch { /* External page. */ }
      originalAudit.hidden = page.native || page.frame !== original || !readable;
    }
  }
  function activate(page, focus = false) {
    active = page;
    for (const item of pages) {
      const selected = item === page;
      item.frame.classList.toggle('preview-page-inactive', !selected);
      item.frame.hidden = !selected;
      item.element.setAttribute('aria-current', String(selected));
      item.select.setAttribute('aria-pressed', String(selected));
    }
    page.frame.inert = !!page.native;
    if (page.native) page.frame.setAttribute('aria-hidden','true'); else page.frame.removeAttribute('aria-hidden');
    globalThis.PreviewHardware?.setFrame(page.frame);
    updateAddress(page);
    syncNative();
    if (focus) page.select.focus();
  }
  function addPage(isProject = false) {
    const frame = isProject ? original : original.cloneNode(false);
    const id = nextID++;
    if (!isProject) {
      frame.removeAttribute('id'); frame.removeAttribute('src'); frame.removeAttribute('name');
      frame.title = `Custom preview tab ${id}`;
      original.after(frame);
    }
    const page = { id, frame, url: projectURL, element: document.createElement('div') };
    page.element.className = 'preview-browser-tab';
    page.select = button(isProject ? 'Project' : `Tab ${id}`, () => activate(page));
    page.select.className = 'preview-tab-label';
    page.element.append(page.select);
    if (!isProject) {
      const close = button('×', () => {
        const index = pages.indexOf(page); pages.splice(index, 1);
        if (active === page) activate(pages[Math.max(0, index - 1)], true);
        if (native) native.close(page.id).catch(showNativeError);
        page.frame.remove(); page.element.remove();
      });
      close.setAttribute('aria-label', `Close tab ${id}`); page.element.append(close);
    }
    frame.addEventListener('load', () => updateAddress(page, true));
    pages.push(page); tabs.insertBefore(page.element, newTab);
    if (!isProject) frame.src = projectURL;
    activate(page); return page;
  }
  const newTab = button('+ New tab', () => { addPage(); input.focus(); input.select(); });
  tabs.append(newTab);
  const project = button('Project', () => {
    const page = pages[0];
    page.draft = undefined;
    if (page.url !== projectURL || page.native) { page.native=false; if (native) native.close(page.id).catch(showNativeError); page.url=projectURL; page.select.textContent='Project'; page.frame.src=projectURL; }
    activate(page);
  });
  const actions = document.createElement('div'); actions.className = 'preview-browser-actions';
  const requirement = document.createElement('p');
  requirement.textContent = 'If an external site blocks previewing, use Open in Electron or Open in Browser.';
  requirement.hidden = !!native;
  const actionButtons = document.createElement('div'); actionButtons.className = 'preview-browser-buttons';
  actionButtons.append(go, project, electron, open);
  actions.append(requirement, actionButtons);
  form.append(label, actions);
  bar.append(tabs, form, help);
  header.after(bar);
  form.addEventListener('submit', event => {
    event.preventDefault();
    try {
      const url = normalizeURL(input.value, location.href);
      if (url === location.href) throw new Error('Enter the page to preview, rather than the simulator itself.');
      navigate(active,url);
      if (active !== pages[0]) active.select.textContent = new URL(url).host;
      input.value = url; open.href = url; input.setCustomValidity('');
    } catch (error) { input.setCustomValidity(error.message || 'Enter a valid website address.'); input.reportValidity(); }
  });
  input.addEventListener('input', () => {
    active.draft = input.value;
    input.setCustomValidity('');
    try { open.href = normalizeURL(input.value || active.url, location.href); } catch { open.removeAttribute('href'); }
  });
  open.addEventListener('click', event => {
    try { open.href = normalizeURL(input.value || active.url, location.href); }
    catch (error) { event.preventDefault(); input.setCustomValidity(error.message); input.reportValidity(); }
  });
  addPage(true);
  function restoreElectronPreview() {
    if (!native) return;
    const value = new URLSearchParams(location.hash.slice(1)).get('electron-preview');
    if (!value) return;
    try {
      const state = JSON.parse(value);
      const preset = document.querySelector('#preset');
      const known = [...preset.options].some(option => option.value === state.preset);
      preset.value = known && state.preset !== 'current' ? state.preset : 'custom';
      if (preset.value === 'custom') {
        document.querySelector('#width').value = state.rotated ? state.height : state.width;
        document.querySelector('#height').value = state.rotated ? state.width : state.height;
        for (const [id, key] of [['custom-cutout','cutout'], ['cutout-width','cutoutWidth'], ['cutout-height','cutoutHeight']]) {
          const control = document.getElementById(id);
          if (control && state[key] !== undefined) control.value = state[key];
        }
      }
      globalThis.PreviewHardware.restoringSelection = true;
      try { preset.dispatchEvent(new Event('change', { bubbles: true })); }
      finally { globalThis.PreviewHardware.restoringSelection = false; }
      if (state.rotated && preset.value !== 'current') document.querySelector('#rotate').click();
      const page = addPage();
      const url = normalizeURL(state.url, location.href);
      page.select.textContent = new URL(url).host;
      navigate(page, url);
      updateAddress(page);
    } catch (error) { showNativeError(error); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', restoreElectronPreview, { once: true });
  else restoreElectronPreview();
})();
