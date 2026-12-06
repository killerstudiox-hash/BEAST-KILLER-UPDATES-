/* =====================================================================
   BEAST KILLER — 3D stages. One home stage per beast, built from code:
   terrain, sky, props, animated water/foliage, fog and weather (no fire).
   The camera is matched to the fighters, so the floor lines up with
   their feet and the scenery moves with real perspective.
   ===================================================================== */
(function(){
const PPU=98.9, CAM_H=2.0, CAM_D=10, FOVF=1/Math.tan(20*Math.PI/180), ASP=1280/720, SHIFT=-0.284;
// kinds: 0 solid, 1 foliage (sways), 2 water, 3 lava, 4 emissive glow, 5 ground (noise), 6 waterfall
function rnd(seed){ let s=seed>>>0||1; return ()=>((s=Math.imul(s^s>>>15,2246822507)^Math.imul(s^s>>>13,3266489909),(s^=s>>>16)>>>0)/4294967296); }
function hexc(h){ const n=parseInt(h.slice(1),16); return [(n>>16&255)/255,(n>>8&255)/255,(n&255)/255]; }
const mixc=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);

class Mesh{
  constructor(){ this.p=[]; this.n=[]; this.c=[]; this.k=[]; }
  tri(a,b,c,col,k,flat=true,na,nb,nc){
    let n=na; if(flat||!na){ const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]], v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];
      n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]; const l=Math.hypot(...n)||1; n=n.map(x=>x/l); na=nb=nc=n; }
    this.p.push(...a,...b,...c); this.n.push(...na,...nb,...nc);
    const cc=Array.isArray(col[0])?col:[col,col,col]; this.c.push(...cc[0],...cc[1],...cc[2]); this.k.push(k,k,k);
  }
  quad(a,b,c,d,col,k){ this.tri(a,b,c,col,k); this.tri(a,c,d,col,k); }
  box(x,y,z,sx,sy,sz,col,k=0,ry=0){
    const c=Math.cos(ry),s=Math.sin(ry), P=(dx,dy,dz)=>[x+dx*c+dz*s,y+dy,z-dx*s+dz*c];
    const h=[sx/2,sz/2], v=[ [P(-h[0],0,h[1]),P(h[0],0,h[1]),P(h[0],sy,h[1]),P(-h[0],sy,h[1])], [P(h[0],0,-h[1]),P(-h[0],0,-h[1]),P(-h[0],sy,-h[1]),P(h[0],sy,-h[1])] ];
    const [f,b]=v; this.quad(f[0],f[1],f[2],f[3],col,k); this.quad(b[0],b[1],b[2],b[3],col,k);
    this.quad(b[1],f[0],f[3],b[2],col,k); this.quad(f[1],b[0],b[3],f[2],col,k);
    this.quad(f[3],f[2],b[3],b[2],col.map?col.map(v=>v*1.08):col,k);
  }
  cyl(x,y,z,r1,r2,h,seg,col,k=0,topCol){
    for(let i=0;i<seg;i++){ const a0=i/seg*Math.PI*2,a1=(i+1)/seg*Math.PI*2;
      const p=(r,a,yy)=>[x+Math.cos(a)*r,y+yy,z+Math.sin(a)*r];
      const n0=[Math.cos(a0),.3,Math.sin(a0)],n1=[Math.cos(a1),.3,Math.sin(a1)];
      this.tri(p(r1,a0,0),p(r1,a1,0),p(r2,a1,h),col,k,false,n0,n1,n1); if(r2>0) this.tri(p(r1,a0,0),p(r2,a1,h),p(r2,a0,h),col,k,false,n0,n1,n0);
      if(r2>0&&topCol) this.tri([x,y+h,z],p(r2,a0,h),p(r2,a1,h),topCol,k); }
  }
  blob(x,y,z,r,col,k=0,sq=[1,1,1],R=Math.random,jit=.18,seg=7){
    const V=[]; for(let i=0;i<=seg;i++){ const row=[]; const th=i/seg*Math.PI;
      for(let j=0;j<=seg*2;j++){ const ph=j/(seg*2)*Math.PI*2; const rr=r*(1+(R()-.5)*jit*(i>0&&i<seg?1:0));
        row.push([x+Math.sin(th)*Math.cos(ph)*rr*sq[0], y+Math.cos(th)*rr*sq[1], z+Math.sin(th)*Math.sin(ph)*rr*sq[2]]); }
      if(i>0) for(let j=0;j<seg*2;j++) row[seg*2]=row[0]; V.push(row); }
    for(let i=0;i<seg;i++) for(let j=0;j<seg*2;j++){ const a=V[i][j],b=V[i][j+1],c=V[i+1][j+1],d=V[i+1][j];
      const cc=Array.isArray(col)&&typeof col[0]==='function'?col[0](a[1]):col; this.tri(a,c,b,cc,k); this.tri(a,d,c,cc,k); }
  }
  grid(x0,x1,z0,z1,nx,nz,hf,cf,k=5){
    const P=(i,j)=>{ const x=x0+(x1-x0)*i/nx, z=z0+(z1-z0)*j/nz; return [x,hf(x,z),z]; };
    for(let i=0;i<nx;i++) for(let j=0;j<nz;j++){ const a=P(i,j),b=P(i+1,j),c=P(i+1,j+1),d=P(i,j+1);
      this.tri(a,c,b,cf(a[0],a[2],a[1]),k); this.tri(a,d,c,cf(a[0],a[2],a[1]),k); }
  }
  ridge(z,x0,x1,n,base,hf,col,k=0,depth=6){
    for(let i=0;i<n;i++){ const xa=x0+(x1-x0)*i/n, xb=x0+(x1-x0)*(i+1)/n, ha=hf(xa), hb=hf(xb);
      this.quad([xa,base,z],[xb,base,z],[xb,ha,z],[xa,ha,z],col,k); this.quad([xa,ha,z],[xb,hb,z],[xb,hb*.8,z-depth],[xa,ha*.8,z-depth],col.map(v=>v*1.1),k); }
  }
}
// ---------------- props
const P={
  pine(m,x,z,h,col=[.1,.3,.15],trunk=[.25,.16,.1],snow=null){ m.cyl(x,0,z,.12*h/3,.08*h/3,h*.3,6,trunk);
    for(let i=0;i<3;i++){ const y=h*(.22+i*.22), r=h*(.32-i*.08); m.cyl(x,y,z,r,0,h*.42,7,i===2&&snow?snow:col,1); if(snow) m.cyl(x,y+h*.3,z,r*.35,0,h*.14,7,snow,1); } },
  palm(m,x,z,h,R,col=[.15,.45,.15]){ let px=x,py=0; const lean=(R()-.5)*.5;
    for(let i=0;i<6;i++){ const nx=px+lean*h*.06,ny=py+h/6; m.cyl(px,py,z,.16-.015*i,.13-.015*i,h/6+.05,6,[.35,.25,.15]); px=nx; py=ny; }
    for(let a=0;a<7;a++){ const an=a/7*Math.PI*2, L=h*.5, ex=px+Math.cos(an)*L, ez=z+Math.sin(an)*L*.6, ey=py-h*.12;
      m.tri([px,py+.1,z],[ex,ey,ez],[px+Math.cos(an+.35)*L*.45,py+.05,z+Math.sin(an+.35)*L*.3],col,1); m.tri([px,py+.1,z],[px+Math.cos(an-.35)*L*.45,py+.05,z+Math.sin(an-.35)*L*.3],[ex,ey,ez],col.map(v=>v*.8),1); } },
  acacia(m,x,z,h,R){ m.cyl(x,0,z,.14,.09,h*.7,6,[.3,.2,.12]); m.cyl(x+.3,h*.5,z,.08,.05,h*.35,5,[.3,.2,.12]);
    m.blob(x,h*.85,z,h*.55,[.35,.42,.12],1,[1.4,.22,1],R,.3); m.blob(x+.6,h*.95,z+.2,h*.35,[.4,.45,.14],1,[1.3,.2,1],R,.3); },
  dead(m,x,z,h,R,col=[.18,.16,.12]){ m.cyl(x,0,z,.2,.1,h*.6,5,col); let y=h*.5;
    for(let i=0;i<4;i++){ const a=R()*6.28, L=h*(.25+R()*.25); m.cyl(x,y,z,.07,.01,L,4,col); const ex=x+Math.cos(a)*L*.7, ez=z+Math.sin(a)*L*.4;
      m.tri([x,y,z],[ex,y+L*.7,ez],[x+.05,y+.1,z],col,1); y+=h*.1; } },
  rock(m,x,y,z,r,R,col=[.4,.38,.36],sq=[1,.7,1]){ m.blob(x,y,z,r,col,0,sq,R,.35,5); },
  pillar(m,x,z,h,col=[.55,.5,.42],r=.45){ m.box(x,0,z,r*2.6,.3,r*2.6,col.map(v=>v*.85)); m.cyl(x,.3,z,r,r*.92,h,10,col,0,col); m.box(x,h+.3,z,r*2.6,.35,r*2.6,col.map(v=>v*.9)); },
  torch(m,x,z,h=2.2,glow=[.75,.9,1]){ const st=[.5,.48,.45]; m.box(x,0,z,.7,.25,.7,st.map(v=>v*.85)); m.cyl(x,.25,z,.16,.13,h*.55,6,st); m.box(x,.25+h*.55,z,.62,.5,.62,st.map(v=>v*.92));
    m.box(x,.3+h*.55,z,.3,.38,.66,glow,4); m.cyl(x,.75+h*.55,z,.5,0,.4,4,st.map(v=>v*.8)); },
  banner(m,x,z,h,col){ m.cyl(x,0,z,.06,.05,h,4,[.25,.2,.15]); m.quad([x+.05,h-.2,z],[x+1.1,h-.2,z],[x+1.1,h-2.4,z+.05],[x+.05,h-2.2,z],col,1); m.tri([x+.05,h-2.2,z],[x+1.1,h-2.4,z+.05],[x+.58,h-2.9,z+.05],col.map(v=>v*.8),1); },
  maple(m,x,z,h,R,col=[.78,.12,.1]){ m.cyl(x,0,z,.16,.1,h*.6,6,[.28,.18,.12]); m.blob(x,h*.78,z,h*.38,col,1,[1.3,.75,1.1],R,.35,5); m.blob(x+h*.25,h*.62,z+.2,h*.26,col.map(v=>v*.85),1,[1.2,.7,1],R,.3,4); },
  reed(m,x,z,h,col=[.35,.5,.2]){ m.cyl(x,0,z,.03,.01,h,3,col,1); m.cyl(x,h*.75,z,.06,.05,h*.2,4,[.35,.22,.12],1); },
  log(m,x,z,L,ry){ m.box(x,.25,z,L,.5,.5,[.32,.22,.14],0,ry); },
  flag(m,x0,x1,z,h,R){ const n=9; for(let i=0;i<n;i++){ const x=x0+(x1-x0)*(i+.5)/n, y=h-Math.sin((i+.5)/n*Math.PI)*.9; const c=[[.9,.2,.2],[.2,.4,.9],[.95,.85,.2],[.2,.7,.3],[.95,.95,.95]][i%5];
    m.tri([x-.3,y,z],[x+.3,y,z],[x,y-.6,z+.05],c,1); } m.cyl(x0,0,z,.05,.05,h,4,[.3,.25,.2]); m.cyl(x1,0,z,.05,.05,h,4,[.3,.25,.2]); },
  tuft(m,x,z,s,col){ for(let k=0;k<3;k++){ const a=k*2.1; m.tri([x,0,z],[x+Math.cos(a)*.12*s,0,z+Math.sin(a)*.12*s],[x+Math.cos(a)*.2*s,.45*s,z+Math.sin(a)*.2*s],col,1); } },
  lantern(m,x,y,z,col=[1,.6,.2]){ m.blob(x,y,z,.22,col,4,[1,1.2,1],Math.random,.05,5); },
  torii(m,x,z,w,h,col=[.65,.08,.05]){ m.cyl(x-w/2,0,z,.22,.2,h,8,col); m.cyl(x+w/2,0,z,.22,.2,h,8,col); m.box(x,h-.6,z,w+.6,.25,.3,col); m.box(x,h,z,w+1.6,.35,.45,[.1,.08,.08]); },
  flower(m,x,z,col){ m.cyl(x,0,z,.02,.02,.35,3,[.2,.5,.2],1); m.blob(x,.4,z,.09,col,1,[1,.6,1],Math.random,.1,3); },
  mushroom(m,x,z,s,col){ m.cyl(x,0,z,.08*s,.07*s,.5*s,6,[.95,.9,.85]); m.blob(x,.5*s,z,.35*s,col,0,[1,.5,1],Math.random,.05,5); },
  bush(m,x,z,s,R,col=[.15,.4,.15]){ m.blob(x,s*.4,z,s,col,1,[1.3,.8,1],R,.35,5); },
  skull(m,x,y,z,s,col=[.85,.8,.7]){ m.blob(x,y,z,s,col,0,[1,.9,1],Math.random,.05,6); m.box(x,y-s*.9,z+s*.2,s*1.1,s*.5,s*.8,col); m.blob(x-s*.35,y,z+s*.85,s*.22,[.05,0,0],0,[1,1,.3],Math.random,0,4); m.blob(x+s*.35,y,z+s*.85,s*.22,[.05,0,0],0,[1,1,.3],Math.random,0,4); },
  crystal(m,x,z,h,col){ m.cyl(x,0,z,h*.18,0,h,5,col,4); },
};
// ground height: flat fighting floor near z=0, terrain rising further away
const hillsFn=(amp,seed=1)=>(x,z)=>{ const far=Math.max(0,-z-6); return Math.min(far*far*.0011,5)*amp*(1+Math.sin(x*.21+seed)*.5+Math.sin(x*.07+z*.13+seed*2)*.5)+Math.sin(x*.9+z*.7)*.05*Math.min(1,far); };

