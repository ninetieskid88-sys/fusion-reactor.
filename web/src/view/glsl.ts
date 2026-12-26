// tag: visual only. Shared shader code: noise, plasma light and analytic reflections.
export const COMMON = /* glsl */ `
#define PI 3.14159265
uniform float uTime, uPower;
uniform vec2 uPlasma;            // radius, half length
uniform vec3 uGlow;              // colour of the plasma light on the walls
uniform vec4 uLamps[6];          // xyz, brightness
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+7.1;a*=.5;}return s;}
`
// Every metal part uses this one material. The plasma is treated as a glowing ellipsoid, and
// each pixel traces one reflected ray against it and against the opposite wall.
export const METAL_V = /* glsl */ `
attribute vec3 aTint; attribute vec3 aMat;
varying vec3 vP,vN,vL,vTint,vMat,vLN; varying float vId;
void main(){
  mat4 m=modelMatrix*instanceMatrix; mat3 r=mat3(m);
  vec4 w=m*vec4(position,1.);
  vN=normalize(r*(normal/vec3(dot(r[0],r[0]),dot(r[1],r[1]),dot(r[2],r[2]))));
  vP=w.xyz; vL=position; vLN=normal; vTint=aTint; vMat=aMat; vId=fract(sin(dot(m[3].xyz,vec3(12.99,78.23,37.72)))*4375.5);
  gl_Position=projectionMatrix*viewMatrix*w;
}`
export const METAL_F = COMMON + /* glsl */ `
varying vec3 vP,vN,vL,vTint,vMat,vLN; varying float vId; uniform float uClip,uWallK,uMelt;
vec3 hotE(float t){ // light from hot metal: true colour. The camera's exposure follows the hottest part, so the overall brightness is squeezed to fit a screen
  if(uWallK<650.)return vec3(0);float b=1./t-1./6500.;
  float s=1.05*smoothstep(650.,1700.,uWallK)+.7*max(uWallK-1700.,0.)/2000.;
  return vec3(1.,exp(-2573.*b),exp(-7355.*b))*s*exp(-9500.*(1./t-1./uWallK));
}
vec3 plasmaE(vec3 p,vec3 n){            // direct plasma light
  float b=uPlasma.y,h2=dot(p.yz,p.yz)+.02,s0=-b-p.x,s1=b-p.x,q0=1./sqrt(h2+s0*s0),q1=1./sqrt(h2+s1*s1);
  float e=dot(n.yz,-p.yz)*(s1*q1-s0*q0)/h2+n.x*(q0-q1);             // exact light from a glowing line
  vec3 g=p-vec3(clamp(p.x,-b,b),0,0);vec3 far=vec3(.34,.16,1.)*dot(uGlow,vec3(.5));
  return mix(uGlow,far,smoothstep(.75,2.2,dot(g,g)))*(max(e,0.)*.1+.012/h2*smoothstep(4.,0.,dot(g,g)))*uPower;
}
vec3 lampE(vec3 p,vec3 n){
  vec3 c=vec3(0);
  for(int i=0;i<6;i++){vec3 l=uLamps[i].xyz-p;float d=dot(l,l);c+=vec3(.86,.94,1.)*uLamps[i].w*max(dot(n,l)/sqrt(d),0.)/(d+.06);}
  return c*1.5;
}
vec3 hall(vec3 d,float rough){          // soft strip lights of the reactor hall, for outside surfaces
  float y=max(d.y,.03);vec2 q=d.xz/y;float w=.05+rough*.35;
  float s=1.-smoothstep(.1,.1+w*2.,abs(fract(q.y*.45+.2)-.5));s*=smoothstep(.02,.25,d.y)/(1.+dot(q,q)*.06);
  return vec3(.72,.85,1.)*s*.75/(1.+rough*2.)+mix(vec3(.012,.014,.02),vec3(.05,.06,.075),d.y*.5+.5)+vec3(1.,.5,.18)*.3*smoothstep(.5,1.,-d.x*.8+d.z*.3);
}
float ggx(float nh,float a){float a2=a*a;float d=nh*nh*(a2-1.)+1.;return a2/(PI*d*d);}
vec3 plasmaMirror(vec3 p,vec3 d,float rough){ // reflected ray against the ellipsoid
  vec3 s=vec3(1./uPlasma.y,1./uPlasma.x,1./uPlasma.x);vec3 q=p*s,e=d*s;
  float t=max(-dot(q,e)/dot(e,e),0.);float m=length(q+e*t);
  float w=.12+rough*2.1;
  float body=1.-smoothstep(1.-w*.6,1.+w,m);
  float rim=exp(-pow((m-.93)/(.09+rough*.7),2.));
  vec3 h=q+e*t;float st=.55+.9*vn(vec3(normalize(h.yz+1e-4)*(4.+6.*(1.-rough)),h.x*1.5+uTime*.3));
  return (uGlow*body*.17+mix(uGlow,vec3(1.,.72,.8),.4)*rim*.8)*st*uPower;
}
vec3 wallAt(vec3 p,vec3 d,float rough){  // reflected ray against the far wall
  float a=dot(d.yz,d.yz),b=dot(p.yz,d.yz),c=dot(p.yz,p.yz)-1.;
  float t=(-b+sqrt(max(b*b-a*c,0.)))/max(a,1e-4);t=min(t,8.);vec3 q=p+d*t;
  float th=atan(q.y,q.z)/(2.*PI)*40.;vec2 g=vec2(q.x/.14,th);vec2 f=abs(fract(g)-.5);
  float blur=.03+rough*.35*min(t,2.);
  float gap=1.-.38*smoothstep(.5-blur-.04,.5,max(f.x,f.y))*(1.-smoothstep(.06,.22,blur));
  float k=.6+.8*mix(h21(floor(g)),.5,smoothstep(.05,.4,blur));
  vec3 n=-normalize(vec3(0,q.yz));
  return (plasmaE(q,n)*.5+lampE(q,n)*.32+.003)*k*gap*smoothstep(5.4,3.6,abs(q.x));
}
void main(){
  if(vP.z>uClip)discard;
  vec3 N=normalize(vN),V=normalize(cameraPosition-vP);
  if(dot(N,V)<0.)N=-N;
  float rough=vMat.x,metal=vMat.y,emis=vMat.z;
  // machining marks, smudges, heat staining
  float sm=fbm(vP*7.+vId*31.),fine=vn(vP*vec3(420.,60.,60.)+vId*9.),blot=fbm(vP*22.+vId*17.);
  rough=clamp(rough*(.62+.85*sm)+(fine-.5)*.06,.06,.9);
  vec3 wob=vec3(vn(vP*13.+vId*50.),vn(vP*13.+vId*50.+19.),vn(vP*13.+vId*50.+41.))-.5;
  N=normalize(N+wob*.085+(vec3(blot)-.5)*.03);
  vec3 tint=vTint*(.72+.5*sm);
  tint*=mix(vec3(1),mix(vec3(1.08,.93,.75),vec3(.82,.9,1.12),vId),.55*smoothstep(.42,.72,blot));
  float nv=max(dot(N,V),.02);vec3 R=reflect(-V,N);
  vec3 F0=mix(vec3(.05),tint,metal),F=F0+(1.-F0)*pow(1.-nv,5.)*(1.-rough);
  float r=length(vP.yz);
  float port=length(vP.xy),ext=max(smoothstep(1.2,1.24,r),step(1.235,vP.z));
  if(ext>.5){N=normalize(mix(N,normalize(vN)*sign(dot(normalize(vN),N)),.86));R=reflect(-V,N);rough=clamp(rough*1.25,.2,.9);}
  float ao=mix(.16,1.,smoothstep(1.035,.955,r));vec3 fire=vec3(0);
  if(ext<.5&&uWallK>650.&&(r>.86||abs(vP.x)>4.45)&&r<1.08){ // the liner: proud ribs and the middle run hottest, no two tiles quite alike
    float k=uWallK*(1.-.17*vId-.09*smoothstep(.95,1.02,r)-.22*smoothstep(2.6,4.6,abs(vP.x))-.06*(sm-.5));
    if(uMelt>0.){float run=fbm(vec3(vP.x*9.,atan(vP.y,vP.z)*3.-uTime*.25,vId*3.*(1.-uMelt)));N=normalize(N+(vec3(run,fbm(vP*8.+uTime*.2),run)-.5)*1.3*uMelt);R=reflect(-V,N);rough=mix(rough,.07,uMelt);k*=1.+.14*uMelt*(run-.45);}
    fire=hotE(max(k,300.))*(1.-.45*blot)*(.6+.4*nv)*mix(.1,1.,ao);
  }
  if(abs(vP.x)>4.42||r>1.06)ao=1.;
  vec3 col=(plasmaE(vP,N)+lampE(vP,N)*.6+.006)*tint*mix(.8,.15,metal);
  vec3 sp=plasmaMirror(vP,R,rough)*1.5+wallAt(vP+N*.01,R,rough)*1.15;
  for(int i=0;i<6;i++){vec3 l=uLamps[i].xyz-vP;float d=dot(l,l);l/=sqrt(d);vec3 H=normalize(l+V);float al=max(rough*rough,.012);
    sp+=vec3(.86,.94,1.)*uLamps[i].w*ggx(max(dot(N,H),0.),al)*.34*max(dot(N,l),0.)/(d+.06);}
  if(ext>.5){
    vec3 l=vec3(0,0,1.12)-vP;float d=dot(l,l);
    vec3 spill=uGlow*uPower*(.3+.7*max(dot(N,l)/sqrt(d),0.))*smoothstep(.75,.38,port)*step(0.,vP.z)*.5;
    col=(vec3(.30,.35,.43)*(.35+.65*max(N.y*.7+N.z*.5,0.))+spill)*tint*mix(1.,.55,metal);
    sp=hall(R,rough)*3.+spill*.8;ao=1.;
    ao*=mix(.45,1.,smoothstep(.62,.72,port))*step(.66,port)+step(port,.66);
  } else if(port<.42&&vP.z>.85&&abs(N.z)<.9){sp*=.45;col*=.5;}
  if(ext<.5)col+=hotE(uWallK*.86)*.1*tint*(.4+.6*max(dot(N,-normalize(vec3(0,vP.yz)+1e-4)),0.));
  col+=sp*F;col*=ao*mix(1.,.3,smoothstep(1000.,2600.,uWallK)*step(ext,.5));col+=fire;
  col+=vec3(.9,.96,1.)*emis*7.;
  gl_FragColor=vec4(max(col,0.),1.);
}`
// Optically thin glow, ray marched. Follows a field-reversed shape: a bright cool edge around a nearly
// clear hot core, filaments along the field, exhaust streaming out of both ends.
export const PLASMA_V = /* glsl */ `varying vec3 vP;void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`
export const PLASMA_F = COMMON + /* glsl */ `
varying vec3 vP;uniform float uTurb,uFog;uniform mat4 uVP;uniform int uSteps;
vec3 emit(vec3 p){
  float r=length(p.yz);vec2 c=p.yz/max(r,1e-3);
  float a=uPlasma.x,b=uPlasma.y,u=p.x/b;
  float spin=uTime*.35;c=mat2(cos(spin),-sin(spin),sin(spin),cos(spin))*c;
  float tb=uTurb<.01?0.:fbm(vec3(c*2.6,p.x*2.2)+vec3(0,uTime*.25,uTime*.4))-.47;
  float rho=sqrt(r*r/(a*a)+u*u)+tb*.2*uTurb*smoothstep(.2,1.,r/a+abs(u));
  float n1=vn(vec3(c*15.,p.x*1.3+rho*7.-uTime*.6)),n2=vn(vec3(c*34.,p.x*2.4+rho*13.+uTime));
  float fil=pow(1.-abs(2.*n1-1.),10.)*1.3+.9*pow(1.-abs(2.*n2-1.),14.);
  float shell=exp(-pow((rho-.95)/.055,2.)),inner=smoothstep(1.,.55,rho),halo=exp(-max(rho-.95,0.)*10.)*step(.95,rho);
  vec3 pink=vec3(1.,.07,.36),violet=vec3(.34,.07,1.),hot=vec3(1.,.62,.72);
  vec3 e=pink*shell*(1.05+2.6*tb)+hot*shell*fil*6.5+hot*exp(-pow((rho-.965)/.02,2.))*(.5+4.*n1*n1*n1);
  e+=violet*inner*.05+hot*inner*fil*.07;
  e+=mix(violet,pink,.55)*halo*.2;
  float o=smoothstep(.72,1.05,abs(u))*exp(-r*r/(.012+.012*max(abs(u)-1.,0.)))*exp(-max(abs(u)-1.,0.)*1.1);
  e+=mix(violet,pink,.35)*o*(1.+4.*pow(1.-abs(2.*vn(vec3(p.yz*46.,p.x*2.-sign(p.x)*uTime*3.))-1.),5.))*.8;
  return e;
}
void main(){
  vec3 o=cameraPosition,d=normalize(vP-o);float rb=uPlasma.x*1.75;
  float a=max(dot(d.yz,d.yz),1e-5),b=dot(o.yz,d.yz),c=dot(o.yz,o.yz)-rb*rb,q=b*b-a*c;if(q<0.)discard;
  q=sqrt(q);float t0=max((-b-q)/a,0.),t1=(-b+q)/a;
  vec2 x=(vec2(-4.9,4.9)-o.x)/(abs(d.x)<1e-4?1e-4:d.x);t0=max(t0,min(x.x,x.y));t1=min(t1,max(x.x,x.y));if(t1<=t0)discard;
  float n=float(uSteps),s=(t1-t0)/n,t=t0+s*h21(gl_FragCoord.xy+fract(uTime)*61.);vec3 col=vec3(0);
  for(int i=0;i<160;i++){if(i>=uSteps)break;col+=emit(o+d*t)*s;t+=s;}
  gl_FragColor=vec4(col*uPower*1.25*uFog,1.);
  vec4 cp=uVP*vec4(o+d*max(t0,.03),1.);gl_FragDepth=cp.z/cp.w*.5+.5;
}`
export const FINAL_F = /* glsl */ `
uniform sampler2D tDiffuse;uniform float uTime,uAspect,uBarrel;varying vec2 vUv;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 aces(vec3 v){v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v;
 v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.432951)+.238081);
 return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.);}
vec2 warp(vec2 c,float k){float r2=dot(c,c);return c*(1.+k*r2)/(1.+k*(uAspect*uAspect+1.)*.25);}
void main(){
  vec2 c=(vUv-.5)*vec2(uAspect,1.);vec3 v;
  for(int i=0;i<3;i++){vec2 w=warp(c,uBarrel+float(i-1)*.0022)/vec2(uAspect,1.)+.5;v[i]=texture2D(tDiffuse,w)[i];}
  v*=1.-.5*smoothstep(.35,1.15,length(c));
  float mx=max(max(v.r,v.g),max(v.b,1e-4))*1.1;vec3 keep=v*1.1*(aces(vec3(mx)).x/mx);v=mix(aces(v*1.15),keep,.62);float l=dot(v,vec3(.3,.59,.11));v=clamp(mix(vec3(l),v,1.42),0.,1.);v=mix(v,v*v*(3.-2.*v),.35);v=pow(v,vec3(1.12));v=pow(v,vec3(1./2.2));
  v+=(h(gl_FragCoord.xy+fract(uTime)*97.)-.5)*.022;
  gl_FragColor=vec4(v,1.);
}`
