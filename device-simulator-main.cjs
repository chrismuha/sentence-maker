const {app,BrowserWindow,WebContentsView,ipcMain,session,screen,shell}=require('electron');
const path=require('node:path');
const {webURL,localPreviewURL,checkedID,rectangle,emulation}=require('./device-simulator-model.cjs');
const previewURL=localPreviewURL(process.argv.find(v=>v.startsWith('--preview-url='))?.slice('--preview-url='.length));
app.setName('MCR Device Simulator');
app.setPath('userData',path.join(app.getPath('appData'),'MCR Device Simulator'));
let window,activeID;
const pages=new Map();
const overlays=[];
const attached=new Set();
function addView(view) { window.contentView.addChildView(view); attached.add(view); }
function send(value) { if(window && !window.isDestroyed()) window.webContents.send('device-preview:state',value); }
function trusted(event) {
  if(!window || event.sender!==window.webContents || event.senderFrame!==window.webContents.mainFrame || event.senderFrame.url!==previewURL) throw new Error('Untrusted simulator command.');
}
function hideViews() {
  if(!window) return;
  for(const view of attached) window.contentView.removeChildView(view);
  attached.clear();
}
function createPage(id) {
  if(pages.has(id)) return pages.get(id);
  if(pages.size>=30) throw new Error('Close a preview tab before opening another.');
  const view=new WebContentsView({webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true,partition:'device-preview-pages'}});
  view.setBackgroundColor('#ffffff');
  const wc=view.webContents;
  wc.setWindowOpenHandler(({url})=>{ try { send({type:'new-tab',url:webURL(url)}); } catch {} return {action:'deny'}; });
  wc.on('will-navigate',(event,url)=>{try{webURL(url);}catch{event.preventDefault();}});
  wc.on('will-redirect',(event,url)=>{try{webURL(url);}catch{event.preventDefault();}});
  const report=()=>send({id,url:wc.getURL(),title:wc.getTitle()});
  wc.on('did-navigate',report); wc.on('did-navigate-in-page',report); wc.on('page-title-updated',report);
  wc.on('did-fail-load',(_event,code,message,url,isMainFrame)=>{if(isMainFrame && code!==-3)send({id,error:`${message} (${code})`,url});});
  pages.set(id,view); return view;
}
function paintHardware(shapes) {
  let index=0;
  const paint=(rect,radius)=>{
    if(!overlays[index]) {
      // Browser-backed overlays stay above accelerated external page surfaces.
      const v=new WebContentsView({webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true}});
      v.setBackgroundColor('#050506');
      v.webContents.loadURL('data:text/html,<meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;background:%23050506;overflow:hidden}</style>').catch(()=>{});
      overlays.push(v);
    }
    const v=overlays[index++];v.setBounds(rectangle(rect));v.setBorderRadius(Math.max(0,Math.round(radius)));
    addView(v);
  };
  for(const shape of Array.isArray(shapes)?shapes.slice(0,2):[]) {
    const r=rectangle(shape);paint(r,Math.min(r.width,r.height)/2);
    if(shape.notch) {
      if(shape.landscape) paint({...r,width:Math.ceil(r.width/2)},0);
      else paint({...r,height:Math.ceil(r.height/2)},0);
    }
  }
}
ipcMain.handle('device-preview:navigate',(event,{id,url})=>{
  trusted(event);id=checkedID(id);url=webURL(url);
  const page=createPage(id);
  page.webContents.loadURL(url).catch(error=>send({id,error:error.message,url}));
  return {id,url};
});
ipcMain.handle('device-preview:activate',(event,state)=>{
  trusted(event);
  if(!state?.id) {hideViews();activeID=undefined;return {visible:false};}
  const id=checkedID(state.id),page=pages.get(id);
  if(!page) return;
  const bounds=rectangle(state.bounds),metrics=emulation(state.device,bounds);
  const [width,height]=window.getContentSize();
  if(bounds.x+bounds.width>width+2 || bounds.y+bounds.height>height+2) return {pending:true};
  hideViews();
  activeID=id;page.setBounds(bounds);page.setBorderRadius(state.device.current ? 0 : Math.max(0,Math.round(15*metrics.scale)));
  page.webContents.enableDeviceEmulation(metrics);
  addView(page);
  paintHardware(state.hardware);
  return {visible:true,hardware:(state.hardware || []).length};
});
ipcMain.handle('device-preview:close',(event,id)=>{
  trusted(event);id=checkedID(id);const page=pages.get(id);if(!page)return;
  if(activeID===id){hideViews();activeID=undefined;}
  else if(attached.has(page)){window.contentView.removeChildView(page);attached.delete(page);}
  page.webContents.close();pages.delete(id);
});
app.whenReady().then(()=>{
  const isolated=session.fromPartition('device-preview-pages');
  isolated.setPermissionRequestHandler((_contents,_permission,callback)=>callback(false));
  isolated.setPermissionCheckHandler(()=>false);
  const work=screen.getPrimaryDisplay().workAreaSize;
  window=new BrowserWindow({width:Math.min(1440,work.width),height:Math.min(1000,work.height),title:'Device Simulator',backgroundColor:'#10131a',webPreferences:{preload:path.join(__dirname,'device-simulator-preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true}});
  window.webContents.setWindowOpenHandler(({url})=>{try{shell.openExternal(webURL(url));}catch{}return {action:'deny'};});
  window.webContents.on('will-navigate',(event,url)=>{if(url!==previewURL)event.preventDefault();});
  window.webContents.on('will-redirect',(event,url)=>{if(url!==previewURL)event.preventDefault();});
  window.webContents.on('did-start-navigation',(_event,_url,isInPlace,isMainFrame)=>{if(isMainFrame && !isInPlace){hideViews();for(const page of pages.values())page.webContents.close();pages.clear();activeID=undefined;}});
  window.on('closed',()=>{for(const page of pages.values())page.webContents.close();for(const view of overlays)view.webContents.close();pages.clear();overlays.length=0;attached.clear();window=undefined;});
  window.webContents.once('did-finish-load',()=>{window.show();window.focus();if(process.platform==='darwin')app.focus({steal:true});});
  window.loadURL(previewURL).catch(error=>{console.error(error);app.quit();});
});
app.on('window-all-closed',()=>app.quit());