// ---------------- the 12 stages
const STAGES={};
const def=(i,o)=>STAGES[i]=o;
def(0,{name:'Jungle Temple',sky:{top:'#3b6fa3',hor:'#f6b26b',sun:[.5,.22,-1],sunCol:'#ffd9a0',sunSize:.9985,clouds:.5,cloudCol:'#ffe7c9',stars:0},
  light:{dir:[.4,.8,.5],col:'#ffe0b0',amb:'#6a6a7a'},fog:'#f0b98a',fogD:.009,wind:1,weather:'fireflies',
  build(m,R){ const g=hexc('#4f7a2e'), g2=hexc('#6b5a3a');
    m.grid(-70,70,8,-90,70,40,hillsFn(1.2),(x,z)=>Math.abs(z)<2.2&&Math.abs(x)<9?g2:mixc(g,hexc('#2f5a1e'),R()*.5));
    // temple: stepped pyramid
    for(let i=0;i<6;i++) m.box(0,i*1.1,-26,22-i*3.2,1.1,12-i*1.6,hexc(i%2?'#8a8070':'#7c7263'));
    m.box(0,6.6,-26,4,2.6,3.5,hexc('#6f6656')); m.box(0,6.6,-24.2,1.6,2,0.2,[.05,.04,.03]);
    for(let i=0;i<6;i++) m.box(0,i*1.1,-19.6+i*.8,3,1.1,1.2,hexc('#9a8f7c'));
    [-9,-5,5,9].forEach(x=>P.pillar(m,x,-8,4.2,hexc('#9b917f'),.4)); [-9,9].forEach(x=>P.torch(m,x*0.75,-4.5,2.2,[.7,1,.8]));
    for(let i=0;i<14;i++){ const x=(R()-.5)*20, y=1+R()*5; m.box(x,y,-20+R()*1.5,.12,1.4+R()*1.6,.12,hexc('#2f6b25'),1); }                 // vines on the temple
    m.blob(-34,0,-34,11,hexc('#5b6b4e'),0,[1,1.6,.8],R,.25,6); m.box(-30,0,-27.5,3,15,.4,hexc('#9ad8f0'),6); m.grid(-36,-24,-26,-30,6,3,()=>.05,()=>hexc('#3a8aa8'),2);   // waterfall + pool
    for(let i=0;i<6;i++) m.box(14+R()*8,0,-10-R()*6,1+R()*1.5,.6+R()*1.2,1+R(),hexc('#7a7262'),0,R());                                  // ruined blocks
    for(let i=0;i<40;i++) P.tuft(m,(R()-.5)*30,-1.5-R()*6,1+R(),hexc(R()<.5?'#3d7f2a':'#4f8f30'));
    for(let i=0;i<26;i++){ const x=(R()-.5)*90, z=-6-R()*45; if(Math.abs(x)<12&&z<-14&&z>-38) continue; P.palm(m,x,z,4+R()*4,R); }
    for(let i=0;i<20;i++) P.bush(m,(R()-.5)*60,-3.5-R()*20,.6+R()*.9,R,hexc(R()<.5?'#2f6b25':'#3d7f2a'));
    m.ridge(-85,-160,160,40,0,x=>14+Math.sin(x*.05)*8+Math.sin(x*.13)*4,hexc('#3d5b49')); }});
