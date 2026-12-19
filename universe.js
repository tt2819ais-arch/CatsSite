// The planet is a ray-traced sphere. Its surface normals are also the points on
// the unit globe which we rotate and project onto the longitude/latitude maps.
const TAU = Math.PI * 2;
const palette = [[1, .45, .2], [.68, .68, 1], [.28, .67, 1]];
const urls = ['mars', 'moon', 'neptune'].map(id => 'images/' + id + '.webp');
const mix = (a,b,t) => a + (b-a)*t;
const limit = (x,lo=0,hi=1) => Math.min(hi, Math.max(lo,x));
const smooth = t => t*t*(3-2*t);
const vertexSource = `
attribute vec2 aPoint;
varying vec2 uv;
void main(){
  gl_Position = vec4(aPoint,0.,1.);
  uv = aPoint * vec2(.5,-.5)+.5;
}`;

const fragmentSource = `
precision highp float;
varying vec2 uv;
uniform vec2 size, center;
uniform float radius, yaw, pitch, focus, blend, clock;
uniform vec3 tint;
uniform sampler2D mapA, mapB;
const float PI=3.14159265359;
mat2 turn(float a){
  float c=cos(a), s=sin(a);
  return mat2(c,s,-s,c);
}
vec3 surface(sampler2D tex,vec2 coord){
  // Cross-fade over a narrow strip at the map seam.
  coord.x=fract(coord.x)*.972;
  vec3 c=texture2D(tex,coord).rgb;
  if(coord.x < .028){
    vec3 other=texture2D(tex,coord+vec2(.972,0.)).rgb;
    c=mix(other,c,smoothstep(0.,.028,coord.x));
  }
  return c;
}
void main(){
  vec2 p=(uv*size-center)*vec2(1.,-1.)/radius;
  float r=length(p);
  float aa=1./radius;
  float limb=r-1.;
  float halo=0.;
  vec3 color=vec3(0.);
  float alpha=0.;
  vec3 light=normalize(mix(vec3(-.34,.34,-.88),vec3(-.78,.53,.26),focus));
  float litSide=clamp(.65 + dot(p,light.xy)*.6,0.,1.);
  if(limb<.44){
    float outD=max(0.,limb);
    float k=mix(2.6,.74,focus);
    halo=(.21*exp(-outD*10.*k)+.37*exp(-outD*39.*k)+.61*exp(-outD*194.*k))*litSide;
    alpha=clamp(halo,0.,1.);
    color=mix(tint,vec3(1.,.92,.93),.26*exp(-outD*100.))*alpha;
  }
  if(limb<aa){
    vec3 n=vec3(p,sqrt(max(0.,1.-r*r)));
    vec3 local=n;
    local.xy=turn(-.23)*local.xy;
    local.yz=turn(pitch)*local.yz;
    vec2 coord=vec2(atan(local.x,local.z)/(2.*PI)+.5+yaw, .5-asin(clamp(local.y,-1.,1.))/PI);
    vec3 albedo=mix(surface(mapA,coord),surface(mapB,coord),blend);
    float ndl=dot(n,light);
    float sun=pow(max(0.,ndl+.055),.74);
    vec3 shade=vec3(.014,.014,.056)+albedo*vec3(.092,.067,.135);
    vec3 land=shade + albedo*sun*mix(1.38,1.14,focus);
    float fresnel=pow(1.-n.z,3.);
    vec3 air=mix(tint,vec3(1.,.75,.65),.15*(1.-focus));
    land+=air*(fresnel*.87+.08)*litSide;
    land+=vec3(1.,.86,.75)*exp(-abs(limb)*mix(530.,185.,focus))*litSide*.76;
    float cover=1.-smoothstep(-aa,aa,limb);
    color=mix(color,land,cover);
    alpha=mix(alpha,1.,cover);
  }
  if(focus>.01){
    // Inclined orbit. Its back half is occluded by the globe.
    vec2 q=turn(-.33)*p;
    float a=clock*.28+.85;
    vec2 orbit=vec2(cos(a)*1.48,-sin(a)*.39);
    float spin=distance(q,orbit);
    float line=abs(length(q/vec2(1.48,.39))-1.)*.39;
    float nearSide=1.-step(0.,q.y);
    float show=focus*max(nearSide,smoothstep(1.-aa,1.+aa,r));
    float path=(1.-smoothstep(.0,aa*1.6,line))*(.2+.34*nearSide);
    float spark=exp(-spin*25.)*.85+(1.-smoothstep(.014,.018+aa,spin));
    float orbitOpacity=show*clamp(path+spark,0.,1.);
    color=mix(color,mix(tint,vec3(1.),.66),orbitOpacity);
    alpha=alpha+orbitOpacity*(1.-alpha);
  }
  gl_FragColor=vec4(color,alpha);
}`;

