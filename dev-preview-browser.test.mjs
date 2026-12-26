import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source = fs.readFileSync(new URL('./dev-preview-browser.js', import.meta.url), 'utf8');
const scope = { URL };
vm.runInNewContext(source, scope);
const base = 'http://127.0.0.1:5196/_shared/dev-preview.html';
const normalize = value => scope.PreviewBrowser.normalizeURL(value, base);
test('accepts web URLs, bare domains, local development ports, and relative paths', () => {
  for (const [input, expected] of [
    [' https://example.com/menu?q=1 ', 'https://example.com/menu?q=1'],
    ['example.com/menu', 'https://example.com/menu'],
    ['example.com:5200/menu', 'https://example.com:5200/menu'],
    ['localhost:5200/menu', 'http://localhost:5200/menu'],
    ['127.0.0.1:5200', 'http://127.0.0.1:5200/'],
    ['[::1]:5200', 'http://[::1]:5200/'],
    ['/menu', 'http://127.0.0.1:5196/menu'],
    ['../menu', 'http://127.0.0.1:5196/menu'],
  ]) assert.equal(normalize(input), expected);
});
test('rejects non-web protocols, missing addresses, and malformed hosts', () => {
  for (const input of ['', ' ', 'javascript:alert(1)', 'data:text/html,test', 'file:///etc/passwd', 'ftp://example.com', 'https://', 'https://bad host'])
    assert.throws(() => normalize(input), undefined, input);
});

class Element {
  constructor(tag) { this.tagName = tag; this.children = []; this.attributes = {}; this.events = {}; this.classes = new Set(); this.classList = { toggle: (n,on) => on ? this.classes.add(n) : this.classes.delete(n) }; }
  setAttribute(k,v) { this.attributes[k] = String(v); }
  getAttribute(k) { return this.attributes[k] ?? null; }
  removeAttribute(k) { delete this.attributes[k]; }
  append(...items) { for (const v of items) { v.parent = this; this.children.push(v); } }
  insertBefore(v,b) { v.parent=this; this.children.splice(this.children.indexOf(b),0,v); }
  after(v) { if(this.parent) this.parent.insertBefore(v,this.parent.children[this.parent.children.indexOf(this)+1]); }
  remove() { this.parent.children.splice(this.parent.children.indexOf(this),1); }
  addEventListener(k,fn) { (this.events[k] ||= []).push(fn); }
  fire(k) { for(const fn of this.events[k] || []) fn({preventDefault(){}}); }
  cloneNode() { return new Element(this.tagName); }
  focus() {} select() {} setCustomValidity(v) { this.validityMessage=v; } reportValidity() {}
}
test('tabs retain separate frames, switch hardware targets, close safely, and restore the project', () => {
  const body = new Element('body'), head = new Element('head'), header = new Element('header'), host = new Element('div'), original = new Element('iframe'), audit = new Element('span');
  body.append(header,host); host.append(original); original.setAttribute('src','/');
  const doc = { currentScript:{src:'http://127.0.0.1:5196/_shared/dev-preview-browser.js'}, head, createElement:tag=>new Element(tag), querySelector:selector=> selector==='#app-preview' ? original : selector==='header' ? header : selector==='#audit' ? audit : null };
  let target;
  vm.runInNewContext(source, { URL, URLSearchParams, document:doc, location:{href:base,hash:''}, PreviewHardware:{setFrame:f=>{target=f;}} });
  const bar=body.children.find(x=>x.className==='preview-browser'), tabs=bar.children[0], form=bar.children[1], input=form.children[0].children[0], newTab=tabs.children.at(-1);
  assert.equal(target,original);
  newTab.fire('click'); const second=target; assert.notEqual(second,original);
  input.value='https://example.com/one'; form.fire('submit'); assert.equal(second.src,'https://example.com/one');
  tabs.children[0].children[0].fire('click'); assert.equal(target,original); assert.equal(second.hidden,true);
  tabs.children[1].children[0].fire('click'); assert.equal(target,second); assert.equal(second.src,'https://example.com/one');
  tabs.children[1].children[1].fire('click'); assert.equal(target,original); assert.equal(host.children.includes(second),false);
  input.value='https://example.com/two'; form.fire('submit'); form.children[1].children[1].children[1].fire('click'); assert.equal(original.src,'http://127.0.0.1:5196/');
  input.value='javascript:alert(1)'; form.fire('submit'); assert.equal(original.src,'http://127.0.0.1:5196/'); assert.ok(input.validityMessage);
});

