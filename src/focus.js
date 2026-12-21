// Gather a disk of confusion in linear light. The centre of the image
// supplies focus when the photographer detaches or hides the subject.
export const focusShader = `
  varying vec2 coord;
  uniform sampler2D source, depths;
  uniform mat4 inverseProjection;
  uniform float focusDistance, aperture, miniature;
  float distanceAt(vec2 uv) {
    float z=texture2D(depths,uv).r;
    vec4 eye=inverseProjection*vec4(0.,0.,z*2.-1.,1.);
    return -eye.z/eye.w;
  }
  void main(){
    float z=distanceAt(coord);
    float focus=focusDistance>0.?focusDistance:distanceAt(vec2(.5));
    float defocus=aperture*smoothstep(.17,.9,abs(1.-focus/z));
    float band=miniature*smoothstep(.085,.44,abs(coord.y-.5));
    vec2 size=vec2(textureSize(source,0));
    float radius=.014*min(size.x,size.y)*max(defocus,band);
    vec3 color=texture2D(source,coord).rgb;
    if(radius>.45){
      // A golden-angle spiral avoids bright rings around point lights.
      vec2 spiral=vec2(1.,0.);
      float weight=1.;
      for(int i=0;i<48;i++){
        spiral=mat2(-.73737,.67549,-.67549,-.73737)*spiral;
        vec2 uv=coord+spiral*(radius*sqrt((float(i)+.5)/48.))/size;
        float other=distanceAt(uv);
        // Avoid bleeding a sharp aircraft silhouette into distant scenery.
        float w=band>defocus ? 1. : smoothstep(.52,.88,other/z);
        color+=texture2D(source,uv).rgb*w;
        weight+=w;
      }
      color/=weight;
    }
    gl_FragColor=vec4(color,1.);
  }
`