def(1,{name:'Moonlit Forest',sky:{top:'#050a1e',hor:'#1d3557',sun:[-.45,.28,-1],sunCol:'#e8f0ff',sunSize:.9975,moon:1,clouds:.35,cloudCol:'#3a4a6e',stars:1},
  light:{dir:[-.4,.7,.6],col:'#9fb6e8',amb:'#2a3350'},fog:'#1a2a48',fogD:.02,wind:.6,weather:'fireflies_blue',
  build(m,R){ m.grid(-70,70,8,-90,60,40,hillsFn(1),(x,z)=>mixc(hexc('#1f3326'),hexc('#2c3b2a'),R()),5);
    for(let i=0;i<70;i++){ const x=(R()-.5)*100, z=-3-R()*60; if(Math.abs(x)<6&&z>-6) continue; P.pine(m,x,z,4+R()*6,mixc(hexc('#0f2a1c'),hexc('#1b3a26'),R())); }
    for(let i=0;i<14;i++) P.rock(m,(R()-.5)*40,0,-2.5-R()*14,.4+R()*1.1,R,hexc('#4a5060'));
    m.blob(-3,0,-14,2.6,hexc('#3d4352'),0,[1.6,.9,1],R,.3,6); m.blob(5,0,-16,3.2,hexc('#3a404f'),0,[1.3,1.4,1],R,.3,6);
    for(let i=0;i<14;i++) P.mushroom(m,(R()-.5)*36,-2.5-R()*14,.6+R()*.9,hexc(R()<.5?'#7fd8ff':'#b48cff'));
    P.log(m,-7,-5,4,.4); P.log(m,9,-7,5,-.3); for(let i=0;i<30;i++) P.tuft(m,(R()-.5)*28,-1.5-R()*8,1,hexc('#2c4a32'));
    m.ridge(-110,-200,200,30,0,x=>22+Math.sin(x*.03)*10,hexc('#0a1226'));
    m.ridge(-80,-160,160,40,0,x=>10+Math.sin(x*.07)*6,hexc('#0d1830')); }});
def(2,{name:'Blood Arena',sky:{top:'#2a0d1c',hor:'#e2583e',sun:[.15,.12,-1],sunCol:'#ffb070',sunSize:.997,clouds:.6,cloudCol:'#ff8a5a',stars:.2},
  light:{dir:[.2,.6,.8],col:'#ffb080',amb:'#5a3a3a'},fog:'#c8604a',fogD:.007,wind:.3,weather:'dust',
  build(m,R){ m.grid(-60,60,8,-60,50,30,(x,z)=>0,(x,z)=>mixc(hexc('#c9a26b'),hexc('#b38755'),R()),5);
    // arena wall: ring of segments behind
    for(let i=0;i<40;i++){ const a=Math.PI*(1.05+i/40*.9), r=30, x=Math.cos(a)*r, z=Math.sin(a)*r*.75-4;
      m.box(x,0,z,5,4.5,1.2,hexc(i%2?'#7a4a32':'#6b4029'),0,-a-Math.PI/2); m.box(x,4.5,z-1.5,5,3,3,hexc('#8c5a3c'),0,-a-Math.PI/2);
      m.box(x,7.5,z-3,5,3,3,hexc('#94603f'),0,-a-Math.PI/2); if(i%4===0) m.box(x,9,z-3.5,.15,4,.15,[.3,.2,.1],0); if(i%4===0) m.box(x+.6,11,z-3.5,1.2,1.6,.05,hexc('#b01010'),1); }
    for(let i=0;i<120;i++){ const a=Math.PI*(1.05+R()*.9), r=31+R()*6, x=Math.cos(a)*r, z=Math.sin(a)*r*.75-4; m.blob(x,5+R()*5,z-2,.35,mixc(hexc('#3a2a2a'),hexc('#7a5a4a'),R()),0,[1,1.3,1],R,.1,3); }
    [-11,11].forEach(x=>{ P.torch(m,x,-6,2.6,[1,.92,.8]); P.banner(m,x*.5,-8,5,hexc('#a01818')); }); m.box(0,0,-9,6,.8,1,hexc('#6b4029'));
    for(let i=0;i<10;i++) P.banner(m,-24+i*5.3,-18-Math.abs(i-4.5)*.6,8,hexc(i%2?'#a01818':'#d8b040'));
    for(let i=0;i<20;i++) P.rock(m,(R()-.5)*34,0,-2-R()*10,.15+R()*.3,R,hexc('#9a7a52')); }});
def(3,{name:'Moon Meadow',sky:{top:'#2b1f5c',hor:'#f2a7c8',sun:[.35,.3,-1],sunCol:'#fff4e0',sunSize:.995,moon:1,clouds:.4,cloudCol:'#f7c6e0',stars:.8},
  light:{dir:[.3,.8,.6],col:'#ffe6f2',amb:'#6a5a8a'},fog:'#d99ac2',fogD:.011,wind:.8,weather:'petals',
  build(m,R){ m.grid(-70,70,8,-90,60,40,hillsFn(1.6,3),(x,z)=>mixc(hexc('#6bbf59'),hexc('#8fd06a'),R()),5);
    const fc=['#ff6fa8','#ffd84a','#ffffff','#b98cff','#ff8a4a'];
    for(let i=0;i<260;i++){ const x=(R()-.5)*50, z=-1.5-R()*25; P.flower(m,x,z,hexc(fc[i%5])); }
    for(let i=0;i<10;i++) P.mushroom(m,(R()-.5)*40,-4-R()*16,1+R()*2.5,hexc(R()<.5?'#e8453c':'#a06cff'));
    for(let i=0;i<12;i++) P.bush(m,(R()-.5)*70,-10-R()*30,1+R()*2,R,hexc('#4fa64a'));
    m.blob(0,-10,-70,22,hexc('#7fcf6a'),5,[2.4,.6,1],R,.05,8);
    m.grid(8,20,-12,-20,6,4,()=>.04,()=>hexc('#7ab8e0'),2); for(let i=0;i<9;i++) P.rock(m,8+R()*12,0,-11.5-R()*.6-(i%3)*3,.3+R()*.3,R,hexc('#9a9aa6'));
    for(let i=0;i<10;i++) P.reed(m,8+R()*12,-12-R()*8,1+R()*.6); }});
def(4,{name:'Sky Peaks',sky:{top:'#1f6fd1',hor:'#cfe9ff',sun:[.6,.45,-1],sunCol:'#fffbe8',sunSize:.9985,clouds:.8,cloudCol:'#ffffff',stars:0},
  light:{dir:[.6,.8,.3],col:'#fff6e0',amb:'#7a8aa8'},fog:'#d9ecff',fogD:.006,wind:1.4,weather:'wind',
  build(m,R){ m.grid(-24,24,8,-14,40,16,(x,z)=>{ const e=Math.max(0,Math.abs(x)-12)+Math.max(0,-z-8); return -e*e*.15; },(x,z)=>mixc(hexc('#8a8478'),hexc('#a39d90'),R()),5);
    for(let i=0;i<8;i++) P.rock(m,(R()-.5)*20,0,-3-R()*6,.5+R()*.9,R,hexc('#7d776c'));
    // peaks far away + sea of clouds
    for(let i=0;i<11;i++){ const x=(i-5)*24+(R()-.5)*10, z=-80-R()*40, h=10+R()*12, r=9+R()*5; m.cyl(x,-22,z,r,0,h+22,7,hexc('#6c7a8e'),0); m.cyl(x,(h+22)*.62-22,z,r*.38,0,(h+22)*.38,7,hexc('#f2f6ff'),0); }
    for(let i=0;i<60;i++) m.blob((R()-.5)*200,-8-R()*3,-20-R()*80,4+R()*6,hexc('#ffffff'),4,[2,.5,1.2],R,.3,4);
    P.pine(m,-11,-6,4,hexc('#244a2c'),hexc('#3a2a1a')); P.pine(m,12,-8,5,hexc('#244a2c'),hexc('#3a2a1a'));
    P.flag(m,-9,8,-7,4.5,R); m.box(-6,0,-9,2.4,1.8,2,hexc('#c8b8a0')); m.box(-6,1.8,-9,3,.4,2.6,hexc('#a03020')); m.cyl(-6,2.2,-9,1.3,0,1,4,hexc('#d8a030')); }});
def(5,{name:'Savanna Dust',sky:{top:'#e08a3c',hor:'#ffd38a',sun:[-.3,.18,-1],sunCol:'#fff0b0',sunSize:.996,clouds:.25,cloudCol:'#ffcc88',stars:0},
  light:{dir:[-.3,.7,.6],col:'#ffd9a0',amb:'#7a5a3a'},fog:'#f2b46c',fogD:.007,wind:.5,weather:'dust',
  build(m,R){ m.grid(-80,80,8,-100,70,40,hillsFn(.5,5),(x,z)=>mixc(hexc('#c9a24f'),hexc('#b38a3c'),R()),5);
    for(let i=0;i<14;i++){ const x=(R()-.5)*120, z=-12-R()*60; P.acacia(m,x,z,3+R()*3,R); }
    for(let i=0;i<40;i++) m.cyl((R()-.5)*60,0,-2-R()*25,.25,0,.6+R()*.5,3,hexc('#d9b85a'),1);
    for(let i=0;i<8;i++) P.rock(m,(R()-.5)*50,0,-4-R()*20,.5+R()*1.5,R,hexc('#8a6a4a'));
    for(let i=0;i<5;i++){ const x=(R()-.5)*50, z=-8-R()*22; m.cyl(x,0,z,1+R()*.6,.2,2+R()*2.5,6,hexc('#9a6a3a')); }
    for(let i=0;i<50;i++) P.tuft(m,(R()-.5)*34,-1.5-R()*10,1.2,hexc('#c8a040'));
    m.ridge(-90,-180,180,30,0,x=>6+Math.abs(Math.sin(x*.04))*8,hexc('#a8714a')); }});