test('desktop mode navigates external browser views instead of the iframe and returns to Project', async () => {
  const body=new Element('body'),head=new Element('head'),header=new Element('header'),host=new Element('div'),original=new Element('iframe');
  body.append(header,host);host.append(original);original.setAttribute('src','/');original.clientWidth=420;original.clientHeight=912;original.getBoundingClientRect=()=>({x:200,y:200,width:210,height:456});
  const events={navigate:[],activate:[],close:[]};let onState;
  const native={navigate:(id,url)=>{events.navigate.push({id,url});return Promise.resolve();},activate:state=>{events.activate.push(state);return Promise.resolve();},close:id=>{events.close.push(id);return Promise.resolve();},onState:fn=>{onState=fn;}};
  const doc={currentScript:{src:'http://127.0.0.1:5196/_shared/dev-preview-browser.js'},head,createElement:tag=>new Element(tag),querySelector:selector=>selector==='#app-preview'?original:selector==='header'?header:selector==='#preset'?{value:'phone',addEventListener(){}}:selector==='main'?{addEventListener(){}}:null,querySelectorAll:()=>[]};
  vm.runInNewContext(source,{URL,URLSearchParams,document:doc,location:{href:base,hash:''},nativeDevicePreview:native,PreviewHardware:{setFrame(){},audit(){},getGeometry:()=>({insets:{top:62,left:0,right:0,bottom:34}})},window:{addEventListener(){}},MutationObserver:class{observe(){}},ResizeObserver:class{observe(){}},requestAnimationFrame:fn=>{fn();return 1;},cancelAnimationFrame(){}});
  const bar=body.children.find(x=>x.className==='preview-browser'),form=bar.children[1],input=form.children[0].children[0];
  input.value='https://example.com/menu';form.fire('submit');await Promise.resolve();
  assert.equal(events.navigate[0].url,'https://example.com/menu');assert.equal(original.src,undefined);
  const state=events.activate.at(-1);assert.equal(state.id,1);assert.equal(state.device.width,420);assert.equal(state.bounds.width,210);
  onState({id:1,url:'https://example.com/next',title:'External page'});assert.equal(input.value,'https://example.com/next');
  form.children[1].children[1].children[1].fire('click');await Promise.resolve();assert.equal(events.close.at(-1),1);assert.equal(original.src,'http://127.0.0.1:5196/');assert.equal(events.activate.at(-1).id,undefined);
});

 test('late frame loads preserve typed URLs for both external-open actions', () => {
  const body=new Element('body'),head=new Element('head'),header=new Element('header'),host=new Element('div'),original=new Element('iframe');
  body.append(header,host);host.append(original);original.setAttribute('src','/');
  const doc={head,createElement:tag=>new Element(tag),querySelector:s=>s==='#app-preview'?original:s==='header'?header:null};
  vm.runInNewContext(source,{URL,document:doc,location:{href:base},PreviewHardware:{setFrame(){}}});
  const bar=body.children.find(x=>x.className==='preview-browser'),form=bar.children[1],input=form.children[0].children[0],buttons=form.children[1].children[1],open=buttons.children.at(-1);
  input.value='https://example.com/draft';input.fire('input');original.fire('load');
  assert.equal(input.value,'https://example.com/draft');assert.equal(open.href,'https://example.com/draft');
 });
