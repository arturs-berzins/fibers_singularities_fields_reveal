(() => {
'use strict';
const data=JSON.parse(document.getElementById('geometry').textContent);
const host=document.getElementById('panels'), controls=document.getElementById('controls'), legend=document.getElementById('legend');
let visible=data.traces.map(t=>t.visible!==false), hidden=new Set();
const panels=[];
for(const [id,scene] of Object.entries(data.scenes)) {
 const panel=document.createElement('section'),title=document.createElement('div'),canvas=document.createElement('canvas');
 title.className='panel-title';title.innerHTML=scene.title;canvas.setAttribute('aria-label',scene.title.replace(/<[^>]*>/g,'')+'; drag to rotate');panel.append(title,canvas);host.append(panel);
 const eye=scene.camera.eye, yaw=Math.atan2(eye.y,eye.x),pitch=Math.atan2(eye.z,Math.hypot(eye.x,eye.y));
 const state={id,scene,canvas,ctx:canvas.getContext('2d'),yaw,pitch,zoom:1,pending:false};panels.push(state);
 let drag;
 canvas.onpointerdown=e=>{if(e.button!==0)return;drag=[e.clientX,e.clientY,state.yaw,state.pitch];canvas.setPointerCapture(e.pointerId);canvas.style.cursor='grabbing';};
 canvas.onpointermove=e=>{if(!drag)return;state.yaw=drag[2]-(e.clientX-drag[0])*.009;state.pitch=Math.max(-1.45,Math.min(1.45,drag[3]+(e.clientY-drag[1])*.009));schedule(state);};
 canvas.onpointerup=canvas.onpointercancel=()=>{drag=null;canvas.style.cursor='grab';};
 canvas.ondblclick=()=>{Object.assign(state,{yaw,pitch,zoom:1});schedule(state);};
 canvas.addEventListener('wheel',e=>{e.preventDefault();state.zoom=Math.max(.5,Math.min(2.5,state.zoom*Math.exp(-e.deltaY*.001)));schedule(state);},{passive:false});
 new ResizeObserver(()=>schedule(state)).observe(canvas);
}
host.style.gridTemplateRows=`repeat(${panels.length===2?1:2},minmax(0,1fr))`;
host.style.gridTemplateColumns=`repeat(${panels.length===2?2:3},minmax(0,1fr))`;
for(const b of data.buttons){const button=document.createElement('button');button.textContent=b.label;button.onclick=()=>{visible=b.visible;for(const x of controls.children)x.classList.remove('active');button.classList.add('active');panels.forEach(schedule);};controls.append(button);if(JSON.stringify(visible)===JSON.stringify(b.visible))button.classList.add('active');}
const groups=new Set();for(const t of data.traces){if(!t.name||groups.has(t.legendgroup||t.name))continue;const group=t.legendgroup||t.name;groups.add(group);const b=document.createElement('button');b.textContent=t.name;b.style.setProperty('--swatch',t.color||t.line?.color||t.marker?.color||'#666');b.onclick=()=>{hidden.has(group)?hidden.delete(group):hidden.add(group);b.classList.toggle('muted',hidden.has(group));panels.forEach(schedule);};legend.append(b);}
function schedule(p){if(p.pending)return;p.pending=true;requestAnimationFrame(()=>{p.pending=false;draw(p);});}
function draw(p){
 const started=performance.now(),w=p.canvas.clientWidth,h=p.canvas.clientHeight;if(!w||!h)return;
 const ratio=Math.min(devicePixelRatio||1,2);if(p.canvas.width!==Math.round(w*ratio)||p.canvas.height!==Math.round(h*ratio)){p.canvas.width=Math.round(w*ratio);p.canvas.height=Math.round(h*ratio);}
 const c=p.ctx;c.setTransform(ratio,0,0,ratio,0,0);c.clearRect(0,0,w,h);
 const ranges=['x','y','z'].map(a=>p.scene[a+'axis'].range),center=ranges.map(r=>(r[0]+r[1])/2),extent=Math.max(...ranges.map(r=>r[1]-r[0]));
 const cy=Math.cos(p.yaw),sy=Math.sin(p.yaw),cp=Math.cos(p.pitch),sp=Math.sin(p.pitch),scale=Math.min(w,h)*.58*p.zoom;
 const project=v=>{const [x,y,z]=v.map((q,i)=>(q-center[i])/extent);return [w/2+scale*(-sy*x+cy*y),h/2-scale*(-sp*cy*x-sp*sy*y+cp*z),cp*cy*x+cp*sy*y+sp*z];};
 const primitives=[];
 for(let ti=0;ti<data.traces.length;ti++){
  const t=data.traces[ti];if(t.scene!==p.id||!visible[ti]||hidden.has(t.legendgroup||t.name))continue;
  const pts=t.x.map((x,i)=>x===null||t.y[i]===null||t.z[i]===null?null:project([x,t.y[i],t.z[i]]));
  const add=(kind,indices,color,alpha,width,label)=>{const ps=indices.map(i=>pts[i]);if(ps.some(x=>!x))return;primitives.push({kind,ps,color,alpha,width,label,depth:ps.reduce((s,x)=>s+x[2],0)/ps.length});};
  if(t.type==='mesh3d')for(let j=0;j<t.i.length;j++)add('face',[t.i[j],t.j[j],t.k[j]],t.color,t.opacity??1);
  else {
   if(t.mode.includes('lines'))for(let j=1;j<pts.length;j++)add('line',[j-1,j],t.line.color,1,Math.max(1,t.line.width*.6));
   if(t.mode.includes('markers'))for(let j=0;j<pts.length;j++)add('point',[j],t.marker.color,1,t.marker.size*.65,t.mode.includes('text')?(Array.isArray(t.text)?t.text[j]:t.text):null);
  }
 }
 // Painter's order for the transparent projected faces, edges and vertices.
 primitives.sort((a,b)=>a.depth-b.depth);
 for(const a of primitives){c.globalAlpha=a.alpha;c.fillStyle=c.strokeStyle=a.color;c.lineWidth=a.width||1;c.beginPath();const v=a.ps[0];
  if(a.kind==='point'){c.arc(v[0],v[1],a.width,0,2*Math.PI);c.fill();if(a.label){c.globalAlpha=1;c.font='11px Arial';c.fillText(a.label,v[0]+6,v[1]-6);}}
  else{c.moveTo(v[0],v[1]);for(const x of a.ps.slice(1))c.lineTo(x[0],x[1]);if(a.kind==='face'){c.closePath();c.fill();}else c.stroke();}
 }
 c.globalAlpha=1;c.strokeStyle='#9aa2a8';c.fillStyle='#56616a';c.lineWidth=.7;c.font='11px Arial';
 const origin=ranges.map(r=>r[0]);
 for(let i=0;i<3;i++){const end=[...origin];end[i]=ranges[i][1];const a=project(origin),b=project(end);c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.stroke();c.fillText(p.scene[['xaxis','yaxis','zaxis'][i]].title.text,b[0]+4,b[1]-3);}
 p.lastDrawMs=performance.now()-started;p.draws=(p.draws||0)+1;
}
document.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','PageUp','PageDown','Escape'].includes(e.key)){parent.postMessage({type:'fiber-plot-key',key:e.key},'*');e.preventDefault();}});
window.plotViewer={data,panels,render:()=>panels.forEach(draw)};panels.forEach(schedule);
})();