def(6,{name:'Venom Swamp',sky:{top:'#0e1f14',hor:'#5d8a4a',sun:[.2,.2,-1],sunCol:'#c8ff9a',sunSize:.997,moon:1,clouds:.6,cloudCol:'#3a5a3a',stars:.3},
  light:{dir:[.2,.7,.6],col:'#b8e8a0',amb:'#2a4030'},fog:'#3f6a3c',fogD:.028,wind:.4,weather:'spores',
  build(m,R){ m.grid(-14,14,8,-2.2,28,10,(x,z)=>-.02,(x,z)=>mixc(hexc('#3b3a24'),hexc('#4a4428'),R()),5);
    m.grid(-90,90,-2.2,-80,40,20,(x,z)=>-.25,()=>hexc('#2b4a30'),2);
    for(let i=0;i<30;i++){ const x=(R()-.5)*80, z=-4-R()*45; P.dead(m,x,z,4+R()*5,R,hexc('#2a2418')); }
    for(let i=0;i<40;i++) m.cyl((R()-.5)*30,-.22,-3-R()*15,.4+R()*.3,.4,.02,7,hexc('#3d7a2c'),0);
    for(let i=0;i<16;i++) P.lantern(m,(R()-.5)*40,.3+R()*2.5,-4-R()*25,hexc('#7dff6a'));
    for(let i=0;i<40;i++) P.reed(m,(R()-.5)*40,-2.6-R()*10,1+R()*.8,hexc('#3a5a22'));
    m.ridge(-70,-150,150,40,-1,x=>8+Math.sin(x*.09)*4,hexc('#13261a')); }});
def(7,{name:'Pride Rock',sky:{top:'#6a2a5a',hor:'#ffb04a',sun:[.05,.08,-1],sunCol:'#fff0a0',sunSize:.993,clouds:.55,cloudCol:'#ffa060',stars:0},
  light:{dir:[0,.4,.9],col:'#ffc080',amb:'#6a4a4a'},fog:'#e8905a',fogD:.007,wind:.6,weather:'dust',
  build(m,R){ m.grid(-80,80,8,-100,70,40,hillsFn(.6,7),(x,z)=>mixc(hexc('#b8903c'),hexc('#d1a84a'),R()),5);
    // the rock: layered slabs jutting out
    m.blob(-14,0,-20,9,hexc('#7a5a40'),0,[1.2,.9,1],R,.25,7); m.box(-8,5,-18,14,1.2,5,hexc('#8a6a4a'),0,.15); m.box(-3,5.5,-17.5,5,.6,3,hexc('#9a7a5a'),0,.15);
    for(let i=0;i<6;i++) P.acacia(m,(R()-.5)*100+20,-20-R()*50,3+R()*3,R);
    for(let i=0;i<60;i++) m.cyl((R()-.5)*60,0,-2-R()*30,.2,0,.7+R()*.6,3,hexc('#e0b850'),1);
    for(let i=0;i<8;i++) P.rock(m,(R()-.5)*40,0,-4-R()*14,.4+R()*1.2,R,hexc('#8a6a4a')); for(let i=0;i<40;i++) P.tuft(m,(R()-.5)*30,-1.5-R()*8,1.1,hexc('#d8b048'));
    m.ridge(-95,-180,180,24,0,x=>5+Math.max(0,Math.sin(x*.05))*12,hexc('#7a3a4a')); }});
def(8,{name:'Crimson Shrine',sky:{top:'#2a2a5a',hor:'#f0a0a0',sun:[.1,.18,-1],sunCol:'#fff0e0',sunSize:.996,clouds:.6,cloudCol:'#f8c8d0',stars:.2},
  light:{dir:[0,.6,.8],col:'#ffe0d8',amb:'#5a4a5a'},fog:'#d8a0a8',fogD:.012,wind:.7,weather:'leaves',
  build(m,R){ m.grid(-15,15,8,-3,30,11,(x,z)=>0,(x,z)=>mixc(hexc('#2a2020'),hexc('#3a2a24'),R()),5);
    m.grid(-90,90,-3,-12,40,6,(x,z)=>-.25,()=>hexc('#4a7aa0'),2);                                           // koi pond (water, not lava)
    m.grid(-90,90,-12,-90,40,20,hillsFn(1.4,8),(x,z)=>mixc(hexc('#3a4a2e'),hexc('#4a5a34'),R()),5);
    for(let i=0;i<5;i++) P.torii(m,(i-2)*0.01,-14-i*6,7-i*.4,7.5-i*.3);
    for(let i=0;i<22;i++){ const x=(R()-.5)*70, z=-13-R()*35; if(Math.abs(x)<6) continue; P.maple(m,x,z,4+R()*4,R,hexc(R()<.6?'#c8202a':'#e8702a')); }
    [-8,8,-12,12].forEach(x=>P.torch(m,x,-2,2.4,[1,.95,.85])); for(let i=0;i<10;i++) P.lantern(m,(R()-.5)*30,3+R()*3,-8-R()*15,hexc('#ffd8e8'));
    for(let i=0;i<14;i++) m.cyl((R()-.5)*30,-.22,-3.5-R()*7,.35+R()*.25,.35,.02,7,hexc('#4f8a3a'),0);           // lily pads
    m.ridge(-80,-150,150,40,0,x=>12+Math.abs(Math.sin(x*.06))*10,hexc('#5a4a6a')); }});
def(9,{name:'Frozen Pass',sky:{top:'#5f8fc8',hor:'#e6f0fa',sun:[-.4,.3,-1],sunCol:'#ffffff',sunSize:.998,clouds:.6,cloudCol:'#f4f8ff',stars:0},
  light:{dir:[-.4,.8,.4],col:'#f0f6ff',amb:'#8090a8'},fog:'#dde8f4',fogD:.014,wind:.8,weather:'snow',
  build(m,R){ m.grid(-70,70,8,-90,60,40,hillsFn(1.5,9),(x,z)=>mixc(hexc('#eef4fa'),hexc('#d6e2ee'),R()),5);
    const snow=hexc('#f4f8ff');
    for(let i=0;i<55;i++){ const x=(R()-.5)*100, z=-4-R()*55; if(Math.abs(x)<7&&z>-8) continue; P.pine(m,x,z,4+R()*6,hexc('#1f3a34'),hexc('#3a2a20'),snow); }
    for(let i=0;i<12;i++) P.crystal(m,(R()-.5)*30,-3-R()*12,.8+R()*1.6,hexc('#a8e0ff'));
    for(let i=0;i<10;i++) P.rock(m,(R()-.5)*40,0,-3-R()*15,.5+R()*1,R,hexc('#9aa8b8'));
    for(let i=0;i<7;i++){ const x=(i-3)*30+(R()-.5)*10, z=-75-R()*20, h=20+R()*18; m.cyl(x,-5,z,14,0,h,6,hexc('#8a9ab8')); m.cyl(x,h*.55-5,z,14*.45,0,h*.45,6,snow); }
    m.grid(-40,40,-14,-22,16,3,()=>.03,()=>hexc('#bfe4f8'),2); for(let i=0;i<8;i++) m.cyl((R()-.5)*40,0,-10-R()*6,.5,.1,2+R()*3,5,hexc('#cfefff'),4); }});
def(10,{name:'Skull Island',sky:{top:'#1c2430',hor:'#6a7a7a',sun:[.4,.3,-1],sunCol:'#c8d8e0',sunSize:.998,clouds:.95,cloudCol:'#3a4450',stars:0,storm:1},
  light:{dir:[.3,.7,.6],col:'#b0c0c8',amb:'#3a4a48'},fog:'#4a5a58',fogD:.016,wind:1.6,weather:'rain',
  build(m,R){ m.grid(-70,70,8,-90,60,40,hillsFn(1.2,10),(x,z)=>mixc(hexc('#3a5a2a'),hexc('#2a4a22'),R()),5);
    // cliff + skull mountain + waterfall
    m.blob(0,0,-45,20,hexc('#4a4a44'),0,[1.3,1.1,.6],R,.35,8); P.skull(m,0,22,-36,6,hexc('#8a857a'));
    m.box(-12,0,-30,5,24,.5,hexc('#7ab8d8'),6); m.box(-12,0,-29.5,8,.6,6,hexc('#3a6a80'),2);
    for(let i=0;i<30;i++){ const x=(R()-.5)*90, z=-5-R()*30; if(Math.abs(x)<5&&z>-8) continue; P.palm(m,x,z,4+R()*5,R,hexc('#1f5a22')); }
    for(let i=0;i<18;i++) P.bush(m,(R()-.5)*50,-3-R()*12,.6+R()*1,R,hexc('#2a6a2a'));
    for(let i=0;i<6;i++) P.rock(m,(R()-.5)*30,0,-3-R()*8,.5+R()*1,R,hexc('#555048'));
    for(let i=0;i<10;i++){ const x=(R()-.5)*26, z=-2.5-R()*8; m.box(x,.08,z,1.2,.16,.16,hexc('#d8d0c0'),0,R()*3); m.blob(x+.6,.12,z,.12,hexc('#d8d0c0'),0,[1,1,1],R,0,3); } }});
