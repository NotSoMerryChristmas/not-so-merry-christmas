/** Generic artwork only: no world layout, landmark IDs or gameplay metadata. */
export const sources = {
  wallHorizontal: new URL(
    '../assets/issue73/walls/wall-horizontal-64.png',
    import.meta.url,
  ).href,
  wallVertical: new URL(
    '../assets/issue73/walls/wall-vertical-64.png',
    import.meta.url,
  ).href,
  wallCorner: new URL(
    '../assets/issue73/walls/wall-corner-64.png',
    import.meta.url,
  ).href,
  wallT: new URL('../assets/issue73/walls/wall-t-64.png', import.meta.url).href,
  wallCross: new URL(
    '../assets/issue73/walls/wall-cross-64.png',
    import.meta.url,
  ).href,
  wallEnd: new URL('../assets/issue73/walls/wall-end-64.png', import.meta.url)
    .href,
  thief: new URL(
    '../assets/issue42/thief/thief-bidirectional-64.png',
    import.meta.url,
  ).href,
  bell: new URL('../assets/issue42/decor/bell-64.png', import.meta.url).href,
  candy: new URL('../assets/issue42/decor/candy-64.png', import.meta.url).href,
  control: new URL('../assets/issue42/decor/control-64.png', import.meta.url)
    .href,
  lamp: new URL('../assets/issue42/decor/lamp-64.png', import.meta.url).href,
  sign: new URL('../assets/issue42/decor/sign-64.png', import.meta.url).href,
  vent: new URL('../assets/issue42/decor/vent-64.png', import.meta.url).href,
  wreath: new URL('../assets/issue42/decor/wreath-64.png', import.meta.url)
    .href,
  wall: new URL(
    '../assets/issue42/environment/wall-panel-64.png',
    import.meta.url,
  ).href,
  floor: new URL(
    '../assets/issue42/environment/floor-metal-1-64.png',
    import.meta.url,
  ).href,
  open: new URL('../assets/issue42/gates/gate-open-64.png', import.meta.url)
    .href,
  locked: new URL('../assets/issue42/gates/gate-locked-64.png', import.meta.url)
    .href,
  neutral: new URL(
    '../assets/issue42/gates/gate-neutral-64.png',
    import.meta.url,
  ).href,
  active: new URL('../assets/issue42/traps/trap-active-32.png', import.meta.url)
    .href,
  disabled: new URL(
    '../assets/issue42/traps/trap-disabled-32.png',
    import.meta.url,
  ).href,
  occupiedActive: new URL(
    '../assets/issue42/traps/trap-occupied-active-32.png',
    import.meta.url,
  ).href,
  occupiedDisabled: new URL(
    '../assets/issue42/traps/trap-occupied-disabled-32.png',
    import.meta.url,
  ).href,
  gift: new URL('../assets/issue42/gift/golden-gift-64.png', import.meta.url)
    .href,
};
export type TextureName = keyof typeof sources;
export type Textures = Readonly<Record<TextureName, HTMLImageElement>>;
/** Instance-local loading; cancellation removes every callback and releases image references. */
export function loadTextures(
  ready: (textures: Textures) => void,
  failed: () => void,
) {
  let live = true,
    remaining = Object.keys(sources).length;
  const images: Partial<Record<TextureName, HTMLImageElement>> = {};
  function cancel() {
    live = false;
    for (const name of Object.keys(images) as TextureName[]) {
      const image = images[name]!;
      image.onload = null;
      image.onerror = null;
      delete images[name];
    }
  }
  for (const name of Object.keys(sources) as TextureName[]) {
    const image = new Image();
    images[name] = image;
    image.onload = () => {
      if (!live) return;
      const expected =
        name === 'thief'
          ? [192, 128]
          : [
                'active',
                'disabled',
                'occupiedActive',
                'occupiedDisabled',
              ].includes(name)
            ? [32, 32]
            : [64, 64];
      if (
        image.naturalWidth !== expected[0] ||
        image.naturalHeight !== expected[1]
      ) {
        cancel();
        failed();
        return;
      }
      if (--remaining === 0) {
        const loaded = { ...images } as Textures;
        cancel();
        ready(loaded);
      }
    };
    image.onerror = () => {
      if (live) {
        cancel();
        failed();
      }
    };
    image.src = sources[name];
  }
  return cancel;
}
