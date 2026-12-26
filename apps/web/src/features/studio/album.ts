// The only data in this file is a set of canvas-rendered PNGs. Do not
// serialize chat objects into a shareable album, even in the private mode.
export function album(sources: string[], ru: boolean) {
  const name = ru ? "Истории чата" : "Chat stories";
  const next = ru ? "Дальше" : "Next",
    prev = ru ? "Назад" : "Back",
    play = ru ? "Смотреть" : "Play",
    pause = ru ? "Пауза" : "Pause";
  if (!sources.every((value) => /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(value)))
    throw new Error("Invalid image");
  return `<!doctype html>
<html lang="${ru ? "ru" : "en"}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';img-src data:;style-src 'unsafe-inline';script-src 'unsafe-inline';base-uri 'none';form-action 'none'">
<title>${name}</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#101923;color:#fff;font:16px system-ui;height:100vh;height:100dvh;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);display:flex;align-items:center;justify-content:center;flex-direction:column}
main{position:relative;min-height:0;max-height:calc(100% - 58px);aspect-ratio:9/16;max-width:100%;height:100%;touch-action:pan-y pinch-zoom;cursor:pointer}
img{display:block;width:100%;height:100%;object-fit:contain;user-select:none}
nav{display:flex;align-items:center;justify-content:center;gap:10px;flex:none;height:58px}
button{background:transparent;color:inherit;padding:0;border:0;cursor:pointer;min-width:48px;min-height:46px;display:grid;place-items:center;border-radius:8px}
button:hover:enabled{background:#263341}
button:disabled{opacity:.32}
span{min-width:72px;text-align:center;font-variant-numeric:tabular-nums}
svg{width:24px;height:24px;stroke:currentColor;stroke-width:1.8;fill:none;stroke-linecap:round;stroke-linejoin:round}
</style></head>
<body><main><img draggable="false" alt="${name}" id="sheet"></main>
<nav><button id="prev" aria-label="${prev}"><svg viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></svg></button>
<button id="play" aria-label="${play}"><svg viewBox="0 0 24 24"><path id="symbol" d="M6 4L19 12 6 20Z"/></svg></button>
<span id="num" aria-live="polite"></span><button id="next" aria-label="${next}"><svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></button></nav>
<script>
const a=${JSON.stringify(sources)},get=id=>document.getElementById(id),img=get('sheet'),b=get('prev'),f=get('next'),p=get('play')
let n=0,timer=0,swipe
function render(i){
 n=Math.max(0,Math.min(a.length-1,i))
 img.src=a[n]; b.disabled=!n; f.disabled=n===a.length-1
 get('num').textContent=(n+1)+' / '+a.length
}
function run(value){
 clearInterval(timer);timer=0
 p.setAttribute('aria-label',value?'${pause}':'${play}')
 get('symbol').setAttribute('d',value?'M8 5V19M16 5V19':'M6 4L19 12 6 20Z')
 if(value){
  if(n===a.length-1)render(0)
  timer=setInterval(()=>{if(n===a.length-1)run(false);else render(n+1)},5000)
 }
}
function go(i){run(false);render(i)}
b.onclick=()=>go(n-1);f.onclick=()=>go(n+1);p.onclick=()=>run(!timer)
img.onpointerdown=e=>{swipe=e.clientX;img.setPointerCapture(e.pointerId)}
img.onpointerup=e=>{
 if(swipe===undefined)return
 const dx=e.clientX-swipe;swipe=undefined
 const rect=img.getBoundingClientRect()
 go(n+(Math.abs(dx)>32?(dx<0?1:-1):e.clientX-rect.left>rect.width/2?1:-1))
}
img.onpointercancel=()=>swipe=undefined
onkeydown=e=>{
 if(e.key==='ArrowLeft')go(n-1)
 if(e.key==='ArrowRight')go(n+1)
 if(e.key==='Home')go(0)
 if(e.key==='End')go(a.length-1)
 if(e.code==='Space'&&e.target.tagName!=='BUTTON'){e.preventDefault();run(!timer)}
}
document.onvisibilitychange=()=>{if(document.hidden)run(false)}
render(0)
</script></body></html>`;
}