def(12,{name:'Shadow Throne',sky:{top:'#05020e',hor:'#4a1a6a',sun:[0,.35,-1],sunCol:'#d0a0ff',sunSize:.994,moon:1,clouds:.7,cloudCol:'#2a1040',stars:.6,storm:.4},
  light:{dir:[0,.5,.9],col:'#c8a0ff',amb:'#2a1a3a'},fog:'#1e0c30',fogD:.013,wind:.3,weather:'motes',
  build(m,R){ m.grid(-14,14,8,-3,28,11,(x,z)=>0,(x,z)=>mixc(hexc('#1a1416'),hexc('#2a1c1e'),R()),5);
    m.grid(-90,90,-3,-20,50,8,(x,z)=>-.3,()=>hexc('#24143a'),2); m.grid(-90,90,-20,-90,50,24,(x,z)=>-.3+hillsFn(1.5,12)(x,z),(x,z)=>mixc(hexc('#140c1c'),hexc('#22142c'),R()),5);
    // throne platform + throne + obsidian spikes + crystal pillars
    m.box(0,-.3,-22,16,2.2,9,hexc('#1a1214')); m.box(0,1.9,-23,6,1,4,hexc('#241a1c'));
    m.box(0,2.9,-24.6,5,6,1,hexc('#2a0a0e')); m.cyl(-2.6,2.9,-24.6,.5,0,8,5,hexc('#3a0a0e')); m.cyl(2.6,2.9,-24.6,.5,0,8,5,hexc('#3a0a0e'));
    P.skull(m,0,7.6,-24,1.3,hexc('#c8b8a0'));
    for(let i=0;i<24;i++){ const x=(R()-.5)*80, z=-8-R()*50; if(Math.abs(x)<9&&z>-30&&z<-18) continue; m.cyl(x,-.3,z,.6+R()*1.2,0,3+R()*9,5,hexc('#120a0c')); }
    [-10,-6,6,10].forEach(x=>{ P.pillar(m,x,-12,6,hexc('#2a1a2c'),.5); P.crystal(m,x,-11,1.6,hexc('#b07aff')); P.lantern(m,x,7,-12,[.75,.45,1]); });
    for(let i=0;i<18;i++) P.crystal(m,(R()-.5)*50,-6-R()*30,1+R()*3,hexc(R()<.5?'#9a5aff':'#5ac8ff'));
    for(let i=0;i<8;i++) P.skull(m,(R()-.5)*20,.4,-4-R()*6,.35,hexc('#c8b8a0'));
    m.ridge(-85,-150,150,40,0,x=>16+Math.abs(Math.sin(x*.05))*14,hexc('#120820')); }});

// ---------------- renderer
const VS=`#version 300 es
precision highp float;
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC; layout(location=3) in float aK;
uniform vec3 uCam; uniform float uTime,uZoom,uWind,uFy; uniform vec2 uOff;
out vec3 vC; out vec3 vN; out vec3 vW; out float vK; out float vD;
void main(){
  vec3 p=aP;
  if(aK>0.5&&aK<1.5){ float h=max(p.y,0.0); p.x+=sin(uTime*1.7+p.x*.7+p.z*.5)*.035*h*uWind; p.z+=cos(uTime*1.3+p.x)*.015*h*uWind; }
  if(aK>1.5&&aK<2.5){ p.y+=sin(uTime*1.5+p.x*1.3)*.03+cos(uTime*1.1+p.z*1.7)*.03; }
  vec3 v=p-uCam; float w=max(-v.z,.05);
  vec2 ndc=vec2(${(FOVF/ASP).toFixed(6)}*v.x,${FOVF.toFixed(6)}*v.y)/w+vec2(0.0,(${SHIFT}));
  vec2 px=vec2(640.0+ndc.x*640.0,360.0-ndc.y*360.0);
  px=(px-vec2(640.0,uFy))*uZoom+vec2(640.0,360.0)+uOff;
  float n=.3,f=500.0;
  gl_Position=vec4(vec2(px.x/640.0-1.0,1.0-px.y/360.0)*w,(-(f+n)/(f-n))*v.z-2.0*f*n/(f-n),w);
  vC=aC; vN=aN; vW=p; vK=aK; vD=w;
}`;
const NOISE=`float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.0,a=.5; for(int i=0;i<4;i++){ s+=a*noise(p); p*=2.03; a*=.5; } return s; }`;
const FS=`#version 300 es
precision highp float;
in vec3 vC; in vec3 vN; in vec3 vW; in float vK; in float vD;
uniform vec3 uSun,uSunCol,uAmb,uFog,uCam; uniform float uFogD,uTime,uFlash; out vec4 o;
${NOISE}
void main(){
  vec3 n=normalize(vN); vec3 c=vC; float k=vK;
  if(k>4.5&&k<5.5){ float g=noise(vW.xz*1.1)*.55+noise(vW.xz*4.0)*.45; c*=.72+.56*g; }
  if(k>1.5&&k<2.5){ float r=noise(vW.xz*2.0+uTime*.4)+noise(vW.xz*3.1-uTime*.3); n=normalize(vec3((r-1.0)*.35,1.0,(noise(vW.zx*2.5+uTime*.35)-.5)*.5)); }
  vec3 L=normalize(uSun);
  vec3 lit=c*(uAmb+uSunCol*max(dot(n,L),0.0));
  if(k>1.5&&k<2.5){ vec3 V=normalize(uCam-vW); vec3 H=normalize(L+V); lit+=uSunCol*pow(max(dot(n,H),0.),40.)*.7+uFog*.15; }
  if(k>2.5&&k<3.5){ float g=noise(vW.xz*1.2+vec2(uTime*.25,0.))*.65+noise(vW.xz*4.0-uTime*.4)*.35; lit=mix(vec3(.7,.08,0.),vec3(1.,.85,.25),smoothstep(.3,.85,g))*1.5; }
  if(k>3.5&&k<4.5){ lit=c*(1.15+.2*sin(uTime*12.+vW.x*7.+vW.y*5.)); }
  if(k>5.5&&k<6.5){ float s=fract(vW.y*.8+uTime*1.4+noise(vec2(vW.x*4.,vW.y))*.6); lit=mix(c*.8,vec3(1.),smoothstep(.6,1.,s)*.7); }
  lit+=uFlash*.35;
  float fog=clamp(1.0-exp(-max(vD-7.0,0.0)*uFogD),0.,1.);
  o=vec4(mix(lit,uFog,fog),1.0);
}`;
const SKY_VS=`#version 300 es
void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); gl_Position=vec4(p,.9999,1.); }`;
const SKY_FS=`#version 300 es
precision highp float;
uniform vec2 uRes,uOff; uniform float uZoom,uTime,uMoon,uStars,uClouds,uSunSize,uFlash,uStorm,uFy;
uniform vec3 uTop,uHor,uFog,uSunDir,uSunCol,uCloudCol; out vec4 o;
${NOISE}
void main(){
  vec2 px=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)/uRes*vec2(1280.,720.);
  px=(px-uOff-vec2(640.,360.))/uZoom+vec2(640.,uFy);
  vec2 ndc=vec2(px.x/640.-1.,1.-px.y/360.);
  vec3 d=normalize(vec3(ndc.x/${(FOVF/ASP).toFixed(6)},(ndc.y-(${SHIFT}))/${FOVF.toFixed(6)},-1.));
  float e=d.y;
  vec3 col=mix(uHor,uTop,smoothstep(-.02,.55,e));
  col=mix(col,uFog,smoothstep(.04,-.08,e));
  vec3 sd=normalize(uSunDir); float a=dot(d,sd);
  float disc=smoothstep(uSunSize,uSunSize+.0006,a);
  if(uMoon>.5){ vec2 q=(d.xy-sd.xy)*90.; float cr=noise(q*3.)*.5+noise(q*8.)*.3; col=mix(col,uSunCol*(.8+.25*cr),disc); col+=uSunCol*pow(max(a,0.),400.)*.5; }
  else { col=mix(col,uSunCol*1.3,disc); col+=uSunCol*(pow(max(a,0.),18.)*.35+pow(max(a,0.),300.)*.6); }
  if(uStars>0.){ vec2 g=floor(d.xy/(.6-d.z)*700.); float h=hash(g); float tw=.6+.4*sin(uTime*3.+h*50.); col+=vec3(step(.9965,h))*uStars*tw*smoothstep(.0,.25,e)*(1.-disc); }
  if(uClouds>0.&&e>-.02){ vec2 uv=d.xz/max(e+.12,.08)*.5+vec2(uTime*.015,0.); float c=fbm(uv*1.3);
    float m=smoothstep(.42,.78,c)*uClouds*smoothstep(-.02,.12,e); vec3 cc=mix(uCloudCol,uCloudCol*1.25+uSunCol*.15,noise(uv*3.));
    col=mix(col,cc,m*.9); }
  if(uStorm>0.){ col+=uFlash*vec3(.8,.85,1.)*uStorm; }
  o=vec4(col,1.);
}`;