function makeGL(canvas) {
  const gl=canvas.getContext('webgl',{alpha:true,antialias:false,depth:false,premultipliedAlpha:true,powerPreference:'low-power'});
  if(!gl)return;
  function compile(type,src) {
    const sh=gl.createShader(type);
    gl.shaderSource(sh,src);gl.compileShader(sh);
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
    return sh;
  }
  const program=gl.createProgram();
  gl.attachShader(program,compile(gl.VERTEX_SHADER,vertexSource));
  gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragmentSource));
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const a=gl.getAttribLocation(program,'aPoint');
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);gl.enableVertexAttribArray(a);
  const u={};
  for(const name of ['size','center','radius','yaw','pitch','focus','blend','clock','tint','mapA','mapB']){
    u[name]=gl.getUniformLocation(program,name);
  }
  gl.uniform1i(u.mapA,0);gl.uniform1i(u.mapB,1);
  const textures=new Map();
  function texture(slot,image){
    gl.activeTexture(gl.TEXTURE0+slot);
    if(textures.has(image)){gl.bindTexture(gl.TEXTURE_2D,textures.get(image));return}
    const tex=gl.createTexture();
    textures.set(image,tex);gl.bindTexture(gl.TEXTURE_2D,tex);
    for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
    for(const f of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,f,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,image);
  }
  return ({w,h,x,y,r,yaw,pitch,focus,blend,clock,tint,front,back})=>{
    const d=canvas.width/w;
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.uniform2f(u.size,canvas.width,canvas.height);gl.uniform2f(u.center,x*d,y*d);
    gl.uniform1f(u.radius,r*d);gl.uniform1f(u.yaw,yaw);gl.uniform1f(u.pitch,pitch);
    gl.uniform1f(u.focus,focus);gl.uniform1f(u.blend,blend);gl.uniform1f(u.clock,clock);
    gl.uniform3fv(u.tint,tint);texture(0,back);texture(1,front);
    // The oversized horizon only occupies the last third of the screen.
    gl.clear(gl.COLOR_BUFFER_BIT);
    const top=focus>.001?0:Math.max(0,Math.floor((y-1.24*r)*d));
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0,0,canvas.width,Math.max(0,canvas.height-top));
    gl.drawArrays(gl.TRIANGLES,0,3);gl.disable(gl.SCISSOR_TEST);
  }
}

