function webURL(value) {
  const url = new URL(String(value));
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Only http and https pages are supported.');
  return url.href;
}
function localPreviewURL(value) {
  const url = new URL(webURL(value));
  if (!['127.0.0.1','localhost','[::1]'].includes(url.hostname) || url.protocol !== 'http:') throw new Error('The simulator toolbar must use a local development server.');
  return url.href;
}
function checkedID(value) {
  if (!Number.isInteger(value) || value < 1 || value > 100000) throw new Error('Invalid preview tab.');
  return value;
}
function rectangle(value, maxWidth = 10000, maxHeight = 10000) {
  const keys=['x','y','width','height'];
  if (!value || keys.some(k=>!Number.isFinite(value[k]))) throw new Error('Invalid preview bounds.');
  return { x: Math.max(0,Math.round(value.x)), y: Math.max(0,Math.round(value.y)), width: Math.max(1,Math.min(maxWidth,Math.round(value.width))), height: Math.max(1,Math.min(maxHeight,Math.round(value.height))) };
}
function emulation(value, bounds) {
  const width=Math.round(value?.width),height=Math.round(value?.height);
  if (![width,height].every(n=>Number.isFinite(n)&&n>=240&&n<=4096)) throw new Error('Invalid device dimensions.');
  return { screenPosition: value.mobile ? 'mobile':'desktop', screenSize:{width,height}, viewSize:{width,height}, deviceScaleFactor:1, scale:Math.min(bounds.width/width,bounds.height/height) };
}
module.exports={webURL,localPreviewURL,checkedID,rectangle,emulation};