// ---------------- DLC home stages
def(15,{name:'Treetop Village',sky:{top:'#2f7fc4',hor:'#ffe3a0',sun:[.45,.3,-1],sunCol:'#fff2c0',sunSize:.9985,clouds:.55,cloudCol:'#ffffff',stars:0},
  light:{dir:[.45,.8,.4],col:'#fff0c8',amb:'#5a6a5a'},fog:'#bfe0a8',fogD:.012,wind:1,weather:'leaves',
  build(m,R){ m.grid(-70,70,8,-90,60,40,hillsFn(1,15),(x,z)=>Math.abs(z)<2.2&&Math.abs(x)<9?hexc('#7a5a34'):mixc(hexc('#3f7a2a'),hexc('#2d5e1e'),R()),5);
    const tree=(x,z,h)=>{ m.cyl(x,0,z,1.1,.8,h,9,hexc('#5a3a22')); for(let i=0;i<5;i++){ const a=i*1.3; m.cyl(x+Math.cos(a)*1,0,z+Math.sin(a)*1,.35,0,1.6,4,hexc('#4a2e1a')); }
      m.blob(x,h+1.5,z,4.5,hexc('#2f6b22'),1,[1.3,.7,1.1],R,.35,6); m.blob(x+2.5,h,z+.5,3,hexc('#3d7f2a'),1,[1.2,.7,1],R,.35,5); };
    const hut=(x,y,z)=>{ m.box(x,y-.2,z,6,.3,5,hexc('#8a6238')); m.box(x,y+.1,z,4.4,2.4,3.6,hexc('#a07848')); m.box(x,y+.4,z+1.82,1,1.6,.1,[.08,.05,.03]);
      m.cyl(x,y+2.5,z,3.6,0,2,4,hexc('#c9a25a')); P.lantern(m,x+1.6,y+1.6,z+2,[1,.75,.3]); };
    tree(-16,-22,9); hut(-16,9,-22); tree(14,-26,11); hut(14,11,-26); tree(-2,-38,13); hut(-2,13,-38);
    for(let i=0;i<14;i++){ const t=i/13, x=-13+27*t, y=8.6-Math.sin(t*Math.PI)*1.4+t*2, z=-22-4*t; m.box(x,y,z,1.9,.12,1.4,hexc('#9a7a4a'),0,-.15); }    // rope bridge
    m.cyl(-13,9,-22,.04,.04,.01,3,[.3,.2,.1]);
    for(let i=0;i<12;i++){ const x=(R()-.5)*30; m.box(x,2+R()*6,-14-R()*14,.08,3+R()*4,.08,hexc('#2f6b25'),1); }                      // hanging vines
    for(let i=0;i<20;i++){ const x=(R()-.5)*90, z=-10-R()*50; if(Math.abs(x)<22&&z<-15&&z>-42) continue; P.palm(m,x,z,4+R()*4,R); }
    for(let i=0;i<18;i++) P.bush(m,(R()-.5)*50,-3.5-R()*16,.6+R()*.9,R,hexc('#2f6b25'));
    for(let i=0;i<10;i++) P.flower(m,(R()-.5)*24,-2.4-R()*5,hexc(['#ffd23a','#ff6a3a','#ff9ad0'][i%3]));
    for(let i=0;i<8;i++) m.blob((R()-.5)*20,.25,-2.8-R()*6,.22,hexc('#f0d23a'),0,[2.2,.6,.7],R,0,4);                                    // bananas
    for(let i=0;i<30;i++) P.tuft(m,(R()-.5)*30,-1.5-R()*7,1,hexc('#4f8f30'));
    m.ridge(-85,-160,160,40,0,x=>16+Math.sin(x*.05)*8,hexc('#2f5a3a')); }});
def(16,{name:'Rainforest Falls',sky:{top:'#3a8a9a',hor:'#e8f4c8',sun:[-.3,.35,-1],sunCol:'#fffbe0',sunSize:.998,clouds:.7,cloudCol:'#f0fff0',stars:0},
  light:{dir:[-.3,.8,.5],col:'#f0ffe0',amb:'#4a6a5a'},fog:'#a8d8b8',fogD:.018,wind:.7,weather:'fireflies',
  build(m,R){ m.grid(-70,70,8,-90,60,40,hillsFn(1.3,16),(x,z)=>Math.abs(z)<2.2&&Math.abs(x)<9?hexc('#4a5a2a'):mixc(hexc('#1f6a3a'),hexc('#2a7a2a'),R()),5);
    m.blob(0,0,-40,18,hexc('#4a5a4a'),0,[1.6,1.2,.6],R,.3,8);
    [-8,0,9].forEach((x,i)=>{ m.box(x,0,-29.5+i*.3,3.2+i,20-i*3,.4,hexc('#a8e8ff'),6); m.blob(x,20-i*3,-30,2,hexc('#3d6a3a'),1,[1.5,.5,1],R,.3,5); });
    m.grid(-16,16,-22,-30,16,4,()=>.05,()=>hexc('#3aa8c8'),2);
    for(let i=0;i<10;i++) P.rock(m,-14+R()*28,0,-21-R()*2,.6+R()*1.2,R,hexc('#556a55'));
    for(let i=0;i<34;i++){ const x=(R()-.5)*100, z=-6-R()*50; if(Math.abs(x)<18&&z<-18) continue; P.maple(m,x,z,5+R()*5,R,mixc(hexc('#1f7a2a'),hexc('#2f9a3a'),R())); }
    for(let i=0;i<16;i++) P.flower(m,(R()-.5)*30,-2.4-R()*8,hexc(['#ff3a6a','#ffb43a','#c84aff'][i%3]));
    for(let i=0;i<20;i++) P.bush(m,(R()-.5)*55,-3-R()*15,.6+R()*1.1,R,hexc(R()<.5?'#1f6a2a':'#2a8a3a'));
    for(let i=0;i<14;i++){ const x=(R()-.5)*36; m.box(x,3+R()*6,-6-R()*12,.07,4+R()*4,.07,hexc('#2f7a25'),1); }
    for(let i=0;i<30;i++) P.tuft(m,(R()-.5)*30,-1.5-R()*7,1.2,hexc('#3a9a3a'));
    m.ridge(-90,-160,160,40,0,x=>22+Math.sin(x*.04)*10,hexc('#1f4a3a')); }});
def(19,{name:'Red Outback',sky:{top:'#d0622a',hor:'#ffcf7a',sun:[.25,.14,-1],sunCol:'#fff0a0',sunSize:.995,clouds:.2,cloudCol:'#ffb070',stars:0},
  light:{dir:[.3,.6,.7],col:'#ffc890',amb:'#7a4a3a'},fog:'#e8925a',fogD:.006,wind:.6,weather:'dust',
  build(m,R){ m.grid(-90,90,8,-110,70,40,hillsFn(.4,19),(x,z)=>Math.abs(z)<2.2&&Math.abs(x)<9?hexc('#b0582a'):mixc(hexc('#c2602e'),hexc('#a84e24'),R()),5);
    m.blob(4,0,-60,22,hexc('#b4482a'),0,[2.4,.55,.8],R,.12,9);                                                     // the big red rock
    for(let i=0;i<10;i++){ const x=(R()-.5)*120, z=-14-R()*50; m.cyl(x,0,z,.12,.08,2.4+R()*2,5,hexc('#e8e0d0')); m.blob(x,3+R(),z,1.6,hexc('#7a9a5a'),1,[1.2,.6,1],R,.3,4); }  // gum trees
    for(let i=0;i<46;i++) P.tuft(m,(R()-.5)*60,-1.5-R()*25,1.3,hexc(R()<.5?'#c8b050':'#a89a40'));            // spinifex
    for(let i=0;i<5;i++){ const x=(R()-.5)*50, z=-8-R()*20; m.cyl(x,0,z,1.2,.3,2.5+R()*2,6,hexc('#9a5a30')); }   // termite mounds
    for(let i=0;i<8;i++) P.rock(m,(R()-.5)*40,0,-4-R()*16,.4+R()*1.2,R,hexc('#8a3e22'));
    P.dead(m,-12,-9,5,R,hexc('#d8d0c0')); P.dead(m,13,-12,6,R,hexc('#d8d0c0'));
    m.box(9,0,-6,.12,1.6,.12,hexc('#5a4030')); m.box(9,1.5,-6,1.4,.7,.08,hexc('#f0c020'),0,.1);                   // kangaroo crossing sign
    m.ridge(-100,-200,200,30,0,x=>5+Math.abs(Math.sin(x*.03))*7,hexc('#9a4a3a')); }});
