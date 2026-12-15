// BR2-only preview color correction. Keep the numbered snapshot immutable.
import { composeBr2World as compose } from './br2-lod-test/br2-world.js?stock';
export { applyBr2Splat } from './br2-lod-test/br2-world.js?stock';

export function composeBr2World() {
  const result = compose();
  const water = result.visual.getObjectByName('water');
  if (water?.material?.emissive) water.material.emissive.setHex(0x195c76);
  return result;
}
