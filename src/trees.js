import * as T from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { paintGeometry } from './planes.js'
import { sceneryLayer, sunlight } from './lighting.js'
import { vegetationShader } from './vegetation.js'
import { brushMap, firMap } from './brushes.js'
import { TAU } from './world.js'

// Reuse a few silhouettes across the streamed tiles. The geometry
// carries the bark and leaf colors, while individual trees vary in tint.
const models = new Map()
function tree(kind) {
  if (models.has(kind)) return models.get(kind)
  const parts = []
  function part(g, c) {
    const shape = g.index ? g.toNonIndexed() : g
    shape.deleteAttribute('uv')
    if (!shape.attributes.lobe)
      shape.setAttribute(
        'lobe',
        new T.BufferAttribute(new Float32Array(shape.attributes.position.count * 3), 3),
      )
    if (!shape.attributes.normal) shape.computeVertexNormals()
    parts.push(paintGeometry(shape, c))
  }
  // Give the original low-poly shells the normal field of an ellipsoid.
  // Three transforms those normals by the inverse scale as we shape each lobe.
  function lobe() {
    const g = new T.IcosahedronGeometry(1)
    g.setAttribute('normal', g.attributes.position.clone())
    g.setAttribute('lobe', g.attributes.position.clone())
    return g
  }
  function cone(bottom, top, r, c) {
    const shape = new T.ConeGeometry(r, top - bottom, 5, 1, true)
    const { position, normal, uv } = shape.attributes
    // Interpolate longitude times radius so the five faces share one tip.
    const tier = position.clone()
    for (let i = 0; i < position.count; i++) {
      const apex = position.getY(i) > 0
      tier.setXYZ(i, apex ? 0 : uv.getX(i), apex ? 3 : 2, kind === 'snow' ? 1 : 0)
      if (apex) normal.setXYZ(i, 0, 1, 0)
      else normal.setY(i, 0.08)
    }
    shape.rotateY(bottom * 7)
    shape.setAttribute('lobe', tier)
    part(shape.translate(0, (bottom + top) * 0.5, 0), c)
  }
  const palm = kind === 'palm'
  const trunk = new T.CylinderGeometry(0.015, 0.029, palm ? 1.38 : 0.97, 4, 1, true)
  trunk.translate(0, palm ? 0.16 : -0.21, 0)
  if (palm) trunk.rotateZ(-0.13)
  if (kind !== 'cactus' && kind !== 'vines') part(trunk, 0x8f5638)
  if (palm) {
    for (let i = 0; i < 9; i++) {
      const angle = (i * TAU) / 9
      const top = 0.97 + (i % 3) * 0.089
      const reach = 0.58 - (i % 3) * 0.049
      const leaf = new T.BufferGeometry()
      // Fold each frond along the midrib. The coordinates travel with
      // the fold so the notches stay in place as the crown sways.
      leaf.setAttribute(
        'position',
        new T.Float32BufferAttribute(
          [
            0,
            0.82,
            0,
            0.21,
            top - 0.07,
            -0.115,
            0.22,
            top,
            0,
            0.21,
            top - 0.07,
            0.115,
            reach,
            top - 0.32,
            0.05,
          ],
          3,
        ),
      )
      leaf.setAttribute(
        'lobe',
        new T.Float32BufferAttribute([0, -2, 0, 0.4, -2, -1, 0.4, -2, 0, 0.4, -2, 1, 1, -2, 0], 3),
      )
      leaf.setIndex([0, 2, 1, 0, 3, 2, 1, 2, 4, 2, 3, 4])
      leaf.computeVertexNormals()
      leaf.rotateY(angle).translate(0.11, 0, 0)
      part(leaf, [0x168558, 0x46ab3d, 0x8ecb39][i % 3])
    }
  } else if (kind === 'vines') {
    part(lobe().scale(0.55, 0.38, 0.49), 0x229451)
    part(lobe().scale(0.39, 0.24, 0.41).translate(0.1, 0.21, 0), 0x7bc536)
    for (let i = 0; i < 3; i++) {
      const a = (i * TAU) / 3
      const strand = new T.ConeGeometry(0.13, 0.67 + i * 0.23, 4, 1, true)
      strand.rotateZ(Math.PI).translate(0.31 * Math.cos(a), -0.35 - i * 0.11, 0.31 * Math.sin(a))
      part(strand, i % 2 ? 0x387e37 : 0x498b39)
    }
  } else if (kind === 'cypress') {
    cone(0.13, 1.14, 0.138, 0x1b6651)
    cone(0.38, 1.18, 0.121, 0x38814d)
  } else if (kind === 'cactus') {
    part(new T.CylinderGeometry(0.062, 0.085, 1.42, 6).translate(0, 0.29, 0), 0x428264)
    for (const side of [-1, 1]) {
      const y = side === 1 ? 0.32 : 0.5
      part(new T.BoxGeometry(0.25, 0.12, 0.11).translate(0.13 * side, y, 0), 0x35735d)
      part(new T.CylinderGeometry(0.05, 0.064, 0.35, 5).translate(0.24 * side, y + 0.14, 0), 0x65a149)
    }
  } else if (kind === 'canopy') {
    for (const [x, y, z, c] of [
      [0, 0.78, 0.05, 0x71bc35],
      [-0.22, 0.56, -0.14, 0x229652],
      [0.19, 0.52, 0.13, 0x36853e],
    ]) {
      part(lobe().scale(0.39, 0.32, 0.38).translate(x, y, z), c)
    }
  } else {
    const [base, crown] = {
      snow: [0x326381, 0x91c9e9],
      lilac: [0x494783, 0xce86d3],
      pine: [0x167651, 0x3ca746],
      spruce: [0x14605a, 0x23895c],
    }[kind]
    cone(0.08, 0.72, 0.32, base)
    cone(0.31, 0.91, 0.257, kind === 'snow' ? 0x5492ae : crown)
    cone(0.54, 1, 0.181, kind === 'snow' ? crown : new T.Color(crown).lerp(new T.Color(0xefff89), 0.09))
  }
  const geometry = mergeVertices(mergeGeometries(parts))
  models.set(kind, geometry)
  return geometry
}

