// Draggable 3D Minecraft player model (CSS 3D, no libraries).
// Drag = rotate, mouse wheel = zoom, double-click = reset. Supports 64x64, legacy 64x32 and HD skins, slim/classic arms, overlay layers and capes.
const SK3 = (() => {
  const S = 8;                                   // screen pixels per skin pixel
  const view = { rx: -8, ry: -30, zoom: 1 };     // kept between redraws so the pose doesn't jump
  let live = null;                               // { apply(snap) } of the currently mounted viewer
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  // Put any skin on a 64x64 grid. Legacy 64x32 skins get their left arm/leg mirrored from the right ones.
  function normalize(img) {
    const k = img.width / 64, legacy = img.height * 2 === img.width, c = mk(64 * k, 64 * k), x = c.getContext('2d');
    x.imageSmoothingEnabled = false; x.drawImage(img, 0, 0);
    if (legacy) {
      const flip = (sx, sy, w, h, dx, dy) => { x.save(); x.translate((dx + w) * k, dy * k); x.scale(-1, 1); x.drawImage(img, sx * k, sy * k, w * k, h * k, 0, 0, w * k, h * k); x.restore(); };
      const mirror = (ox, oy, nx, ny) => {          // 4x12x4 limb
        flip(ox + 4, oy, 4, 4, nx + 4, ny); flip(ox + 8, oy, 4, 4, nx + 8, ny);
        flip(ox, oy + 4, 4, 12, nx + 8, ny + 4); flip(ox + 4, oy + 4, 4, 12, nx + 4, ny + 4);
        flip(ox + 8, oy + 4, 4, 12, nx, ny + 4); flip(ox + 12, oy + 4, 4, 12, nx + 12, ny + 4);
      };
      mirror(40, 16, 32, 48); mirror(0, 16, 16, 48);
    }
    return { tex: c, k, legacy };
  }

  // One face of a box: a canvas cut out of the texture, placed in 3D
  function face(tex, k, sx, sy, tw, th, dw, dh, t) {
    // Blow each face up with hard-edged pixels (about 16 canvas pixels per skin pixel). A tiny 8x8 canvas that the browser stretches
    // while it is tilted in 3D gets smoothed into a smear; a big one only blurs a sliver at the edge of each block.
    const up = Math.max(1, Math.round(16 / k)), c = mk(Math.max(1, Math.round(tw * k)) * up, Math.max(1, Math.round(th * k)) * up), g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(tex, sx * k, sy * k, tw * k, th * k, 0, 0, c.width, c.height);
    c.className = 'sf'; c.style.width = dw * S + 'px'; c.style.height = dh * S + 'px';
    c.style.left = -dw * S / 2 + 'px'; c.style.top = -dh * S / 2 + 'px'; c.style.transform = t; return c;
  }
  // A Minecraft box (w x h x d) whose texture starts at [u, v]; g = how much bigger to draw it (overlay layers)
  function box(tex, k, u, v, w, h, d, g, pos) {
    const el = document.createElement('div'); el.className = 'p3';
    el.style.transform = `translate3d(${pos[0] * S}px,${pos[1] * S}px,${pos[2] * S}px)`;
    const W = w + 2 * g, H = h + 2 * g, D = d + 2 * g, F = (sx, sy, tw, th, dw, dh, t) => el.appendChild(face(tex, k, sx, sy, tw, th, dw, dh, t));
    F(u + d, v + d, w, h, W, H, `translateZ(${D * S / 2}px)`);                       // front
    F(u + 2 * d + w, v + d, w, h, W, H, `rotateY(180deg) translateZ(${D * S / 2}px)`); // back
    F(u, v + d, d, h, D, H, `rotateY(-90deg) translateZ(${W * S / 2}px)`);           // character's right
    F(u + d + w, v + d, d, h, D, H, `rotateY(90deg) translateZ(${W * S / 2}px)`);    // character's left
    F(u + d, v, w, d, W, D, `rotateX(90deg) translateZ(${H * S / 2}px)`);            // top
    F(u + d + w, v, w, d, W, D, `rotateX(-90deg) translateZ(${H * S / 2}px)`);       // bottom
    return el;
  }

  function build(img, { slim, cape }) {
    const { tex, k, legacy } = normalize(img), aw = slim ? 3 : 4, root = document.createElement('div'); root.className = 'p3';
    const add = (u, v, w, h, d, g, pos) => root.appendChild(box(tex, k, u, v, w, h, d, g, pos));
    const ax = 4 + aw / 2;                          // y = 0 is the middle of the player
    add(0, 0, 8, 8, 8, 0, [0, -12, 0]);             // head
    add(16, 16, 8, 12, 4, 0, [0, -2, 0]);           // body
    add(40, 16, aw, 12, 4, 0, [-ax, -2, 0]);        // right arm
    add(32, 48, aw, 12, 4, 0, [ax, -2, 0]);         // left arm
    add(0, 16, 4, 12, 4, 0, [-2, 10, 0]);           // right leg
    add(16, 48, 4, 12, 4, 0, [2, 10, 0]);           // left leg
    add(32, 0, 8, 8, 8, .5, [0, -12, 0]);           // hat
    if (!legacy) {                                  // second skin layer
      add(16, 32, 8, 12, 4, .5, [0, -2, 0]); add(40, 32, aw, 12, 4, .5, [-ax, -2, 0]); add(48, 48, aw, 12, 4, .5, [ax, -2, 0]);
      add(0, 32, 4, 12, 4, .5, [-2, 10, 0]); add(0, 48, 4, 12, 4, .5, [2, 10, 0]);
    }
    if (cape) {
      const ck = cape.height * 2 === cape.width ? cape.width / 64 : cape.width * 22 === cape.height * 46 ? cape.width / 46 : cape.width / 22;
      const holder = document.createElement('div'); holder.className = 'p3';
      holder.style.transform = `translate3d(0,0,${-2.6 * S}px) rotateY(180deg)`;      // outside of the cape faces backwards
      holder.appendChild(box(cape, ck, 0, 0, 10, 16, 1, 0, [0, 0, 0])); root.appendChild(holder);
    }
    return root;
  }

  // Plain Steve-like skin for accounts that have none yet
  function defaultSkin() {
    const c = mk(64, 64), x = c.getContext('2d'), r = (col, a, b, w, h) => { x.fillStyle = col; x.fillRect(a, b, w, h); };
    r('#b98a6a', 0, 0, 32, 16); r('#4a3220', 8, 0, 8, 8); r('#4a3220', 0, 8, 32, 3); r('#4a3220', 24, 8, 8, 8); r('#4a3220', 8, 8, 8, 1);
    r('#fff', 9, 12, 2, 1); r('#fff', 13, 12, 2, 1); r('#5b4cc4', 10, 12, 1, 1); r('#5b4cc4', 13, 12, 1, 1); r('#7a4a3a', 10, 14, 4, 1);
    r('#2aa6a6', 16, 16, 24, 16);
    for (const [ax, ay] of [[40, 16], [32, 48]]) { r('#b98a6a', ax, ay, 16, 16); r('#2aa6a6', ax, ay, 16, 8); r('#2aa6a6', ax + 4, ay, 8, 4); }
    for (const [lx, ly] of [[0, 16], [16, 48]]) { r('#3b3fb0', lx, ly, 16, 16); r('#6b6b7a', lx, ly + 12, 16, 4); }
    return c;
  }

  function mount(host, img, opts = {}) {
    host.innerHTML = ''; host.classList.add('sk3');
    const scene = document.createElement('div'); scene.className = 'sc3'; scene.appendChild(build(img, opts)); host.appendChild(scene);
    const apply = snap => {
      scene.style.transition = snap ? 'transform .35s ease' : 'none';
      scene.style.transform = `scale(${view.zoom}) rotateX(${view.rx}deg) rotateY(${view.ry}deg)`;
    };
    apply(false); live = { apply };
    let drag = null;
    host.onpointerdown = e => { drag = { x: e.clientX, y: e.clientY }; host.setPointerCapture(e.pointerId); host.classList.add('grab'); };
    host.onpointermove = e => {
      if (!drag) return;
      view.ry += (e.clientX - drag.x) * .6; view.rx = Math.max(-85, Math.min(85, view.rx - (e.clientY - drag.y) * .6));
      drag = { x: e.clientX, y: e.clientY }; apply(false); host.dispatchEvent(new CustomEvent('sk3drag'));
    };
    host.onpointerup = host.onpointercancel = () => { drag = null; host.classList.remove('grab'); };
    host.ondblclick = () => { Object.assign(view, { rx: -8, ry: -30, zoom: 1 }); apply(true); };
    host.addEventListener('wheel', e => { e.preventDefault(); view.zoom = Math.max(.6, Math.min(1.8, view.zoom * (e.deltaY < 0 ? 1.08 : .93))); apply(false); }, { passive: false });
  }
  function snap(which) { const t = which === 'back' ? 180 : which === 'side' ? 90 : 0; view.rx = -6; view.ry = t + 360 * Math.round((view.ry - t) / 360); live && live.apply(true); }

  return { mount, snap, defaultSkin };
})();
