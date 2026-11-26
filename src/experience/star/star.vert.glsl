attribute vec3 aChinese;
attribute float aRandom, aPhase, aSize;
uniform float uFormation, uOrbit, uExit, uOpacity, uLanguage;
uniform float uTime, uReduced, uMobile, uDpr, uDensity, uShimmer;
varying float vAlpha, vHero;
#include <axis_pointer>
void main() {
  vec3 glyph=mix(position,aChinese,uLanguage);
  float loosen=sin(uLanguage*3.14159265);
  glyph.xy+=vec2(sin(aPhase),cos(aPhase))*loosen*.008;
  float rotation=uReduced>.5 ? 0. : (1.-uOrbit)*-2.45 + sin(uTime*.16)*.055 + uExit*.55;
  float angle=glyph.x*.94+rotation;
  float radius=mix(3.05,2.68,uMobile);
  vec3 target=vec3(sin(angle)*radius, glyph.y*6.1-.16+sin(angle)*.12, cos(angle)*radius+glyph.z);
  vec3 scattered=vec3(cos(aPhase)*(3.3+aRandom*2.),sin(aPhase)*2.7,sin(aPhase*1.7)*4.);
  float formation=smoothstep(aRandom*.12,.88+aRandom*.12,uFormation);
  vec3 p=uReduced>.5 ? target : mix(scattered,target,formation);
  // Phase-staggered gathering settles exactly; resting drift stays below a stroke.
  if(uReduced<.5) {
    float gathering=sin(formation*3.14159265);
    p.xy+=vec2(sin(aPhase+formation*4.),cos(aPhase+formation*3.))*gathering*.045;
    if(uShimmer>.5) p.xy+=vec2(sin(uTime*.52+aPhase),cos(uTime*.43+aPhase))*.0035*formation;
  }
  vAlpha=uOpacity*(.86+.14*aRandom)*uDensity;
  if(uShimmer>.5 && uReduced<.5) { vAlpha*=.95+.05*sin(uTime*.7+aPhase); p.z+=sin(uTime*.4+aPhase)*.006; }
  vec4 viewPosition=modelViewMatrix*vec4(p,1.);
  applyPointerField(viewPosition,vAlpha);
  gl_Position=projectionMatrix*viewPosition;
  gl_PointSize=clamp(aSize*uDpr*70.*mix(1.,1.65,uMobile)/max(1.,-viewPosition.z),.8,4.*uDpr);
  vHero=step(.96,aRandom);
}