function species(id, y, tint) {
  if (id === 6 || (id === 7 && y > 320)) return 'snow'
  if (id === 3 || (id === 1 && y < 110) || (id === 2 && y < 60)) return 'palm'
  if (id === 0 && y < 115 && tint < 0.43) return 'canopy'
  if (id === 2) return 'canopy'
  if (id === 4) return 'cactus'
  if (id === 8) return 'lilac'
  return tint < 0.46 ? 'pine' : 'spruce'
}

export function forest(material) {
  const groups = new Map()
  return {
    plant(x, y, z, size, id, tint, kind = species(id, y, tint)) {
      if (!groups.has(kind)) groups.set(kind, [])
      // Keep the smaller species in proportion to the neighbouring homes.
      if (kind === 'cactus') size *= 0.34
      if (kind === 'palm' || kind === 'cypress') size *= 0.68
      groups.get(kind).push({ x, y, z, size, tint })
    },
    addTo(group, cleared) {
      const pose = new T.Object3D(),
        color = new T.Color()
      for (const [kind, plants] of groups) {
        const trees = plants.filter(({ x, z }) => !cleared(x, z))
        if (!trees.length) continue
        const mesh = new T.InstancedMesh(tree(kind), material, trees.length)
        mesh.layers.enable(sceneryLayer)
        trees.forEach(({ x, y, z, size, tint }, i) => {
          pose.position.set(x, y, z)
          const spread =
            kind === 'pine' ? 1.05 + 0.12 * Math.sin(z) : kind === 'spruce' ? 0.9 + 0.14 * Math.cos(x) : 1
          pose.scale.set(size * spread, size * (0.9 + 0.22 * tint), size * spread)
          pose.rotation.y = x * 3.1
          pose.updateMatrix()
          mesh.setMatrixAt(i, pose.matrix)
          mesh.setColorAt(i, color.setRGB(0.78 + tint * 0.38, 0.83 + tint * 0.32, 1.1 - tint * 0.32))
        })
        group.add(mesh)
      }
    },
  }
}

