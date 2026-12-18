export function makeMaterials(T, renderer) {
  function material(color,roughness=.42,metalness=0) {
    return new T.MeshStandardMaterial({color,roughness,metalness});
  }
  function artwork(width,height,paint) {
    const surface = document.createElement('canvas');
    surface.width = width;
    surface.height = height;
    paint(surface.getContext('2d'));
    const texture = new T.CanvasTexture(surface);
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = Math.min(8,renderer.capabilities.getMaxAnisotropy());
    return texture;
  }
  const metalGrain = artwork(512,512,context => {
    const pixels = context.createImageData(512,512);
    let seed = 351;
    for (let index = 0; index < pixels.data.length; index += 4) {
      seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
      const grain = (seed >>> 24) / 255;
      const value = Math.round(187 + grain * 68);
      pixels.data[index] = value;
      pixels.data[index+1] = value;
      pixels.data[index+2] = value;
      pixels.data[index+3] = 255;
    }
    context.putImageData(pixels,0,0);
  });
  metalGrain.colorSpace = T.NoColorSpace;
  function silver(color,roughness,metalness,bumpScale) {
    const surface = material(color,roughness,metalness);
    surface.bumpMap = metalGrain;
    surface.bumpScale = bumpScale;
    surface.roughnessMap = metalGrain;
    return surface;
  }
  return {material, artwork, silver};
}