// Software projection for browsers with hardware acceleration disabled.
// Only compute the visible part of the sphere, with a bounded pixel budget.
function makeCPU(canvas){
  const ctx=canvas.getContext('2d');
  const buf=document.createElement('canvas'), screen=buf.getContext('2d');
  const surfaces=new Map();
  function pixels(image){
    if(!surfaces.has(image)){
      const c=document.createElement('canvas');c.width=1024;c.height=512;
      const b=c.getContext('2d',{willReadFrequently:true});b.drawImage(image,0,0,1024,512);
      surfaces.set(image,b.getImageData(0,0,1024,512).data);
    }
    return surfaces.get(image);
  }
  return ({w,h,x,y,r,yaw,pitch,focus,blend,clock,tint,front,back})=>{
    const d=canvas.width/w, S=Math.min(d,focus>.95?320/r:1440/w);
    ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);
    const tex=pixels(blend<.5?back:front);
    const col=tint.map(t=>Math.round(t*255)).join(',');
    const glow=ctx.createRadialGradient(x,y,r*.995,x,y,r*(1.14+.15*focus));
    glow.addColorStop(0,'rgba('+col+',.96)');glow.addColorStop(.065,'rgba('+col+',.4)');
    glow.addColorStop(.31,'rgba('+col+',.12)');glow.addColorStop(1,'rgba('+col+',0)');
    ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
    function orbit(start){
      if(!focus)return;
      ctx.save();ctx.translate(x,y);ctx.rotate(-.33);
      ctx.strokeStyle='rgba(255,255,255,'+.44*focus+')';ctx.lineWidth=1;
      ctx.beginPath();ctx.ellipse(0,0,1.48*r,.39*r,0,start,start+Math.PI);ctx.stroke();
      const t=clock*.28+.85;
      if((Math.sin(t)>0)===(start===0)){
        ctx.fillStyle='white';ctx.shadowColor='rgb('+col+')';ctx.shadowBlur=15;
        ctx.beginPath();ctx.arc(Math.cos(t)*r*1.48,Math.sin(t)*r*.39,4,0,TAU);ctx.fill();
      }
      ctx.restore();
    }
    orbit(Math.PI);
    const left=Math.max(0,x-r), top=Math.max(0,y-r);
    const W=Math.ceil((Math.min(x+r,w)-left)*S), H=Math.ceil((Math.min(y+r,h)-top)*S);
    if(W<=0||H<=0)return;
    if(buf.width!==W||buf.height!==H){buf.width=W;buf.height=H}
    const frame=screen.createImageData(W,H), a=frame.data;
    const c=Math.cos(pitch),s=Math.sin(pitch), cr=Math.cos(.23),sr=Math.sin(.23);
    const lx=mix(-.34,-.78,focus),ly=mix(.34,.53,focus),lz=mix(-.88,.26,focus);
    for(let j=0;j<H;j++){
      const ny=(y-top-j/S)/r;
      const row=1-ny*ny;
      for(let i=0;i<W;i++){
        const nx=(left+i/S-x)/r;
        const nz2=row-nx*nx;
        if(nz2<=0)continue;
        const nz=Math.sqrt(nz2);
        const X=nx*cr+ny*sr,Y=ny*cr-nx*sr;
        const u=(Math.floor((.5+yaw+Math.atan2(X,Y*s+nz*c)/TAU)*1024)&1023);
        const v=limit(Math.floor((.5-Math.asin(Y*c-nz*s)/Math.PI)*512),0,511);
        const source=(u+v*1024)*4, target=(j*W+i)*4;
        const light=nx*lx+ny*ly;
        const diff=.075+1.23*Math.max(0,light+nz*lz+.07)**.74;
        const edge=(.87*(1-nz)**3+.06)*(.65+.6*light)*255;
        const line=175*Math.max(0,1-nz2*155);
        a[target]=tex[source]*diff+edge*tint[0]+line+4;
        a[target+1]=tex[source+1]*diff+edge*tint[1]+line+4;
        a[target+2]=tex[source+2]*diff+edge*tint[2]+line+14;
        a[target+3]=255;
      }
    }
    screen.putImageData(frame,0,0);ctx.drawImage(buf,left,top,W/S,H/S);orbit(0);
  }
}