export function canopyMaterial(ground) {
  const treeMaterial = ground.clone()
  treeMaterial.flatShading = false
  treeMaterial.defines = { TREE_CROWN: 1 }
  treeMaterial.onBeforeCompile = (shader) => {
    ground.onBeforeCompile(shader)
    vegetationShader(shader, sunlight)
    Object.assign(shader.uniforms, { brushMap, firMap })
    const varying = 'varying vec4 crownDir; varying vec3 leaf, lobeNormal;\n'
    shader.vertexShader =
      'attribute vec3 lobe; ' +
      varying +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
    bool tier=lobe.y>1.5;
    vec3 local=tier?vec3(normal.x,0.,normal.z):lobe;
    mat3 yaw=mat3(normalize(instanceMatrix[0].xyz),vec3(0.,1.,0.),normalize(instanceMatrix[2].xyz));
    crownDir=vec4(mat3(modelViewMatrix)*yaw*local,lobe.y);
    leaf=position+instanceColor;
    lobeNormal=lobe;
    if(tier){
      leaf=vec3(lobe.x+(3.-lobe.y)*(instanceColor.r*4.+position.y),lobe.z,position.y);
      transformed.xz*=1.16;
    }else if(lobe.y < -1.5) leaf=lobe;
    else transformed+=lobe*.065;`,
      )
    shader.fragmentShader =
      'uniform sampler2D brushMap, firMap; ' +
      varying +
      shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
    if(crownDir.w>1.5){
      vec3 up=viewMatrix[1].xyz;
      vec3 right=cross(up,normalize(vViewPosition));
      float across=length(right);
      right/=max(across,.001);
      float sideView=smoothstep(.43,.95,across);
      float h=crownDir.w-2.;
      float radius=max(.001,1.-h);
      vec4 spray=texture2D(firMap,vec2(leaf.x/radius,.01+.97*h));
      float x=dot(crownDir.xyz,right)/radius;
      float edge=.64+.26*spray.g+.048*sin(h*15.);
      if(abs(x)>mix(1.,edge,sideView) || spray.a<.5) discard;
      x=clamp(x/edge,-1.,1.);
      vec3 roundSide=x*right+sqrt(1.-x*x)*cross(right,up);
      vec3 bough=normalize(roundSide+up*(.54+1.4*h-.75*spray.g));
      normal=normalize(mix(normal,bough,sideView)+right*(spray.b-.5)*.44);
      float light=smoothstep(.19,.94,spray.r);
      float tip=smoothstep(.72,.96,spray.r);
      light*=.82+.28*smoothstep(.0,.38,h);
      diffuseColor.rgb*=mix(vec3(.32,.47,.65),vec3(1.68,1.47,1.08),light);
      diffuseColor.rgb+=vec3(.088,.13,.024)*light*light+vec3(.125,.115,.019)*tip;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.67,.85,.99)*(.8+.22*light),leaf.y*smoothstep(.45,.73,spray.r+.13*leaf.z));
    }else if(crownDir.w < -1.5){
      float rib=abs(leaf.z);
      float comb=fract(leaf.x*19.-rib*1.37);
      float width=min(leaf.x*2.5,(1.-leaf.x)*1.667);
      if(rib>width*(.68+1.45*comb)) discard;
      diffuseColor.rgb*=.69+.51*comb+.45*leaf.x+.45*(1.-smoothstep(.01,.06,rib));
    }else if(dot(crownDir.xyz,crownDir.xyz)>.1){
      vec3 eye=normalize(vViewPosition);
      float facing=dot(crownDir.xyz,eye);
      // Blend the three local projections to avoid stretching at the rim.
      vec3 w=abs(normalize(lobeNormal));
      w*=w;
      vec4 leaves=texture2D(brushMap,leaf.zy*.86)*w.x+
                  texture2D(brushMap,leaf.xz*.86)*w.y+
                  texture2D(brushMap,leaf.xy*.86)*w.z;
      vec3 disk=(crownDir.xyz-facing*eye)/(.725+.11*leaves.a);
      float r2=dot(disk,disk);
      if(r2>=1. || facing<0.) discard;
      normal=normalize(disk+eye*sqrt(1.-r2)+viewMatrix[1].xyz*(leaves.a-.5)*.68);
      float light=smoothstep(.15,.91,leaves.a*.73+leaves.r*.27);
      diffuseColor.rgb*=mix(vec3(.34,.52,.69),vec3(1.5,1.36,1.1),light);
      diffuseColor.rgb+=vec3(.13,.11,.012)*light*light;
    }else{
      vec4 grain=texture2D(brushMap,vec2(leaf.x+leaf.z,leaf.y)*vec2(3.,.47));
      diffuseColor.rgb*=.63+.69*grain.r+.19*grain.b;
    }`,
      )
  }
  return treeMaterial
}
