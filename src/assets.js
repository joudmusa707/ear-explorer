import { AssetType, defineAssets } from '@iwsdk/core';

// Files in /public, with the site's base path in front (needed on GitHub Pages)
export const publicAssetUrl = (filePath) =>
  `${import.meta.env.BASE_URL}${filePath.replace(/^\/+/u, '')}`;

export default defineAssets({
  'inner-ear': {
    url: publicAssetUrl('gltf/inner-ear.glb'),
    type: AssetType.GLTF,
    name: 'Inner Ear',
  },
  'controls-panel': {
    url: publicAssetUrl('ui/controls.uikitml'),
    type: AssetType.UIKitML,
    name: 'Controls Panel',
  },
});
