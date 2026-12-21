import * as T from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { paintGeometry } from './planes.js'
import { sceneryLayer, sunlight } from './lighting.js'
import { vegetationShader } from './vegetation.js'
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
    const { position, normal } = shape.attributes
    // Store the normalised radial vector and the height of this tier.
    // A vertical offset of two separates cones from unit-sphere lobes.
    const tier = position.clone()
    for (let i = 0; i < position.count; i++) {
      tier.setXYZ(i, position.getX(i) / r, position.getY(i) > 0 ? 3 : 2, position.getZ(i) / r)
      if (position.getY(i) > 0) normal.setXYZ(i, 0, 1, 0)
      else normal.setY(i, 0.08)
    }
    shape.setAttribute('lobe', tier)
    part(shape.translate(0, (bottom + top) * 0.5, 0), c)
  }
  const palm = kind === 'palm'
  const trunk = new T.CylinderGeometry(0.015, 0.029, palm ? 1.38 : 0.97, 4, 1, true)
  trunk.translate(0, palm ? 0.16 : -0.21, 0)
  if (palm) trunk.rotateZ(-0.13)
  if (kind !== 'cactus' && kind !== 'vines') part(trunk, 0x8f5638)
  if (palm) {
    for (let i = 0; i < 8; i++) {
      const angle = (i * TAU) / 8,
        top = i % 2 ? 1 : 1.16
      const root = [0, 0.82, 0],
        tip = [0.56, top - 0.34, 0],
        left = [0.23, top, -0.1],
        right = [0.23, top, 0.1]
      const leaf = new T.BufferGeometry()
      leaf.setAttribute('position', new T.Float32BufferAttribute([...root, ...left, ...right, ...tip], 3))
      leaf.setIndex([0, 2, 1, 2, 3, 1])
      // The frond rises from the trunk and turns down at its tip.
      leaf.setAttribute(
        'normal',
        new T.Float32BufferAttribute([-0.68, 0.73, 0, 0, 0.98, -0.2, 0, 0.98, 0.2, 0.72, 0.69, 0], 3),
      )
      leaf.rotateY(angle).translate(0.11, 0, 0)
      part(leaf, i % 2 ? 0x1b9166 : 0x8aca43)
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
    for (const [x, y, c] of [
      [0, 0.81, 0x69bf38],
      [-0.23, 0.58, 0x169361],
      [0.22, 0.51, 0x277b48],
    ]) {
      part(lobe().scale(0.39, 0.32, 0.38).translate(x, y, 0), c)
    }
  } else {
    const [base, crown] = {
      snow: [0x366682, 0xc1ebff],
      lilac: [0x494783, 0xce86d3],
      pine: [0x0f755e, 0x26ac67],
      spruce: [0x135a59, 0x208778],
    }[kind]
    cone(0.11, 0.69, 0.31, base)
    cone(0.35, 0.88, 0.25, kind === 'snow' ? 0x5492ae : crown)
    cone(0.56, 1, 0.18, kind === 'snow' ? crown : new T.Color(crown).lerp(new T.Color(0xefff89), 0.09))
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
          pose.scale.set(size, size * (0.9 + 0.22 * tint), size)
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
    // Project each leaf clump's unit sphere into view space. The original
    // shell bounds the shading work and remains the collision primitive.
    shader.vertexShader =
      'attribute vec3 lobe; varying vec4 crownDir;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
    bool tier=lobe.y>1.5;
    vec3 local=tier?vec3(lobe.x,0.,lobe.z):lobe;
    mat3 yaw=mat3(normalize(instanceMatrix[0].xyz),vec3(0.,1.,0.),normalize(instanceMatrix[2].xyz));
    crownDir=vec4(mat3(modelViewMatrix)*yaw*local,tier?lobe.y:0.);
    if(tier) transformed.xz*=1.12;
    else transformed+=lobe*.056;`,
      )
    shader.fragmentShader =
      'varying vec4 crownDir;\n' +
      shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
    if(crownDir.w>1.5){
      // Curve the hem of each tier and round its lit side. Looking down
      // into the crown, ease back to the cone's own smooth normal.
      vec3 up=viewMatrix[1].xyz;
      vec3 right=cross(up,normalize(vViewPosition));
      float across=length(right);
      right/=max(across,.001);
      float sideView=smoothstep(.43,.95,across);
      float h=crownDir.w-2.;
      float x=dot(crownDir.xyz,right)/max(.001,1.-h);
      if(abs(x)>1.-.19*sideView || h<.18*x*x*sideView) discard;
      x=clamp(x/.81,-1.,1.);
      vec3 roundSide=x*right+sqrt(1.-x*x)*cross(right,up);
      vec3 bough=normalize(roundSide+up*(.05+1.45*h));
      normal=normalize(mix(normal,bough,sideView));
    }else if(dot(crownDir.xyz,crownDir.xyz)>.1){
      vec3 eye=normalize(vViewPosition);
      float facing=dot(crownDir.xyz,eye);
      vec3 disk=(crownDir.xyz-facing*eye)/.788;
      float r2=dot(disk,disk);
      if(r2>=1. || facing<0.) discard;
      normal=disk+eye*sqrt(1.-r2);
    }`,
      )
  }
  return treeMaterial
}
