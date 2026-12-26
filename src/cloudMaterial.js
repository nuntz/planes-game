import * as T from 'three'
import { airGLSL, skyGradientGLSL, sunlight } from './lighting.js'
import { cloudShapes, extent, turbulence } from './cloudShapes.js'
import { coastLayer } from './reflections.js'

// Stop slightly short of the slope so neighbouring rays can still share
// foreground mist over small bumps. Test that same limit when upsampling.
const terrainGLSL = `
  uniform sampler2D terrain;
  float cloudLimit(vec2 uv) {
    float depth=texture2D(terrain,uv).r;
    return depth-.01*(1.-depth);
  }
`

export function cloudMaterial() {
  return new T.ShaderMaterial({
    uniforms: {
      ...sunlight,
      volume: { value: cloudShapes().texture },
      vapor: { value: turbulence() },
      bounds: { value: extent },
      clearRadius: { value: 38 },
      terrain: { value: null },
      imageSize: { value: new T.Vector2() },
    },
    transparent: true,
    depthWrite: true,
    side: T.BackSide,
    vertexShader: `
      attribute vec4 cell;
      uniform vec3 bounds, sunDir;
      varying vec3 eye, localRay, worldRay, light;
      varying vec4 tile;
      varying float fade;
      void main(){
        mat3 axes = mat3(instanceMatrix);
        mat3 toLocal = inverse(axes);
        vec3 center = instanceMatrix[3].xyz;
        fade = 1.-smoothstep(6400.,7900.,length(center-cameraPosition));
        eye = toLocal * (cameraPosition-center) + bounds*.5;
        localRay = position-eye;
        worldRay = axes*localRay;
        light = normalize(toLocal*sunDir);
        tile = cell;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix)*worldRay,1.);
      }`,
    fragmentShader: `
      precision highp sampler3D;
      uniform sampler3D volume, vapor;
      ${terrainGLSL}
      uniform vec2 imageSize;
      uniform vec3 bounds, sunDir;
      uniform float time, immersion, visibility, flash, clearRadius;
      ${skyGradientGLSL}
      ${airGLSL}
      uniform mat4 projectionMatrix, wingMatrix;
      uniform highp sampler2DShadow wingDepth;
      varying vec3 eye, localRay, worldRay, light;
      varying vec4 tile;
      varying float fade;

      float field(vec3 p){
        vec3 q=clamp(p,vec3(.5),bounds-.5);
        return texture(volume,(tile.xyz+q)/bounds*.5).r*15.9375-8.;
      }
      // Extinction along three progressively wider steps toward the light.
      // A thin lip transmits sunlight even on the shaded side of a tower.
      float transmission(vec3 p, float depth, float detail) {
        float near=field(p+light*2.35)-detail*.38;
        float mid=field(p+light*7.);
        float far=field(p+light*16.);
        float shade=.9*smoothstep(-1.8,2.4,near)+1.3*smoothstep(-3.5,3.8,mid)
                   +1.7*smoothstep(-5.,6.,far);
        float slope=clamp(.53+.23*(depth+.22*detail-near),.0,1.);
        return (.46+.54*slope)*exp(-shade) + .14*slope;
      }
      // Backscattering around the antisolar point. Only the bank facing
      // the pilot catches the rings. Use the actual aircraft shadow map.
      vec3 glory(vec3 color, vec3 view, float dist) {
        float radius=length(view+sunDir);
        vec3 band=(radius-vec3(.099,.085,.074))/.012;
        vec3 arc=exp(-band*band);
        float outer=(radius-.144)/.014;
        arc+=.27*exp(-outer*outer);
        float glow=exp(-185.*radius*radius);
        vec3 uvw=(wingMatrix*vec4(cameraPosition+view*dist,1.)).xyz*.5+.5;
        float shade=0.;
        if(all(lessThan(abs(uvw.xy-.5),vec2(.49)))) {
          shade=(1.-texture(wingDepth,uvw))*(1.-smoothstep(90.,420.,dist));
        }
        vec3 tint=.36*arc+.06*glow-.19*smoothstep(.048,.083,radius)*(1.-smoothstep(.09,.13,radius));
        float strength=(1.-night)*(1.-cloud)*(1.-immersion)*(1.-smoothstep(660.,1850.,dist));
        return color+strength*(tint-.82*shade*color);
      }

      void main(){
        // Rasterise just the exit faces. The same ray works when the
        // camera crosses a face or begins inside a cloud.
        float end=length(localRay);
        float scale=length(worldRay)/end;
        vec3 ray=localRay/end;
        vec3 reciprocal=(step(vec3(0.),ray)*2.-1.)/max(abs(ray),vec3(1e-6));
        vec3 start=min(-eye*reciprocal,(bounds-eye)*reciprocal);
        float t=max(clearRadius/scale,max(start.x,max(start.y,start.z)));
        // Clip each bank before blending. Otherwise a thin foreground
        // wisp gives everything behind the ridge its own near depth.
        float depth=cloudLimit(gl_FragCoord.xy/imageSize);
        float surface=projectionMatrix[3].z/(2.*depth-1.+projectionMatrix[2].z);
        float stop=min(end,end*gl_FragCoord.w*surface);
        if(t>=stop || t*scale>=7400.) discard;
        float edge=dot(normalize(worldRay),sunDir);
        float glow=pow(max(0.,edge),7.);
        vec3 flow=tile.xyz+time*vec3(.048,-.115,.052);
        // Interleaved gradient noise keeps the integration steps from
        // showing up as bands without introducing frame-to-frame sparkle.
        float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        t+=jitter*1.4;
        float alpha=0., irradiance=0., height=0., range=0.;
        float first=end;
        for(int i=0;i<44;i++){
          if(t>=stop || alpha>.99) break;
          vec3 p=eye+t*ray;
          float shape=field(p);
          if(shape < -2.4){
            t+=max(1.35,-shape*.86);
            continue;
          }
          vec3 uv=(p+flow)/48.;
          float curls=(texture(vapor,uv*1.32).r-.48)*7.3
                    +(texture(vapor,uv*3.15+flow*.012).r-.49)*3.2;
          float density=smoothstep(-1.12,1.95,shape+curls);
          if(density>.003){
            float opacity=1.-exp(-density*mix(1.22,.085,tile.w));
            float weight=(1.-alpha)*opacity;
            if(alpha<.08) first=t;
            irradiance+=transmission(p,shape,curls)*weight;
            height+=p.y*weight;
            range+=t*weight;
            alpha+=weight;
          }
          t+=1.46;
        }
        if(alpha<.01) discard;
        float direct=irradiance/alpha;
        float high=smoothstep(4.,42.,height/alpha);
        float dist=range/alpha*scale;
        float lining=glow*(1.-smoothstep(.35,1.,alpha));
        float bounce=.26*high+.04*glow;
        vec3 shade=skyShade, pearl=skyPearl, beam=skyBeam;
        vec3 color=mix(shade,pearl,clamp(bounce+direct*.97,0.,1.));
        color+=beam*(direct*(.51+.51*glow)+lining*.92);
        color=mix(color,color*vec3(.19,.25,.34),cloud)+flash*vec3(.79,.91,1.2);
        // Roll off the highlights without clipping all the sunward curls to white.
        color=min(color,vec3(.71))+.32*(1.-exp(-max(color-.71,0.)*3.125));
        // The thinner curls around a backlit bank catch a bright fringe.
        float fringe=smoothstep(.94,.998,edge)*lining*(1.-cloud)*(1.-immersion);
        color+=mix(vec3(1.,.89,.59),vec3(.29,.62,1.),night)*fringe*.68;
        color=mix(color,mist,tile.w*.68);
        // Soft blue skylight keeps detail on crowns viewed from above.
        color*=1.-vec3(.19,.13,.06)*smoothstep(.12,.95,-edge)*(1.-.4*direct);
        if (edge<-.98 && dist<1850.) color=glory(color,normalize(worldRay),dist);
        vec3 direction=normalize(worldRay);
        float amount=aerialDepth(dist,cameraPosition.y+direction.y*dist);
        color=mix(color,distantAir(direction,amount),amount*.53+immersion*.22);
        alpha*=fade*(1.-smoothstep(5300.,6980.,dist));
        // Close streamers anchored in the air mass rush past the cockpit.
        // Even deep inside a bank, brighter vapour points toward the sun.
        if (immersion>.001 && dist<460.) {
          vec3 q=eye+flow;
          float v=.53*texture(vapor,(q+ray*5.)*.051).r
                 +.3*texture(vapor,(q+ray*9.)*.079).r
                 +.17*texture(vapor,(q+ray*15.)*.105).r;
          float veil=smoothstep(.28,.66,v);
          vec3 fog=mix(mist*.59,mist*1.37,veil);
          fog+=beam*(.05+.19*glow)*(.38+.62*veil)*(1.-cloud*.8);
          color=mix(color,fog,immersion);
        }
        // Leave a readable approach to nearby gates and traffic in the fog.
        alpha*=1.-(.14+.22*immersion)*(1.-smoothstep(45.,310.,first*scale));
        alpha*=1.-.4*tile.w;
        // Use the first dense wisp, not the proxy box, for terrain occlusion.
        gl_FragDepth=gl_FragCoord.z+.5*projectionMatrix[3].z*gl_FragCoord.w*(end/first-1.);
        if(alpha<.004) discard;
        gl_FragColor=vec4(color/1.75,alpha);
      }`,
  })
}

