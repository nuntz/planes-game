import * as T from 'three'
import { focusShader } from './focus.js'
import { optics, scattering, refraction } from './optics.js'

// Keep the scene in linear light until the last draw, including transparent
// clouds and lamps. Only the high setting allocates the reduced bloom buffer.
export function colorGrade(renderer) {
  const hdr = renderer.extensions.has('EXT_color_buffer_float')
  // Some drivers can draw to a floating-point texture but cannot multisample it.
  const gl = renderer.getContext()
  const supported = gl.getInternalformatParameter(gl.RENDERBUFFER, hdr ? gl.RGBA16F : gl.RGBA8, gl.SAMPLES)
  const samples = Math.max(0, ...Array.from(supported ?? []).filter((n) => n <= 4))
  // Post-processing only reads RGB from the scene. Keep the same MSAA
  // coverage and HDR range with half the colour bandwidth where supported.
  const packed =
    hdr &&
    samples > 0 &&
    gl.getInternalformatParameter(gl.RENDERBUFFER, gl.R11F_G11F_B10F, gl.SAMPLES)?.includes(samples)
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const quad = new T.PlaneGeometry(2, 2)
  const size = new T.Vector2()
  const frame = { value: null },
    glow = { value: null }
  const pass = (fragmentShader, uniforms) => {
    const mesh = new T.Mesh(
      quad,
      new T.ShaderMaterial({
        uniforms,
        depthTest: false,
        depthWrite: false,
        vertexShader: `
        varying vec2 coord;
        void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}
      `,
        fragmentShader,
      }),
    )
    mesh.frustumCulled = false
    return mesh
  }
  // Running average in linear light. The first sample replaces the old
  // image completely, including after a seek, resize or replay loop.
  const average = pass(
    `
    varying vec2 coord;
    uniform sampler2D source, depths;
    uniform float weight;
    uniform vec3 stride;
    uniform mat4 inverseProjection, toPlane;
    uniform bool showPlane;
    void main(){
      vec3 color=texture2D(source,coord).rgb;
      float depth=texture2D(depths,coord).r;
      vec4 eye=inverseProjection*vec4(vec3(coord,depth)*2.-1.,1.);
      eye/=eye.w;
      // Each real sub-frame covers a short interval. Fill the spaces
      // between them using the projected travel at this surface's depth.
      // The tracked aircraft and instrument panel are stationary in frame.
      vec3 local=abs((toPlane*eye).xyz);
      bool tracked=showPlane && all(lessThan(local,vec3(8.,2.5,6.)));
      vec2 stepUV=(stride.xy+(coord-.5)*stride.z)/max(.1,-eye.z);
      float pixels=length(stepUV*vec2(textureSize(source,0)));
      if(!tracked && pixels>1.){
        float taps=min(8.,ceil(pixels*.38));
        float count=1.;
        for(float i=1.;i<=taps;i++){
          vec2 delta=stepUV*(i/(2.*taps+1.));
          for(int j=-1;j<=1;j+=2){
            vec2 uv=coord+float(j)*delta;
            // Reject foreground silhouettes at depth discontinuities.
            float difference=abs(texture2D(depths,uv).r-depth);
            if(difference<.12*(1.-depth)){
              color+=texture2D(source,uv).rgb;
              count+=1.;
            }
          }
        }
        color/=count;
      }
      gl_FragColor=vec4(color,weight);
    }
  `,
    {
      source: { value: null },
      depths: { value: null },
      weight: { value: 1 },
      stride: { value: null },
      toPlane: { value: null },
      inverseProjection: { value: null },
      showPlane: { value: false },
    },
  )
  average.material.transparent = true
  const atmosphere = optics()
  const extract = pass(
    `
    varying vec2 coord;
    uniform sampler2D frame;
    ${scattering}
    vec3 bright(vec2 p){
      vec3 c=texture2D(frame,p).rgb;
      float peak=max(c.r,max(c.g,c.b));
      return min(c,vec3(4.))*smoothstep(.73,1.4,peak);
    }
    void main(){
      vec2 d=1./vec2(textureSize(frame,0));
      gl_FragColor=vec4(.25*(bright(coord+d)+bright(coord-d)
        +bright(coord+vec2(d.x,-d.y))+bright(coord-vec2(d.x,-d.y))),scatter(coord));
    }
  `,
    { ...atmosphere.uniforms, frame },
  )
  const finish = pass(
    `
    varying vec2 coord;
    uniform sampler2D frame, glow;
    uniform bool bloom, smoothEdges;
    uniform float exposure, edgeBlur;
    ${refraction}
    // A single non-finite HDR sample can turn a whole bilinear footprint
    // black. Recover only those pixels from unfiltered neighbours.
    bool invalidColor(vec3 c){
      return any(isnan(c)) || any(isinf(c));
    }
    vec3 recover(vec2 uv){
      const ivec2 offsets[4]=ivec2[4](ivec2(-1,0),ivec2(1,0),ivec2(0,-1),ivec2(0,1));
      ivec2 size=textureSize(frame,0);
      ivec2 pixel=clamp(ivec2(uv*vec2(size)),ivec2(0),size-1);
      vec3 center=texelFetch(frame,pixel,0).rgb;
      if(!invalidColor(center)) return center;
      vec3 sum=vec3(0.);
      float count=0.;
      for(int i=0;i<4;i++){
        vec3 tap=texelFetch(frame,clamp(pixel+offsets[i],ivec2(0),size-1),0).rgb;
        if(!invalidColor(tap)){
          sum+=tap;
          count+=1.;
        }
      }
      return sum/max(count,1.);
    }
    // Without hardware MSAA, follow the local edge instead of blurring
    // the whole frame. Off-centre bilinear samples cover a 3x3 footprint.
    float luma(vec2 uv){
      return dot(texture2D(frame,uv).rgb,vec3(.213,.715,.072));
    }
    vec3 antialias(vec3 center, vec2 uv){
      vec2 d=.61/vec2(textureSize(frame,0));
      float a=luma(uv-d), b=luma(uv+vec2(d.x,-d.y)), c=luma(uv+vec2(-d.x,d.y)), e=luma(uv+d);
      vec2 tangent=vec2(a+b-c-e,b+e-a-c);
      float contrast=max(abs(tangent.x),abs(tangent.y));
      if(contrast<.067) return center;
      vec2 stepUV=tangent*d*(1.4/contrast);
      vec3 sides=texture2D(frame,uv-stepUV).rgb+texture2D(frame,uv+stepUV).rgb;
      return mix(center,.5*sides,.58*smoothstep(.067,.26,contrast));
    }
    void main(){
      vec2 size=vec2(textureSize(frame,0));
      vec4 water=bead(coord,size.x/size.y);
      vec2 uv=coord+water.xy+shimmer(coord);
      vec3 c=texture2D(frame,uv).rgb;
      if(smoothEdges) c=antialias(c,uv);
      vec2 lens=coord*2.-1.;
      // A broad, sharp window keeps the target and wings readable. Fetch
      // extra samples only in the outer band, along rays towards the centre.
      float edge=max(abs(lens.x),abs(lens.y));
      if(edgeBlur>0. && edge>.68){
        float spacing=min(.003,2./float(max(textureSize(frame,0).x,textureSize(frame,0).y)));
        vec2 stepUV=lens*(spacing*edgeBlur*smoothstep(.68,1.,edge));
        vec3 streak=texture2D(frame,uv-stepUV).rgb
                   +texture2D(frame,uv-2.*stepUV).rgb
                   +texture2D(frame,uv-3.*stepUV).rgb
                   +texture2D(frame,uv-4.*stepUV).rgb;
        c=.28*c+.18*streak;
      }
      if(bloom){
        if(invalidColor(c)) c=recover(uv);
        vec2 r=1.42/vec2(textureSize(glow,0));
        vec4 sum=vec4(0.);
        for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
          vec2 offset=vec2(i,j);
          sum+=texture2D(glow,uv+offset*r)*(4.-2.*dot(offset,offset)+abs(offset.x*offset.y));
        }
        c+=sum.rgb*.009;
        if(shafts>0.) c+=skyBeam*(sum.a/16.)*shafts*smoothstep(32.,185.,length(sightline(uv)));
      }
      c=c*(1.-water.w)+water.z;
      // A short shoulder preserves rich midtones and rounds off hot glints.
      c=mix(vec3(dot(c,vec3(.213,.715,.072))),c,1.055);
      // Keep the brightest view straight ahead. Cool the edges of the
      // lens slightly without darkening the cockpit or crushing night detail.
      float corner=dot(lens,lens);
      c=max(vec3(0.),c)*exposure*(1.045-vec3(.079,.067,.042)*corner*corner);
      gl_FragColor=vec4(min(c,vec3(.74))+.26*(1.-exp(-max(c-.74,0.)/.26)),1.);
      #include <colorspace_fragment>
    }
  `,
    {
      ...atmosphere.uniforms,
      frame,
      glow,
      edgeBlur: { value: 0 },
      exposure: { value: 1 },
      bloom: { value: false },
      smoothEdges: { value: false },
    },
  )
  let sceneTarget, bloomTarget, accumulation, focusTarget, focusPass
  function focus(view, lens) {
    focusPass ??= pass(focusShader, {
      source: { value: null },
      depths: atmosphere.uniforms.depths,
      inverseProjection: atmosphere.uniforms.inverseProjection,
      focusDistance: { value: 0 },
      aperture: { value: 0 },
      miniature: { value: 0 },
    })
    focusTarget ??= new T.WebGLRenderTarget(size.x, size.y, {
      type: hdr ? T.HalfFloatType : T.UnsignedByteType,
      depthBuffer: false,
    })
    focusTarget.setSize(size.x, size.y)
    const u = focusPass.material.uniforms
    u.source.value = frame.value
    u.aperture.value = lens.aperture / 100
    u.miniature.value = lens.miniature / 100
    u.focusDistance.value =
      lens.mode === 'Orbit' && !lens.hidePlane
        ? view.position.distanceTo(atmosphere.uniforms.planeCenter.value)
        : 0
    renderer.setRenderTarget(focusTarget)
    renderer.render(focusPass, camera)
    frame.value = focusTarget.texture
  }
  function expose(scene, view, shutter) {
    accumulation ??= new T.WebGLRenderTarget(size.x, size.y, {
      type: hdr ? T.HalfFloatType : T.UnsignedByteType,
      depthBuffer: false,
    })
    accumulation.setSize(size.x, size.y)
    const clear = renderer.autoClear
    const { samples } = shutter
    const uniforms = average.material.uniforms
    uniforms.source.value = sceneTarget.texture
    uniforms.depths.value = sceneTarget.depthTexture
    uniforms.inverseProjection.value = view.projectionMatrixInverse
    uniforms.toPlane.value = shutter.toPlane
    uniforms.showPlane.value = shutter.visible
    uniforms.stride.value = shutter.stride
    try {
      for (let i = 0; i < samples; i++) {
        // Leave the middle sample's depth for focus and light shafts.
        const index = (i + Math.ceil(samples / 2)) % samples
        shutter.place((index + 0.5) / samples - 0.5)
        renderer.autoClear = true
        renderer.setRenderTarget(sceneTarget)
        renderer.render(scene, view)
        renderer.setRenderTarget(accumulation)
        renderer.autoClear = i === 0
        uniforms.weight.value = 1 / (i + 1)
        renderer.render(average, camera)
      }
    } finally {
      renderer.autoClear = clear
      shutter.place(0)
    }
    frame.value = accumulation.texture
  }
  function render(scene, view, rich, lens, edge, shutter) {
    const u = atmosphere.uniforms
    const blur = !!(lens?.aperture || lens?.miniature)
    const depth =
      blur ||
      !!shutter ||
      u.shafts.value > 0 ||
      u.exhaustCount.value > 0 ||
      u.heat.value.lengthSq() > 0 ||
      (u.inside.value && u.droplets.value > 0)
    finish.material.uniforms.edgeBlur.value = rich && !shutter ? edge : 0
    finish.material.uniforms.exposure.value = 2 ** (lens?.exposure ?? 0)
    renderer.getDrawingBufferSize(size)
    if (!sceneTarget || rich !== !!bloomTarget || depth !== !!sceneTarget.depthTexture) {
      sceneTarget?.dispose()
      bloomTarget?.dispose()
      sceneTarget = new T.WebGLRenderTarget(size.x, size.y, {
        format: rich && packed ? T.RGBFormat : T.RGBAFormat,
        type: rich && hdr ? (packed ? T.UnsignedInt101111Type : T.HalfFloatType) : T.UnsignedByteType,
        samples: rich ? samples : 0,
        resolveDepthBuffer: depth,
        depthTexture: depth ? new T.DepthTexture(size.x, size.y) : null,
      })
      bloomTarget = rich ? new T.WebGLRenderTarget(1, 1, { depthBuffer: false }) : null
      glow.value = bloomTarget?.texture ?? null
      finish.material.uniforms.bloom.value = rich
      finish.material.uniforms.smoothEdges.value = !rich || !samples
    }
    sceneTarget.setSize(size.x, size.y)
    u.depths.value = sceneTarget.depthTexture
    if (shutter) expose(scene, view, shutter)
    else {
      accumulation?.dispose()
      accumulation = null
      frame.value = sceneTarget.texture
      renderer.setRenderTarget(sceneTarget)
      renderer.render(scene, view)
    }
    if (blur) focus(view, lens)
    else if (focusTarget) {
      focusTarget.dispose()
      focusTarget = null
    }
    if (bloomTarget) {
      bloomTarget.setSize(Math.ceil(size.x / 4), Math.ceil(size.y / 4))
      renderer.setRenderTarget(bloomTarget)
      renderer.render(extract, camera)
    }
    renderer.setRenderTarget(null)
    renderer.render(finish, camera)
  }
  return { render, update: atmosphere.update }
}
