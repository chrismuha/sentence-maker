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
  globalThis.PreviewBrowser = { normalizeURL };
  if (typeof document === 'undefined') return;
  const launcherPath = new URL('./open-device-simulator.mjs', document.currentScript?.src || location.href).pathname.replace(/^\//,'');
  const original = document.querySelector('#app-preview, #preview');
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
    .preview-browser button { color: inherit; background: #252c3a; border: 1px solid #465269; border-radius: 6px; min-height: 34px; padding: 4px 10px; font: inherit; cursor: pointer; }
    .preview-browser-tab button { background: transparent; border: 0; }
    .preview-browser-tab .preview-tab-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .preview-browser form { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
    .preview-browser label { display: block; flex: 1 1 220px; }
    .preview-browser input { box-sizing: border-box; width: 100%; min-width: 0; height: 36px; font: inherit; color: #f5f7fb; background: #10131a; border: 1px solid #62748e; border-radius: 6px; padding: 6px 10px; }
    .preview-browser a { color: #b9d6ff; padding: 6px; }
    .preview-browser p { margin: 6px 0 0; color: #c0cadb; font-size: 9pt; }
    .preview-browser :focus-visible { outline: 2px solid #b9d6ff; outline-offset: 2px; }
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
  const open = document.createElement('a'); open.textContent = 'Open in browser'; open.target = '_blank'; open.rel = 'noopener noreferrer';
  const help = document.createElement('p');
  help.textContent = 'External sites may block embedding. If blank, use Open in browser. External page layout and safe-area adjustments cannot be inspected.';
  const pages = [];
  let active;
  let nextID = 1;
  const native = globalThis.nativeDevicePreview;
  let layoutRequest;
  let lastNativeState;
  function activateNative(state) {
    const key=JSON.stringify(state);
    if (key===lastNativeState) return;
    lastNativeState=key;
    native.activate(state).then(result=>{
      if (result?.pending) { lastNativeState=undefined; return; }
      help.textContent='Desktop preview: external pages open as independent browser views. Tabs retain their pages; device size, rotation, and cutouts follow the active tab.';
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
  function showNativeError(error) { help.textContent = `Desktop preview: ${error.message || error}`; }
  if (native) {
    help.textContent = 'Desktop preview: external pages open as independent browser views. Tabs retain their pages; device size, rotation, and cutouts follow the active tab.';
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
    page.url=url;
    if (native) {
      page.native=true;
      native.navigate(page.id,url).then(syncNative).catch(showNativeError);
    } else page.frame.src=url;
  }
  function updateAddress(page, loaded = false) {
    if (page !== active) return;
    try { if (loaded && !page.native && page.frame.contentWindow.location.href !== 'about:blank') page.url = page.frame.contentWindow.location.href; } catch { /* Cross-origin URLs stay at their entered address. */ }
    input.value = page.url; open.href = page.url; input.setCustomValidity('');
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
    if (page.url !== projectURL || page.native) { page.native=false; if (native) native.close(page.id).catch(showNativeError); page.url=projectURL; page.select.textContent='Project'; page.frame.src=projectURL; }
    activate(page);
  });
  form.append(label, go, project, open);
  bar.append(tabs, form, help);
  if (!native) {
    const instructions=document.createElement('details');
    const summary=document.createElement('summary'); summary.textContent='Use desktop mode for sites that refuse to connect';
    const text=document.createElement('p'); text.textContent='The browser cannot embed every website. With this project’s dev server running, launch the desktop simulator from the project terminal:';
    const command=document.createElement('code'); command.textContent=`node ${decodeURIComponent(launcherPath)}`;
    const detail=document.createElement('p'); detail.textContent='Desktop mode uses real browser tabs and the project’s existing Electron runtime. It does not disable browser security.';
    instructions.append(summary,text,command,detail);bar.append(instructions);
  }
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
  input.addEventListener('input', () => input.setCustomValidity(''));
  addPage(true);
})();