// In daylight the compositor reads terrain only under cloud pixels. When
// every visible cloud is above the horizon, geometry below the eye cannot
// contribute. Keep the entire depth pass for moonbeams and low fog.
function cloudOccluders(clouds) {
  const above = new T.Scene()
  above.matrixWorldAutoUpdate = false
  const frustum = new T.Frustum()
  const matrix = new T.Matrix4()
  const box = new T.Box3()
  const bank = new T.Box3(extent.clone().multiplyScalar(-0.5), extent.clone().multiplyScalar(0.5))
  const sphere = new T.Sphere()
  return (world, camera, image) => {
    above.children.length = 0
    if (sunlight.rich.value && sunlight.night.value > 0.5) return world
    // Expand by three integration pixels at the far plane. This covers
    // bilinear taps, the extra offset and neighbouring reconstruction rays.
    const projection = camera.projectionMatrix.elements
    const margin = 6 * camera.far * Math.max(1 / (projection[0] * image.width), 1 / (projection[5] * image.height))
    const y = camera.position.y
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    for (let i = 0; i < clouds.count; i++) {
      clouds.getMatrixAt(i, matrix)
      if (matrix.elements[13] - matrix.elements[5] * extent.y * 0.5 > y + margin) continue
      if (frustum.intersectsBox(box.copy(bank).applyMatrix4(matrix).expandByScalar(1))) return world
    }
    for (const mesh of world.children) {
      if (!mesh.children.length) {
        if (!mesh.layers.isEnabled(coastLayer)) continue
        const g = mesh.geometry
        if (mesh.frustumCulled && g && !mesh.isInstancedMesh) {
          if (!g.boundingSphere) g.computeBoundingSphere()
          sphere.copy(g.boundingSphere).applyMatrix4(mesh.matrixWorld)
          if (sphere.center.y + sphere.radius < y - 1) continue
        }
      }
      above.children.push(mesh)
    }
    return above
  }
}

