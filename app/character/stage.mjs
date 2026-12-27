// Same canvas as Live2D, including the desktop, camera and small window.
export async function showPack(her, id, expressions, { Assets, Container, Sprite }) {
  const base = '/avatars/' + id.split('/')[0] + '/';
  const textures = new Map();
  const clear = () => { for (const key of textures.keys()) Assets.unload(base + key + '.png').catch(() => {}); };
  try {
    for (const key of ['neutral', ...expressions.filter(x => x !== 'neutral')]) {
      try { textures.set(key, await Assets.load(base + key + '.png')); }
      catch (e) { if (key === 'neutral') throw e; }
    }
  } catch (e) { clear(); throw e; }
  her.clearModel();
  const neutral = textures.get('neutral'), w = neutral.width, h = neutral.height;
  const body = new Container(), image = new Sprite(neutral);
  image.anchor.set(.5, 1);
  image.position.set(w / 2, h);
  body.addChild(image);
  her.faces = {
    clear,
    set(look) {
      const texture = textures.get(look) || neutral;
      image.texture = texture;
      image.scale.set(Math.min(w / texture.width, h / texture.height));
    }
  };
  her.id = id;
  her.m = body;
  her.box = { x: 0, y: 0, w, h };
  her.whole_ = { ...her.box, head: .25, low: .06 };
  her.pins = {};
  her.ids = new Map();
  her.exps = [];
  her.hat = false;
  her.known = true;
  her.front = new Container();
  her.app.stage.addChild(body, her.front);
  try { her.view = JSON.parse(localStorage['view2:' + id]); } catch { her.view = { z: 1, x: 0, y: 0 }; }
  her.fit();
  her.set(her.look, true);
  return body;
}
