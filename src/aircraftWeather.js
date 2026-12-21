import * as T from 'three'
import { sunlight } from './lighting.js'
import { height, random } from './world.js'
import { puffGLSL } from './vapor.js'

const smooth = T.MathUtils.smoothstep

export function condensation() {
  const cone = new T.Mesh(
    new T.ConeGeometry(1, 1, 64, 1, true).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      uniforms: { ...sunlight, pulse: { value: 0 } },
      vertexShader: `
        varying vec2 disk;
        void main(){
          disk=uv;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        uniform vec3 skyPearl;
        uniform float pulse, time;
        varying vec2 disk;
        void main(){
          float a=disk.x*6.283185;
          float ripple=.037*sin(a*9.+time*7.)+.019*cos(a*17.-time*8.);
          float r=1.-disk.y+ripple;
          float body=smoothstep(.13,.49,r)*(1.-smoothstep(.57,.97,r));
          float rim=exp2(-170.*(r-.7)*(r-.7));
          gl_FragColor=vec4(skyPearl*.61+vec3(.51,.59,.66),pulse*(.38*body+.32*rim));
        }`,
    }),
  )
  return (player, s, sky, enabled) => {
    const age = s.time - s.condensedAt
    cone.visible =
      enabled && player.visible && player.userData.propulsion === 'jet' && s.boost && age >= 0 && age < 0.86
    if (!cone.visible) return
    const pulse = smooth(age, 0, 0.14) * (1 - smooth(age, 0.23, 0.86))
    const radius = (3.1 + 2.5 * Math.max(sky.mist, sky.rain)) * (0.52 + 0.48 * pulse)
    cone.scale.set(radius, radius, 3.7)
    // Track the body through every sub-frame of a long exposure.
    if (cone.parent !== player) player.add(cone)
    cone.position.set(0, 0, 0.6 + age * 3.8)
    cone.material.uniforms.pulse.value = pulse
  }
}

export function propWash(scene) {
  const seeds = [],
    rng = random(519)
  for (let i = 0; i < 210; i++) seeds.push(rng(), rng(), rng())
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(seeds, 3))
  const spray = new T.Points(
    g,
    new T.ShaderMaterial({
      uniforms: sunlight,
      transparent: true,
      depthWrite: false,
      vertexShader: `
      uniform float time;
      uniform vec3 planeCenter, wash;
      varying float fade;
      void main(){
        float age=fract(position.x+time*2.35);
        vec2 crosswind=vec2(-wash.y,wash.x);
        float side=sign(position.y-.5)*(2.1+age*5.+position.z*2.);
        vec2 p=planeCenter.xz+wash.xy*(-4.+age*23.)+crosswind*side;
        float h=age*(1.-age)*12.*position.z;
        vec4 eye=viewMatrix*vec4(p.x,h+.18,p.y,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(310./max(1.,-eye.z),1.,32.);
        fade=wash.z*sin(age*3.14159)*.6;
      }`,
      fragmentShader: `
      varying float fade;
      uniform vec3 skyPearl;
      ${puffGLSL}
      void main(){
        gl_FragColor=vec4(skyPearl,fade*puff(gl_PointCoord*2.-1.));
      }`,
    }),
  )
  spray.frustumCulled = false
  scene.add(spray)
  return (player, s, motion) => {
    const { x, y, z } = player.position
    const low =
      player.visible &&
      player.userData.propulsion === 'prop' &&
      !s.afloat &&
      !s.parked &&
      y < 18 &&
      height(x, z) < 0
    const strength = low ? (1 - smooth(y, 4, 18)) * smooth(s.speed, 22, 56) : 0
    sunlight.wash.value.set(Math.sin(player.rotation.y), Math.cos(player.rotation.y), strength)
    spray.visible = motion && strength > 0.01
  }
}