def(20,{name:'Bayou Shack',sky:{top:'#5a8aa0',hor:'#f0d8a0',sun:[-.35,.2,-1],sunCol:'#fff0c0',sunSize:.997,clouds:.5,cloudCol:'#e0e8e0',stars:0},
  light:{dir:[-.35,.7,.6],col:'#f0e0b0',amb:'#4a5a40'},fog:'#9aaa80',fogD:.02,wind:.4,weather:'fireflies',
  build(m,R){ m.grid(-14,14,8,-2.2,28,10,()=>-.02,()=>mixc(hexc('#5a4a2a'),hexc('#6a5a30'),R()),5);
    m.grid(-90,90,-2.2,-80,40,20,()=>-.25,()=>hexc('#3a5a40'),2);
    const sx=-6, sz=-18; for(const [dx,dz] of [[-3,-2],[3,-2],[-3,2],[3,2]]) m.cyl(sx+dx,-.3,sz+dz,.18,.16,3.3,6,hexc('#4a3420'));   // stilt shack
    m.box(sx,3,sz,8,.3,6,hexc('#6a4a2a')); m.box(sx,3.3,sz,6.4,3,4.6,hexc('#7a5a38')); m.box(sx+1,3.6,sz+2.32,1.2,2.2,.1,[.06,.04,.03]);
    m.box(sx-2,4.6,sz+2.32,1,.8,.1,hexc('#ffd080'),4); m.quad([sx-4,6.3,sz-3],[sx+4,6.3,sz-3],[sx+4,7.8,sz],[sx-4,7.8,sz],hexc('#5a6a6a'),0); m.quad([sx-4,7.8,sz],[sx+4,7.8,sz],[sx+4,6.3,sz+3],[sx-4,6.3,sz+3],hexc('#6a7a7a'),0);
    for(let i=0;i<8;i++) m.box(sx+5+i*1.1,2.9,sz+2.5+i*.2,1,.12,1.6,hexc('#6a4a2a'));                       // dock
    m.blob(8,-.2,-9,.9,hexc('#3a5a2a'),0,[3,.25,1],R,.1,5); m.blob(10.2,-.05,-9,.18,hexc('#e8e070'),4,[1,1,1],R,0,3); m.blob(10.6,-.05,-9,.18,hexc('#e8e070'),4,[1,1,1],R,0,3);  // lurking croc eyes
    for(let i=0;i<26;i++){ const x=(R()-.5)*90, z=-10-R()*45; if(Math.abs(x+6)<6&&z>-24) continue; const h=6+R()*6; m.cyl(x,-.3,z,.7,.3,h,6,hexc('#4a4030')); m.blob(x,h,z,2.2,hexc('#5a7a40'),1,[1.2,.6,1],R,.3,5);
      for(let k=0;k<3;k++) m.box(x+(R()-.5)*2,h-2-R()*2,z,.1,2+R()*2,.1,hexc('#8a9a7a'),1); }                  // cypress + spanish moss
    for(let i=0;i<40;i++) m.cyl((R()-.5)*30,-.22,-3-R()*15,.4+R()*.3,.4,.02,7,hexc('#4a8a3a'),0);
    for(let i=0;i<40;i++) P.reed(m,(R()-.5)*40,-2.6-R()*10,1+R()*.8,hexc('#5a7a2a'));
    m.ridge(-70,-150,150,40,-1,x=>9+Math.sin(x*.08)*4,hexc('#2a4030')); }});
def(21,{name:'Shipwreck Reef',sky:{top:'#1f7fd8',hor:'#bff0ff',sun:[.5,.4,-1],sunCol:'#ffffe8',sunSize:.9985,clouds:.45,cloudCol:'#ffffff',stars:0},
  light:{dir:[.5,.8,.4],col:'#fffbe8',amb:'#5a7a90'},fog:'#a8e0f0',fogD:.006,wind:1.2,weather:'wind',
  build(m,R){ m.grid(-16,16,8,-3,30,11,(x,z)=>0,(x,z)=>mixc(hexc('#f0dca0'),hexc('#e6cc8a'),R()),5);
    m.grid(-100,100,-3,-110,50,30,()=>-.2,(x,z)=>mixc(hexc('#1aa8c8'),hexc('#1070a8'),Math.min(1,-z/60)),2);
    for(let i=0;i<30;i++){ const x=(R()-.5)*60, z=-3.2-R()*2; m.box(x,-.17,z,2+R()*3,.04,.3,hexc('#f0ffff'),4); }      // surf line
    const wx=10, wz=-30; m.blob(wx,-.2,wz,6,hexc('#5a3a22'),0,[1.8,.6,.7],R,.1,6); m.box(wx-4,1,wz,.5,11,.5,hexc('#4a3020'),0); m.box(wx+3,1,wz,.4,7,.4,hexc('#4a3020'),0);   // shipwreck
    m.quad([wx-3.8,10,wz+.3],[wx-.5,9,wz+.3],[wx-.8,4,wz+.3],[wx-3.8,4.5,wz+.3],hexc('#e8dcc0'),0); m.box(wx-4,9,wz,5,.25,.25,hexc('#4a3020'),0,.2);
    P.skull(m,wx-4,11.7,wz,.45,hexc('#e8e0d0'));
    for(let i=0;i<10;i++){ const x=(R()-.5)*40, z=-5-R()*10; m.cyl(x,-.25,z,.15,.02,1+R()*1.5,4,hexc(['#ff6a6a','#ff9ad0','#ffb43a'][i%3]),4); }   // coral
    for(let i=0;i<8;i++) P.palm(m,(R()<.5?-1:1)*(14+R()*10),-4-R()*5,5+R()*3,R);
    for(let i=0;i<4;i++){ const x=-30+i*20+R()*6, z=-60-R()*20; m.cyl(x,-.3,z,.5,0,3+R()*2,3,hexc('#506070')); }                 // shark fins
    for(let i=0;i<8;i++) P.rock(m,(R()-.5)*30,0,-2.5-R()*1.5,.3+R()*.6,R,hexc('#8a8070'));
    for(let i=0;i<6;i++) m.blob((R()-.5)*22,.05,1+R()*3,.2,hexc('#ff7a5a'),0,[1,.3,1],R,0,5);                                      // starfish
    m.ridge(-105,-200,200,30,0,x=>8+Math.sin(x*.05)*5,hexc('#4a8aa0')); }});
def(22,{name:'Bamboo Temple',sky:{top:'#5a8ac0',hor:'#ffe8c8',sun:[-.2,.25,-1],sunCol:'#fff4e0',sunSize:.997,clouds:.6,cloudCol:'#ffffff',stars:0},
  light:{dir:[-.2,.8,.6],col:'#fff0dc',amb:'#5a6a5a'},fog:'#d8e8c8',fogD:.014,wind:.9,weather:'petals',
  build(m,R){ m.grid(-70,70,8,-90,60,40,hillsFn(1.1,22),(x,z)=>Math.abs(z)<2.2&&Math.abs(x)<9?hexc('#8a7a5a'):mixc(hexc('#5a8a3a'),hexc('#4a7a2a'),R()),5);
    const px=0,pz=-30; for(let i=0;i<4;i++){ const w=10-i*2.2, y=i*3.2;                                                 // pagoda
      m.box(px,y,pz,w*.7,3,w*.7,hexc('#b83a2a')); m.box(px,y+3,pz,w+1.6,.3,w+1.6,hexc('#2a3a3a')); m.cyl(px,y+3.3,pz,w*.72,w*.3,.7,4,hexc('#3a4a4a')); P.lantern(m,px+w*.6,y+2.6,pz+w*.6,[1,.4,.2]); P.lantern(m,px-w*.6,y+2.6,pz+w*.6,[1,.4,.2]); }
    m.cyl(px,12.8,pz,.15,0,3,5,hexc('#e0b040'));
    for(let i=0;i<8;i++) m.box(px,i*.3,pz+5+i*.7,4,.3,.8,hexc('#9a9080'));
    P.torii(m,0,-14,6,5,hexc('#c83a2a'));
    const bamboo=(x,z,h)=>{ for(let k=0;k<h;k++){ m.cyl(x,k*1.2,z,.14,.13,1.15,6,hexc(k%2?'#7ab03a':'#6aa030')); m.cyl(x,k*1.2+1.1,z,.17,.17,.08,6,hexc('#4a7a20')); }
      for(let k=0;k<3;k++){ const y=h*1.2-k*1.4, a=R()*6.28; m.tri([x,y,z],[x+Math.cos(a)*1.3,y-.4,z+Math.sin(a)*.6],[x+Math.cos(a+.3)*.6,y+.1,z+Math.sin(a+.3)*.3],hexc('#5aa02a'),1); } };
    for(let i=0;i<90;i++){ const x=(R()-.5)*90, z=-5-R()*40; if(Math.abs(x)<9&&z<-10) continue; bamboo(x,z,4+(R()*7|0)); }
    for(let i=0;i<10;i++) P.rock(m,(R()-.5)*30,0,-3-R()*8,.4+R()*.8,R,hexc('#7a7a70'));
    for(let i=0;i<6;i++) P.lantern(m,(R()-.5)*20,.3,-3-R()*5,[1,.5,.25]);
    for(let i=0;i<30;i++) P.tuft(m,(R()-.5)*28,-1.5-R()*7,1,hexc('#5a9a3a'));
    m.ridge(-85,-160,160,40,0,x=>20+Math.abs(Math.sin(x*.06))*14,hexc('#4a6a6a')); m.ridge(-100,-200,200,30,0,x=>30+Math.sin(x*.03)*12,hexc('#6a8a9a')); }});

