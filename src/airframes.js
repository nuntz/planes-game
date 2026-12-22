// Dimensions in model space, keyed by aircraft so a repaint or a change
// in unlock order never changes the geometry. Sweep is measured at mid-chord.
// Half span, root and outer chord, sweep, rise, wing outline, fin, body length scale.
// prettier-ignore
export const airframes = {
  Firefly:        [5.85, 2.4,  1.02, 0.31,  0.32, 'ellipse',  'sprint', 1],
  Skipper:        [5.25, 2.15, 1.65, -0.28, 0.21, 'round',    'round',  0.92],
  Mako:           [5.55, 2.65, 0.85, 1.12,  0.16, 'blade',    'shark',  1.08],
  Odyssey:        [6.2,  2.2,  1.28, 0.54,  0.72, 'crank',    'square', 1.12],
  Condor:         [6.65, 2.58, 1.16, 0.06,  0.48, 'gull',     'round',  1.05],
  Aurora:         [5.98, 2.48, 0.96, 0.62,  0.24, 'flare',    'raked',  0.96],

  Sunbeam:        [5.05, 1.6,  1.42, 0.08,  0.18, 'round',    'round',  1],
  Volt:           [4.68, 2.12, 1.22, 0.78,  0.35, 'crank',    'raked',  0.94],
  Wren:           [4.48, 2.04, 1.18, -0.55, 0.43, 'ellipse',  'sprint', 0.93],
  Rocket:         [5.18, 2.24, 0.91, 1.06,  0.16, 'blade',    'shark',  1.09],
  Typhoon:        [5.45, 2.11, 1.67, 0.22,  0.46, 'clip',     'square', 1.05],

  Bluebird:       [6.45, 2.64, 1.28, 0.33,  0.54, 'ellipse',  'round',  1.2],
  Arrow:          [6.15, 2.58, 0.84, 1.42,  0.28, 'blade',    'raked',  1.14],
  Corsair:        [6.33, 2.56, 1.32, 0.38,  0.53, 'inverted', 'shark',  1.12],
  Skua:           [5.82, 2.47, 1.47, -0.34, 0.16, 'clip',     'square', 0.91],
  Arrowhead:      [6.68, 3.01, 0.74, 1.65,  0.67, 'crank',    'sprint', 1.02],

  Marlin:         [5.38, 6.13, 0.78, 2.56,  0.29, 'blade',    'shark',  1.11],
  Merlin:         [4.92, 5.34, 1.62, 1.73,  0.68, 'clip',     'square', 0.91],
  Kestrel:        [5.61, 5.65, 1.2,  1.87,  0.23, 'crank',    'raked',  1],
  Albatross:      [6.34, 5.18, 0.65, 2.92,  0.83, 'gull',     'sprint', 1.17],
  Halo:           [5.74, 5.8,  1.33, 2.33,  0.11, 'flare',    'round',  0.97],

  Comet:          [9.1,  1.24, 0.4,  0.36,  0.52, 'flare',    'raked',  1.24],
  Tiger:          [7.38, 1.86, 0.69, -0.68, 0.29, 'clip',     'square', 1.11],
  Sirocco:        [7.92, 1.72, 0.42, 1.28,  0.83, 'blade',    'shark',  1.31],
  Hawk:           [8.6,  1.5,  0.56, 0.12,  0.62, 'gull',     'round',  1.17],
  Zenith:         [7.98, 1.36, 0.52, -0.15, 1.02, 'crank',    'sprint', 1.28],

  Bumblebee:      [4.63, 2.36, 1.22, 0.24,  0.02, 'clip',     'round',  0.83],
  Swift:          [5.14, 2.49, 0.89, 0.68,  0.02, 'blade',    'shark',  1.03],
  Finch:          [5.12, 2.23, 1.42, -0.45, 0.28, 'clip',     'swept',  1.04],
  Nautilus:       [5.34, 2.38, 1.32, 0.05,  0.46, 'inverted', 'raked',  0.96],
  Goldfinch:      [4.92, 2.31, 1.11, 0.23,  0.23, 'flare',    'sprint', 0.92],

  Nimbus:         [6.85, 2.2,  1.16, 0.14,  0.3,  'round',    'raked',  1.32],
  Echo:           [5.64, 2.3,  1.72, -0.18, 0.31, 'clip',     'square', 0.94],
  Stardust:       [6.31, 2.41, 1.26, 0.46,  0.65, 'ellipse',  'sprint', 1.12],
  Skylark:        [6.56, 2.16, 1.03, 0.81,  0.36, 'flare',    'raked',  1.04],
  Mango:          [5.49, 2.62, 1.61, 0.28,  0.28, 'round',    'round',  0.89],

  Gull:           [7.28, 3.22, 1.08, 2.41,  0.78, 'crank',    'raked',  1.4],
  Ripple:         [7.63, 3.02, 0.84, 2.2,   0.6,  'liner',    'sprint', 1.29],
  Moth:           [6.34, 2.72, 1.55, 0.78,  0.38, 'round',    'swept',  1.16],
  Dart:           [6.86, 3.78, 0.82, 3.12,  0.55, 'blade',    'shark',  1.53],
  Lagoon:         [7.71, 3.16, 1.27, 1.5,   0.57, 'clip',     'square', 1.46],

  Cyclone:        [5.42, 3.23, 1.04, 2.47,  0.42, 'crank',    'raked',  1.01],
  Kiwi:           [4.67, 2.82, 1.52, 1.21,  0.56, 'round',    'round',  0.86],
  Raven:          [5.78, 3.34, 0.82, 2.89,  0.12, 'blade',    'shark',  1.13],
  Kite:           [5.27, 3.04, 1.08, -0.98, 0.59, 'clip',     'sprint', 0.95],
  Barracuda:      [6.4,  2.83, 0.76, 1.85,  0.71, 'gull',     'square', 1.08],
  Sundog:         [5.93, 4.28, 0.88, 2.49,  0.29, 'flare',    'shark',  1.18],

  Orion:          [5.89, 2.2,  1.86, 0.22,  0.16, 'clip',     'square', 1],
  Magpie:         [5.46, 2.24, 1.38, 0.07,  0.34, 'ellipse',  'round',  0.94],
  Nova:           [6.36, 2.4,  1.25, 0.66,  0.41, 'flare',    'raked',  1.11],
  Blitz:          [5.65, 2.52, 1.14, 0.98,  0.14, 'crank',    'shark',  1.06],
  Rusty:          [6.14, 2.16, 1.92, -0.12, 0.21, 'round',    'round',  1.03],

  Peregrine:      [6.42, 5.12, 1.04, 2.62,  0.42, 'crank',    'shark',  0.79],
  Phoenix:        [6.08, 4.68, 1.47, 2.09,  0.13, 'flare',    'raked',  0.88],
  Nomad:          [7.06, 4.23, 1.36, 1.41,  0.69, 'gull',     'square', 0.77],
  Alba:           [6.75, 4.97, 0.89, 2.32,  0.05, 'inverted', 'round',  0.83],
  Stratus:        [6.62, 5.4,  1.67, 1.82,  0.28, 'clip',     'sprint', 0.73],

  Nightjar:       [6.12, 2.73, 1.21, 0.72,  0.26, 'crank',    'sprint', 1],
  Tempest:        [5.83, 2.56, 1.35, 0.12,  0.48, 'inverted', 'shark',  1.12],
  Cloudhopper:    [6.38, 2.42, 1.58, -0.16, 0.45, 'round',    'round',  0.93],
  Atlas:          [6.88, 2.81, 1.52, 0.26,  0.34, 'clip',     'square', 1.18],
  Frostbite:      [6.48, 2.65, 0.92, 1.38,  0.63, 'blade',    'raked',  1.06],

  Starling:       [4.67, 1.52, 1.36, 0.06,  0.16, 'round',    'round',  0.9],
  Zephyr:         [5.19, 1.95, 1.08, 0.56,  0.4,  'ellipse',  'sprint', 1],
  Dash:           [4.43, 2.06, 1.12, 0.91,  0.08, 'blade',    'raked',  0.93],
  Osprey:         [5.33, 2.12, 1.42, -0.19, 0.26, 'crank',    'shark',  1.08],
  Yeti:           [4.97, 2.08, 1.86, 0.08,  0.21, 'clip',     'square', 0.97],
}

// An elbow at the flap/aileron break keeps both hinge lines straight.
// Offset in sweep, rise and chord there, then sweep, rise and remaining
// chord at the very tip, beyond the moving surfaces.
export const outlines = {
  ellipse: [0, 0, 0.44, 0, 0, 0.19],
  round: [0, 0, 0.14, 0, 0, 0.37],
  clip: [0, 0, 0, 0, 0, 0.95],
  blade: [0.04, 0, 0, 0.46, 0.08, 0.28],
  flare: [-0.26, -0.1, 0.08, 0.39, 0.66, 0.48],
  crank: [0.49, -0.12, -0.3, 0.08, 0.12, 0.76],
  gull: [-0.22, 0.56, 0.24, 0.16, 0.06, 0.46],
  inverted: [0.07, -0.42, 0.18, 0, 0, 0.53],
  liner: [0.2, -0.05, -0.12, 0.14, 0.05, 0.62],
}
