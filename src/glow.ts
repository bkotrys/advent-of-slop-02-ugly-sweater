import * as THREE from 'three';

/**
 * A colour for something that gives off light: a bulb, an LED, a star.
 * The picture puts a halo on anything brighter than a lit surface. Brightness is judged by eye, and red and blue
 * count for little there, so they are pushed harder than white to get the same halo.
 */
export function glow(colour: THREE.ColorRepresentation, level = 4.6): THREE.Color {
  const c = new THREE.Color(colour);
  const luma = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  return c.multiplyScalar(Math.min(3.5, 1 / Math.max(luma, 0.05)) * level);
}