function starfield(canvas){
  const ctx=canvas.getContext('2d');
  let seed=814;
  function rand(){seed=seed*16807%2147483647;return seed/2147483647}
  const stars=Array.from({length:470},()=>({x:rand()-.5,y:rand()-.5,z:rand(),phase:rand()*TAU}));
  function flare(x,y,size,alpha){
    ctx.save();ctx.translate(x,y);ctx.scale(size,size);
    const g=ctx.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,'#fff');g.addColorStop(.12,'#d7e1ff');g.addColorStop(.25,'#aaaaff44');g.addColorStop(1,'#968aff00');
    ctx.fillStyle=g;ctx.globalAlpha=alpha;ctx.fillRect(-1,-1,2,2);
    ctx.fillStyle='#fffbec';ctx.beginPath();
    ctx.moveTo(-.77,0);ctx.quadraticCurveTo(0,0,0,-1);ctx.quadraticCurveTo(0,0,.77,0);
    ctx.quadraticCurveTo(0,0,0,1);ctx.quadraticCurveTo(0,0,-.77,0);ctx.fill();ctx.restore()
  }
  return (w,h,clock,px,py,warp)=>{
    const d=canvas.width/w;
    ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);
    ctx.fillStyle='#fff9f5';ctx.strokeStyle='#e6e2ff';
    const count=Math.max(120,Math.min(470,Math.round(w*h/3000)));
    for(let i=0;i<count;i++){
      const s=stars[i],z=s.z;
      const parallax=.25+z*.75;
      const step=1+warp*z*.23;
      const x=w*(.5+s.x*step)-px*parallax*22+5*Math.sin(clock*.13+s.phase);
      const y=h*(.5+s.y*step)-py*parallax*19+5*Math.cos(clock*.18+s.phase);
      const flicker=.66+.32*Math.sin(s.phase+clock*(.6+z*.67));
      ctx.globalAlpha=flicker*(.25+.75*z);
      if(warp>.02){
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-warp*s.x*z*90,y-warp*s.y*z*90);
        ctx.stroke();
      }else if(i%27===4){flare(x,y,5+z*6,flicker)}
      else{ctx.beginPath();ctx.arc(x,y,.4+z*.88,0,TAU);ctx.fill()}
    }
    const phase=clock%8.5;
    if(phase<1.6){
      const k=phase/1.6;
      const x=w*(.44-.31*k),y=h*(.063+.21*k);
      const tail=Math.min(145,w*.12);
      const trail=ctx.createLinearGradient(x,y,x+tail,y-tail*.38);
      trail.addColorStop(0,'#fff');trail.addColorStop(.09,'#f8e5ffbd');trail.addColorStop(1,'#ddd6ff00');
      ctx.globalAlpha=Math.sin(k*Math.PI)*.8;ctx.strokeStyle=trail;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+tail,y-.38*tail);ctx.stroke();
      flare(x,y,5,ctx.globalAlpha);
    }
    ctx.globalAlpha=1;
  }
}