const SONGS={0:'Temple of Claws',1:'Howl at Midnight',2:'Arena of Horns',3:'Moonhop',4:'Above the Clouds',5:'Thunder Hooves',
  6:"Charmer's Venom",7:'King of Pride Rock',8:'Crimson Shrine',9:'Frozen Roar',10:'Skull Island Drums',12:'Throne of the Devil',
  15:'Banana Canopy',16:'Wings Over the Falls',19:'Outback Uppercut',20:'Bayou Bite',21:'Feeding Frenzy',22:'Bamboo Drunken Fist'};
const STAGE={
  ok:false, cur:null, names:{}, songs:SONGS, thumbs:{}, cache:{},
  init(){
    const c=document.createElement('canvas'); c.className='full';
    const gl=c.getContext('webgl2',{alpha:false,antialias:true,depth:true}); if(!gl) return;
    this.c=c; this.gl=gl;
    const sh=(t,s)=>{ const o=gl.createShader(t); gl.shaderSource(o,s); gl.compileShader(o); if(!gl.getShaderParameter(o,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const prog=(v,f)=>{ const p=gl.createProgram(); gl.attachShader(p,sh(gl.VERTEX_SHADER,v)); gl.attachShader(p,sh(gl.FRAGMENT_SHADER,f)); gl.linkProgram(p);
      if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u={}; const n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);
      for(let i=0;i<n;i++){ const nm=gl.getActiveUniform(p,i).name; u[nm]=gl.getUniformLocation(p,nm); } return {p,u}; };
    this.geo=prog(VS,FS); this.sky=prog(SKY_VS,SKY_FS); this.skyVao=gl.createVertexArray();
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.disable(gl.CULL_FACE);
    this.ok=true; this.resize(1);
    for(const k in STAGES) this.names[k]=STAGES[k].name;
  },
  resize(scale){ if(!this.c) return; const k=Math.min(1.5,Math.max(.5,(devicePixelRatio||1)*scale)); this.c.width=Math.round(1280*k); this.c.height=Math.round(720*k); },
  load(idx){
    if(!this.ok) return null; const S=STAGES[idx]; if(!S) return null;
    if(this.cache[idx]) return this.cur=this.cache[idx];
    const gl=this.gl, m=new Mesh(); S.build(m,rnd(1000+idx*77));
    const vao=gl.createVertexArray(); gl.bindVertexArray(vao); const bufs=[];
    [[m.p,3],[m.n,3],[m.c,3],[m.k,1]].forEach(([arr,sz],loc)=>{ const b=gl.createBuffer(); bufs.push(b); gl.bindBuffer(gl.ARRAY_BUFFER,b);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(arr),gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc,sz,gl.FLOAT,false,0,0); });
    gl.bindVertexArray(null);
    this.cur=this.cache[idx]={idx,S,vao,bufs,count:m.p.length/3,flash:0}; return this.cur;
  },
  // small picture of a stage for the stage-select cards
  thumb(idx){
    if(this.thumbs[idx]) return this.thumbs[idx];
    const prev=this.cur; this.load(idx); this.draw(3,{x:640,z:1},[0,0]);
    if(!this.tc){ this.tc=document.createElement('canvas'); this.tc.width=320; this.tc.height=180; }
    const t=this.tc.getContext('2d'); t.drawImage(this.c,0,0,320,180);
    this.thumbs[idx]=this.tc.toDataURL('image/jpeg',.8); this.cur=prev; return this.thumbs[idx];
  },
  // cam: fight camera {x (stage px), z (zoom)}, off: shake px
  draw(time,cam={x:640,z:1},off=[0,0]){
    const st=this.cur; if(!st) return; const gl=this.gl, S=st.S;
    if(S.sky.storm){ if(Math.random()<.004*S.sky.storm) st.flash=1; st.flash*=.9; }
    gl.viewport(0,0,this.c.width,this.c.height); gl.clearColor(0,0,0,1); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const camW=[(cam.x-640)/PPU,CAM_H,CAM_D];
    // sky
    let p=this.sky; gl.useProgram(p.p); gl.depthMask(false); gl.disable(gl.DEPTH_TEST);
    const u=p.u, sk=S.sky, c3=(n,h)=>gl.uniform3fv(u[n],hexc(h));
    gl.uniform2f(u.uRes,this.c.width,this.c.height); gl.uniform2f(u.uOff,off[0],off[1]); gl.uniform1f(u.uZoom,cam.z); gl.uniform1f(u.uFy,cam.y??360); gl.uniform1f(u.uTime,time);
    c3('uTop',sk.top); c3('uHor',sk.hor); c3('uFog',S.fog); c3('uSunCol',sk.sunCol); c3('uCloudCol',sk.cloudCol);
    gl.uniform3fv(u.uSunDir,sk.sun); gl.uniform1f(u.uSunSize,sk.sunSize); gl.uniform1f(u.uMoon,sk.moon||0); gl.uniform1f(u.uStars,sk.stars||0);
    gl.uniform1f(u.uClouds,this.lowSky?0:(sk.clouds||0)); gl.uniform1f(u.uFlash,st.flash); gl.uniform1f(u.uStorm,sk.storm||0);
    gl.bindVertexArray(this.skyVao); gl.drawArrays(gl.TRIANGLES,0,3);
    // scenery
    p=this.geo; gl.useProgram(p.p); gl.depthMask(true); gl.enable(gl.DEPTH_TEST);
    const g=p.u; gl.uniform3fv(g.uCam,camW); gl.uniform1f(g.uTime,time); gl.uniform1f(g.uZoom,cam.z); gl.uniform1f(g.uFy,cam.y??360); gl.uniform2f(g.uOff,off[0],off[1]); gl.uniform1f(g.uWind,S.wind||1);
    const L=S.light; gl.uniform3fv(g.uSun,L.dir); gl.uniform3fv(g.uSunCol,hexc(L.col)); gl.uniform3fv(g.uAmb,hexc(L.amb)); gl.uniform3fv(g.uFog,hexc(S.fog));
    gl.uniform1f(g.uFogD,S.fogD); gl.uniform1f(g.uFlash,st.flash*(sk.storm||0));
    gl.bindVertexArray(st.vao); gl.drawArrays(gl.TRIANGLES,0,st.count); gl.bindVertexArray(null);
  },
  // weather particles (drawn by the game's 2D effects layer)
  weather(fx,frame,cam){
    const st=this.cur; if(!st) return; const w=st.S.weather, X=cam.x-700, W=1400;
    const R=Math.random; if(R()>(this.wx??1)) return st.flash;
    if(w==='fireflies'&&frame%6===0) fx.embers(1,{x:X,y:380,w:W,h:300},'255,230,120');
    if(w==='fireflies_blue'&&frame%6===0) fx.embers(1,{x:X,y:380,w:W,h:300},'140,200,255');
    if(w==='leaves'&&frame%4===0) fx.add({t:'spark',x:X+R()*W,y:-10,vx:1.2+R()*1.5,vy:1.3+R(),max:300,col:R()<.6?'#d82a2a':'#f08a2a',w:6,leaf:1});
    if(w==='motes'&&frame%5===0) fx.embers(1,{x:X,y:420,w:W,h:300},'180,130,255');
    if(w==='spores'&&frame%4===0) fx.embers(1,{x:X,y:420,w:W,h:300},'150,255,120');
    if(w==='petals'&&frame%5===0) fx.add({t:'spark',x:X+R()*W,y:-10,vx:1+R()*1.5,vy:1.2+R(),max:400,col:R()<.5?'#ffb3d1':'#fff0f6',w:5,leaf:1});
    if(w==='snow'&&frame%2===0) fx.add({t:'spark',x:X+R()*W,y:-10,vx:-.6+R()*.6,vy:2+R()*1.6,max:300,col:'#ffffff',w:3+R()*3,leaf:1});
    if(w==='rain') for(let i=0;i<2;i++) fx.add({t:'spark',x:X+R()*W,y:-20,vx:-5,vy:24,max:40,col:'rgba(180,200,230,.55)',w:1.5,leaf:1});
    if(w==='dust'&&frame%8===0) fx.add({t:'dust',x:X+R()*W,y:560+R()*120,vx:1.5+R(),vy:-.2,r:20+R()*30,vr:.3,max:120});
    if(w==='wind'&&frame%4===0) fx.add({t:'spark',x:X,y:200+R()*450,vx:22+R()*10,vy:0,max:70,col:'rgba(255,255,255,.5)',w:1.2,leaf:1});
    return st.flash;
  },
};
window.STAGE=STAGE; window.STAGES_LIST=STAGES;
})();
