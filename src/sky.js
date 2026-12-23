import * as T from 'three'
import { sunlight, skyGradientGLSL } from './lighting.js'

export function skyDome() {
  const sky = new T.Mesh(
    new T.SphereGeometry(9600, 40, 24),
    new T.ShaderMaterial({
      uniforms: sunlight,
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
  varying vec3 dir;
  void main(){
    dir=position;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    gl_Position.z=gl_Position.w;
  }`,
      fragmentShader: `
  varying vec3 dir;
  uniform float time, immersion, flash;
  uniform vec3 lunar;
  uniform bool rich;
  ${skyGradientGLSL}
  uniform vec2 drift;
  float hash(vec2 p) {
    vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float wisps(vec2 p){
    vec2 i=floor(p), u=fract(p);
    u=u*u*(3.-2.*u);
    return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),
               mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
  }
  // Coordinates in the tangent plane of each body. Neither camera roll nor
  // a low elevation should distort the face or turn its markings.
  vec2 face(vec3 v, vec3 axis) {
    vec3 east = normalize(vec3(-axis.z,0.,axis.x));
    return vec2(dot(v,east),dot(v,cross(east,axis)));
  }

  // Both discs span the same angle. Only the low sun flattens.
  const float radius=.05;
  vec3 sunshine(vec3 sky, vec3 v, float g, float pixel) {
    float low=1.-smoothstep(.13,.53,solar.y);
    vec2 p=face(v,solar);
    float d=length(p);
    float r=length(vec2(p.x,p.y*(1.+.13*low)))/radius;
    float aa=.68*pixel/radius;
    vec3 warmth=mix(vec3(1.,.88,.6),vec3(1.,.43,.095),low);
    float power=1.-smoothstep(.30,.99,night);
    // A broad warm aureole and a narrow, intensely lit inner fringe.
    float gap=max(0.,d/.062-1.);
    vec3 glow=warmth*(.27*pow(g,14.)+.33*exp2(-1.75*gap));
    glow+=mix(vec3(1.,.96,.76),vec3(1.,.69,.18),low)*.65*exp2(-7.*gap);
    if (d<.56 && r>.94) {
      float a=atan(p.y,p.x);
      float rays=.5+.5*cos(8.*a+.38);
      float sharp=rays*rays;
      float dust=sin(19.*a+.1*time)*sin(31.*a-.14*time);
      float flare=(.18*sharp+.66*pow(rays,35.)+.085*dust)*exp2(-gap*.97);
      float band=exp2(-abs(p.y)*117.)*exp2(-d*6.);
      glow+=warmth*.36*(flare+1.3*band)*(1.-smoothstep(.26,.55,d));
      // A faint spectrum around the sun in high ice haze.
      if(rich) {
        vec3 ring=(d-vec3(.363,.375,.387))*48.;
        glow+=vec3(.085,.065,.047)*exp2(-ring*ring)*(.28+.72*abs(cos(a)));
      }
    }
    sky+=glow*power;
    if(r>1.+aa) return sky;

    // The lower limb reddens first near the horizon.
    float limb=sqrt(max(0.,1.-r*r));
    float height=.5+.5*p.y/radius;
    vec3 hot=mix(vec3(2.1,1.85,1.28),vec3(2.5,1.22,.40),low);
    hot=mix(hot,vec3(2.1,.60,.12),low*.6*(1.-smoothstep(0.,.9,height)));
    vec3 disc=hot*(.74+.26*limb);
    if(low>.01) {
      // Wind draws thin horizontal veils across the low sun.
      vec2 h=vec2(v.x*7.-drift.x*.00024,v.y*103.);
      float dust=wisps(h)*.7+wisps(h*2.7)*.3;
      disc=mix(disc,vec3(1.28,.31,.064),low*.62*smoothstep(.57,.79,dust)*(1.-height));
    }
    return mix(sky,disc,power*(1.-smoothstep(1.-aa,1.+aa,r)));
  }

  // Broad basalt plains follow the curvature of the moon. Uneven, overlapping
  // coasts read as connected seas even when the disc is only a few pixels wide.
  float sea(vec2 p, vec2 center, vec2 size) {
    return length((p-center)/size);
  }
  float crater(vec2 p, vec2 center, float size, float aa) {
    vec2 q=(p-center)/size;
    float r=length(q);
    float w=.14+aa/size;
    float wall=dot(q,vec2(.8,-.6));
    float rim=1.-smoothstep(0.,w,abs(r-1.));
    float bowl=1.-smoothstep(.68-w,.68+w,r);
    return (.22-.26*wall)*rim+(.21*wall-.13)*bowl;
  }
  vec3 moonlight(vec2 q, float aa, vec3 sky) {
    vec3 n=vec3(q,sqrt(max(0.,1.-dot(q,q))));
    // Keep the gibbous phase, turning its bright side toward the sun.
    vec2 s2=normalize(face(solar,lunar));
    const float e=2.34;
    float light=dot(n,vec3(s2*sin(e),-cos(e)));
    vec2 p=q*(1.21-.21*n.z);
    float stone=wisps(p*7.)*.63+wisps(p*18.)*.37;
    vec2 coast=p+.115*vec2(stone-.5,wisps(p*9.)-.5);
    float seas=min(sea(coast,vec2(-.59,.15),vec2(.32,.5)),
                   sea(coast,vec2(-.27,.44),vec2(.34,.29)));
    seas=min(seas,sea(coast,vec2(-.32,-.1),vec2(.25,.22)));
    seas=min(seas,sea(coast,vec2(.23,.35),vec2(.18,.2)));
    seas=min(seas,sea(coast,vec2(.43,.11),vec2(.24,.2)));
    seas=min(seas,sea(coast,vec2(.74,.36),vec2(.105,.14)));
    float maria=1.-smoothstep(.74,1.13,seas+.42*(stone-.5));
    vec3 rock=mix(vec3(1.10,1.08,1.02),vec3(.56,.58,.62),maria);
    rock*=.91+.36*(stone-.5);
    if(rich) {
      vec2 delta=p-vec2(-.19,-.54);
      float a=atan(delta.y,delta.x+1e-6);
      float rays=.5+.5*sin(13.*a+2.*sin(5.*a));
      rock+=.42*exp2(-6.*length(delta))*pow(rays,5.);
      rock+=crater(p,vec2(-.19,-.54),.098,aa);
      rock+=crater(p,vec2(-.46,.07),.122,aa);
      rock+=crater(p,vec2(-.59,.49),.077,aa);
      rock+=crater(p,vec2(.11,.72),.083,aa);
      rock+=crater(p,vec2(.31,-.24),.15,aa);
      rock+=crater(p,vec2(.12,-.36),.062,aa);
      rock+=crater(p,vec2(.72,-.07),.09,aa);
    }
    float lit=smoothstep(-.03,.07,light);
    float warm=.7*(1.-smoothstep(.1,.45,lunar.y));
    vec3 direct=mix(vec3(1.,1.02,1.08),vec3(1.12,.93,.70),warm)*(.86+.14*smoothstep(0.,.8,light));
    vec3 earthshine=rock*vec3(.06,.09,.19);
    return mix(max(sky,earthshine),rock*direct,lit);
  }

  vec3 moonrise(vec3 sky, vec3 v, float m, float pixel) {
    vec2 p=face(v,lunar);
    float d=length(p);
    float r=d/radius;
    float aa=.68*pixel/radius;
    float gap=max(0.,d/.07-1.);
    float strength=smoothstep(.23,.94,night);
    vec3 bloom=vec3(.19,.41,.86)*(.25*pow(m,24.)+.20*exp2(-1.8*gap));
    bloom+=vec3(.43,.79,1.)*.48*exp2(-7.*gap);
    float halo=(d-.3655)/.027;
    bloom+=vec3(.016,.034,.055)*exp2(-halo*halo);
    bloom=mix(bloom,vec3(dot(bloom,vec3(.2126,.7152,.0722))),.3);
    sky+=strength*.85*bloom;
    if(r>1.+aa) return sky;
    return mix(sky,moonlight(p/radius,aa,sky),strength*(1.-smoothstep(1.-aa,1.+aa,r)));
  }

  void main(){
   vec3 v=normalize(dir);
   float pixel=length(dFdy(v));
   float f=1.-exp(-max(0.,v.y)*4.6);
   float g=max(dot(v,solar),0.);
   vec3 base=skyGradient(v.y,f,g);
   vec3 color=base;
   // High, windswept brushstrokes above the solid banks. Intersect a distant
   // horizontal layer so they hold their position through banks and loops.
   if (v.y>.025 && cloud<1. && night<1.) {
     vec2 p=(v.xz/v.y+(cameraPosition.xz-drift*1.7)/12000.)*vec2(1.17,2.25);
     p.y+=sin(p.x*1.07)*.7+.8*wisps(p*.7);
     float strands=wisps(p*vec2(2.,7.))*.67+wisps(p*vec2(4.,19.))*.33;
     float vapor=wisps(p)*.57+wisps(p*vec2(1.7,3.8))*.23+strands*.2;
     float veil=smoothstep(.5,.81,vapor)*smoothstep(.04,.23,v.y)*(.25+strands);
     vec3 silk=mix(vec3(1.),vec3(1.45,.61,.34),dusk);
     color=mix(color,silk,veil*(.22+.11*dusk)*(1.-night));
   }
   // Stereographic coordinates keep the stars fixed while the camera banks.
   if(night>0. && v.y>0. && cloud<1.) {
     vec2 p=v.xz/(1.+v.y)*84.;
     vec2 cell=floor(p);
     float seed=hash(cell);
     vec2 center=.18+.64*vec2(hash(cell+13.),hash(cell-7.));
     vec2 starPos=abs(fract(p)-center);
     float r=length(starPos);
     float magnitude=smoothstep(.79,1.,seed);
     float star=1.-smoothstep(.017,.064+.072*magnitude,r);
     float fade=night*night*smoothstep(.035,.24,v.y);
     float twinkle=.82+.18*sin(seed*350.+time*1.7);
     if(seed>.992) {
       vec2 spikes=exp2(-starPos*12.);
       star+=1.36*twinkle*(spikes.x*pow(spikes.y,7.)+spikes.y*pow(spikes.x,7.));
     }
     vec3 tint=mix(vec3(.49,.72,1.),vec3(1.,.79,.56),hash(cell-4.));
     color+=tint*star*magnitude*fade*twinkle;
     // An occasional meteor follows a short great-circle segment. Its
     // radiant belongs to the sky, independent of the camera and replay.
     float cycle=(time+12.)/17.;
     float age=fract(cycle)*19.;
     if(age<1. && cloud<.44) {
       float bearing=2.4*floor(cycle)+.24;
       vec3 axis=vec3(sin(bearing),0.,-cos(bearing));
       vec3 start=normalize(axis+vec3(0.,.46+.17*sin(bearing),0.));
       vec3 path=normalize(vec3(-axis.z,-.5,axis.x)+.5*start.y*start);
       float along=atan(dot(v,path),dot(v,start));
       float behind=.49*age-along;
       float width=abs(dot(v,cross(start,path)))/max(.0007,pixel);
       float streak=exp2(-width*width*.76-abs(behind)*19.);
       float head=exp2(-.16*width*width-abs(behind)*215.);
       float power=smoothstep(0.,.09,age)*(1.-smoothstep(.58,1.,age))*(1.-smoothstep(.08,.44,cloud));
       color+=vec3(.6,.85,1.3)*power*fade*(head*2.+streak*smoothstep(-.003,0.,behind));
     }
     // Fine dust and dark lanes along an oblique band of the night sky.
     if(rich) {
       float lat=dot(v,vec3(.54,.736,.41));
       if(abs(lat)<.46){
         vec2 nebula=p*.072;
         float dust=wisps(nebula)+.44*wisps(nebula*3.7)+.13*wisps(p*1.1);
         float lane=abs(lat+.13*(dust-.78));
         float wash=exp2(-lane*lane*39.)*smoothstep(.015,.086,lane);
         color+=vec3(.056,.043,.105)*dust*dust*wash*fade*(1.-frost);
       }
     }
     // Two folded curtains of aurora over Polar Sound. The green lower
     // edge follows the folds and fades to violet at higher elevations.
     if(frost>0.) {
       float a = atan(v.x,-v.z);
       for (int i=0;i<2;i++) {
         float bend = 3.*a+float(i)*2.6+time*.065;
         float phase = 2.*sin(bend)+.7*sin(3.*bend+time*.09);
         float bottom = .21+.11*float(i)+.053*phase;
         float y = v.y-bottom;
         float rays = .63+.16*cos(53.*a+phase*4.)+.12*sin(139.*a+phase*5.-time*.43);
         float curtain = smoothstep(-.04,.03,y)*(1.-smoothstep(.0,.29,y));
         vec3 hue = mix(vec3(.025,.92,.46),vec3(.42,.09,.81),smoothstep(.025,.21,y));
         color += hue*curtain*rays*(.31+.22*sin(bend))*frost*night*night;
       }
     }
   }
   if(g>.35 && night<1. && cloud<1.) color=sunshine(color,v,g,pixel);
   float m=dot(v,lunar);
   if(m>.55 && night>.23 && cloud<1.) color=moonrise(color,v,m,pixel);
   if (cloud>.001) {
     // The broad rain ceiling moves with the front. Draw its folds above
     // the horizon, behind the volumetric towers and the local rain.
     vec2 p=v.xz/(.24+max(0.,v.y))+(cameraPosition.xz-drift)/3800.;
     float mass=wisps(p*.73);
     vec2 fold=p*vec2(1.85,3.1)+mass*2.;
     float band=mass*.48+wisps(fold)*.31+wisps(fold*2.6)*.14+wisps(fold*5.7)*.07;
     vec3 rainSky=mist*(1.-f*(.19+.74*smoothstep(.27,.78,band)));
     color=mix(color,rainSky,cloud);
   }
   // Some packed HDR targets turn NaNs into black before post-processing.
   // Keep the underlying sky if an atmospheric effect is undefined.
   if(any(isnan(color)) || any(isinf(color))) color=base;
   color=mix(mist,color,smoothstep(-.015,.11,v.y));
   color=mix(color,mist,.94*immersion)+vec3(.55,.69,.91)*flash;
   gl_FragColor=vec4(color,1.);
   #include <colorspace_fragment>
  }`,
    }),
  )
  // Shade only the samples left uncovered by opaque geometry.
  sky.renderOrder = 20
  return sky
}