// Keep the expensive 3D integration independent of device pixel ratio.
// The full-resolution pass below restores the first cloud depth so even a
// narrow treetop, propeller or wing in front of a bank stays sharp.
export function cloudPass(scene, clouds) {
  const layer = new T.Scene()
  layer.add(clouds)
  const image = new T.WebGLRenderTarget(1, 1, { depthTexture: new T.DepthTexture(1, 1) })
  const terrain = new T.WebGLRenderTarget(1, 1, {
    format: T.RedFormat,
    depthTexture: new T.DepthTexture(1, 1),
  })
  const depth = new T.MeshDepthMaterial({ side: T.DoubleSide, colorWrite: false })
  clouds.material.uniforms.terrain.value = terrain.depthTexture
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    uniforms: {
      ...sunlight,
      radiance: { value: image.texture },
      depths: { value: image.depthTexture },
      terrain: { value: terrain.depthTexture },
    },
    vertexShader: `
      varying vec2 coord;
      varying vec3 source;
      uniform vec3 lunar;
      void main() {
        coord=uv;
        vec4 light=projectionMatrix*vec4(mat3(viewMatrix)*lunar,1.);
        source=vec3(.5+.5*light.xy/max(.1,light.w),light.w);
        gl_Position=vec4(position.xy,0.,1.);
      }`,
    fragmentShader: `
      varying vec2 coord;
      varying vec3 source;
      uniform sampler2D radiance, depths;
      ${terrainGLSL}
      uniform float night, cloud, immersion;
      uniform bool rich;
      // Reconstruct only from rays stopped at or before this surface.
      // A sky ray beside the summit may contain both fog and distant cloud.
      vec4 overLand(vec2 size, float surface) {
        vec2 p=coord*size-.5;
        vec2 f=fract(p);
        vec4 sum=vec4(0.);
        float total=0.;
        for(int i=0;i<4;i++) {
          vec2 corner=vec2(i&1,i>>1);
          vec2 pixel=clamp(floor(p)+corner,vec2(0.),size-1.);
          vec2 uv=(pixel+.5)/size;
          if(cloudLimit(uv)>surface) continue;
          vec2 w=mix(1.-f,f,corner);
          sum+=texelFetch(radiance,ivec2(pixel),0)*(w.x*w.y);
          total+=w.x*w.y;
        }
        return sum/max(total,1e-6);
      }
      void main() {
        // Filter neighbouring integration phases together. Thin edges
        // stay premultiplied to prevent dark halos against a bright sky.
        vec2 size=vec2(textureSize(radiance,0));
        vec2 tap=.36/size;
        vec4 bank=.25*(texture2D(radiance,coord+tap)+texture2D(radiance,coord-tap)
                   +texture2D(radiance,coord+vec2(tap.x,-tap.y))
                   +texture2D(radiance,coord-vec2(tap.x,-tap.y)));
        // Transparent texels can still carry moonlight at night.
        if(bank.a==0. && (!rich || night<=.5)) discard;
        float surface=texelFetch(terrain,ivec2(gl_FragCoord.xy),0).r;
        if(surface<1.) {
          bank=overLand(size,surface);
          if(bank.a==0.) discard;
        }
        gl_FragDepth=texture2D(depths,coord).r;
        // The offscreen buffer holds premultiplied linear light. Reserve
        // headroom for the white and gold around backlit edges.
        vec3 rgb=bank.rgb*1.75/max(.004,bank.a);
        gl_FragColor=vec4(rgb,bank.a);
        #include <colorspace_fragment>
        gl_FragColor.rgb*=bank.a;
        // Only the moon glows through gaps here. Daylight is integrated
        // with the terrain shadows in the quarter-resolution bloom pass.
        vec2 delta=source.xy-coord;
        float moon=rich ? smoothstep(.5,.95,night) : 0.;
        float power=smoothstep(.79,.985,source.z)*(1.-cloud)*(1.-immersion);
        power*=.21*moon*(1.-smoothstep(.11,.58-.28*moon,length(delta)));
        if (power>.001 && surface==1.) {
          float blocked=0.;
          float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          for (int i=0; i<12; i++) {
            float f=(float(i)+jitter)/12.;
            blocked+=texture2D(radiance,coord+delta*f*.94).a;
          }
          float gap=1.-smoothstep(.0,4.5,blocked);
          vec3 tint=vec3(.29,.56,1.);
          gl_FragColor.rgb+=power*tint*(.016+.18*gap)*(1.-.74*bank.a);
        }
      }`,
  })
  const sheet = new T.Mesh(new T.PlaneGeometry(2, 2), material)
  sheet.frustumCulled = false
  sheet.renderOrder = -1
  scene.add(sheet)
  const pixels = new T.Vector2()
  const occluders = cloudOccluders(clouds)
  return (renderer, camera, playerDistance, world = scene) => {
    // Portrait framing pulls the camera further back. Start behind the
    // aircraft in every camera mode, including the outer tips of its wings.
    clouds.material.uniforms.clearRadius.value = Math.max(38, playerDistance + 10)
    renderer.getDrawingBufferSize(pixels)
    const ratio = sunlight.rich.value
      ? Math.min(0.78, Math.sqrt(460000 / (pixels.x * pixels.y)))
      : Math.min(0.57, Math.sqrt(185000 / (pixels.x * pixels.y)))
    image.setSize(Math.max(1, Math.round(pixels.x * ratio)), Math.max(1, Math.round(pixels.y * ratio)))
    clouds.material.uniforms.imageSize.value.set(image.width, image.height)
    // Use the same opaque silhouettes as the sea mirror, viewed from
    // the flight camera, including its current projection and roll.
    terrain.setSize(pixels.x, pixels.y)
    if (world !== scene) world = occluders(world, camera, image)
    const mask = camera.layers.mask
    const previous = world.overrideMaterial
    const sort = renderer.sortObjects
    try {
      renderer.sortObjects = false
      camera.layers.set(coastLayer)
      world.overrideMaterial = depth
      renderer.setRenderTarget(terrain)
      renderer.render(world, camera)
    } finally {
      renderer.sortObjects = sort
      world.overrideMaterial = previous
      camera.layers.mask = mask
    }
    const alpha = renderer.getClearAlpha()
    renderer.setClearAlpha(0)
    renderer.setRenderTarget(image)
    renderer.render(layer, camera)
    renderer.setRenderTarget(null)
    renderer.setClearAlpha(alpha)
    return image.texture
  }
}