export function createUniverse(root, target, reduced){
  const stars=document.querySelector('#stars');
  let canvas=document.querySelector('#world'), paint, software=false;
  const drawStars=starfield(stars);
  function setup(){
    try{paint=makeGL(canvas)}catch{paint=null}
    if(!paint){
      const backup=canvas.cloneNode();
      canvas.replaceWith(backup);canvas=backup;
      software=true;paint=makeCPU(canvas);
    }
  }
  setup();
  const images=urls.map(url=>{const img=new Image();img.src=url;return img});
  let from=0,to=0,mode=false,focus=0,fade=1,age=10,yaw=0,pitch=.5,v=0;
  let mouseX=0,mouseY=0,px=0,py=0,w,h,cx,cy,rad;
  let prev=0,lastPaint=-1,lastStars=-1,clock=.4,dirty=true,frame=0;
  let grab=null,resizeRequested=true;

  function resize(){
    w=root.clientWidth;h=root.clientHeight;
    const d=Math.min(devicePixelRatio||1,1.8,Math.sqrt(2950000/(w*h)));
    for(const c of [canvas,stars]){
      c.width=Math.round(w*d);c.height=Math.round(h*d);
    }
    const box=root.getBoundingClientRect();
    const disk=target.getBoundingClientRect();
    if(disk.width){
      cx=disk.left+disk.width/2-box.left;cy=disk.top+disk.height/2-box.top;rad=disk.width/2;
    }else if(!rad){cx=w*.717;cy=h*.49;rad=.17*w}
    resizeRequested=false;dirty=true;
  }
  function wake(){
    if(!frame&&!document.hidden)frame=requestAnimationFrame(loop);
  }
  function refresh(){dirty=true;wake()}
  function loop(now){
    frame=0;
    if(document.hidden||document.querySelector('dialog[open]'))return;
    if(resizeRequested)resize();
    const calm=reduced.matches;
    const dt=Math.min(.05,(now-prev)/1000);prev=now;
    const before=focus;
    if(!calm){
      clock+=dt;age+=dt;fade=Math.min(1,fade+dt*1.35);
      focus=limit(focus+dt*(mode?1:-1)*1.01);
      px=mix(px,mouseX,1-Math.exp(-dt*5.2));
      py=mix(py,mouseY,1-Math.exp(-dt*5.2));
      if(!grab){yaw+=dt*(v+.011*focus+.00135);v*=Math.exp(-dt*3.1)}
    }else{age=10;fade=1;focus=mode?1:0;px=py=0;v=0}
    if(Math.abs(mouseX-px)>.0005||Math.abs(mouseY-py)>.0005||dirty){
      root.style.setProperty('--x',px.toFixed(4));root.style.setProperty('--y',py.toFixed(4));
    }
    const f=smooth(focus),b=smooth(fade);
    if(dirty||now-lastStars>31){
      drawStars(w,h,clock,px,py,age>.84?0:Math.sin(Math.PI*age/.84));lastStars=now
    }
    const live=before!==focus||age<1||!!grab;
    if(dirty||now-lastPaint>(live?(software?29:0):(f?30:110))){
      const front=images[to].naturalWidth?images[to]:images[from];
      const back=images[from].naturalWidth?images[from]:front;
      if(front.naturalWidth){
        const tall=h>=w;
        const radius=w*(tall?2.45:1.04);
        const x=mix(w*1.06-px*6,cx,f);
        const y=mix(radius+h*(tall?.432:.69)-py*3,cy,f);
        paint({w,h,x,y,r:mix(radius,rad,f),yaw,pitch:mix(.63,pitch,f),focus:f,blend:b,clock,
          tint:palette[to].map((p,i)=>mix(palette[from][i],p,b)),front,back});
      }
      lastPaint=now;
    }
    dirty=false;
    if(!calm)wake();
  }
  for(const image of images)image.addEventListener('load',refresh);
  const relayout=()=>{resizeRequested=true;refresh()};
  new ResizeObserver(relayout).observe(root);
  document.addEventListener('visibilitychange',refresh);
  reduced.addEventListener('change',refresh);
  for(const dialog of document.querySelectorAll('dialog'))dialog.addEventListener('close',refresh);
  canvas.addEventListener('webglcontextlost',event=>event.preventDefault());
  canvas.addEventListener('webglcontextrestored',()=>{setup();relayout()});
  root.addEventListener('pointermove',e=>{
    if(e.pointerType==='touch'||grab||reduced.matches)return;
    mouseX=e.clientX/w*2-1;mouseY=e.clientY/h*2-1
  });
  root.addEventListener('pointerleave',()=>{mouseX=mouseY=0});
  target.addEventListener('pointerdown',e=>{
    if(grab||!e.isPrimary)return;
    target.setPointerCapture(e.pointerId);
    grab={x:e.clientX,y:e.clientY,id:e.pointerId,time:e.timeStamp};v=0
  });
  target.addEventListener('pointermove',e=>{
    if(grab?.id!==e.pointerId)return;
    const delta=(grab.x-e.clientX)/rad/TAU*1.55;
    yaw+=delta;pitch=limit(pitch+(grab.y-e.clientY)/rad,-1.34,1.34);
    v=limit(delta*1000/Math.max(8,e.timeStamp-grab.time),-1,1);
    grab.x=e.clientX;grab.y=e.clientY;grab.time=e.timeStamp;refresh()
  });
  target.addEventListener('lostpointercapture',e=>{if(e.pointerId===grab?.id)grab=null});
  target.addEventListener('keydown',e=>{
    if(!e.key.startsWith('Arrow'))return;
    e.preventDefault();e.stopPropagation();
    if(e.key==='ArrowRight')yaw-=.053;
    if(e.key==='ArrowLeft')yaw+=.053;
    pitch=limit(pitch+(e.key==='ArrowUp'?.16:e.key==='ArrowDown'?-.16:0),-1.34,1.34);refresh()
  });
  wake();
  return (index,map)=>{
    if(index!==to){from=to;to=index;fade=0;v=0;pitch=.34}
    mode=map;age=0;relayout();
  }
}
