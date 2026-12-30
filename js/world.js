// Level layouts, scenery, enemies, coins and hazards. Levels run toward -Z.
const World = (() => {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const glossy = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.05, ...o });

  const themes = [
    { name: 'Sunny Meadows', sky: 0x6ec6ff, fog: 0x9fd9ff, hemiSky: 0xdff2ff, hemiGround: 0x8a6fb0, hemi: 0.85, sunColor: 0xfff2d8, sun: 0.95 },
    { name: 'Moonlit Ruins', sky: 0x181240, fog: 0x2d2166, hemiSky: 0xb6a8ff, hemiGround: 0x3a2560, hemi: 0.75, sunColor: 0xb8ccff, sun: 0.75 },
    { name: "Sunny's Dungeon", sky: 0x0d0a12, fog: 0x1c1420, hemiSky: 0xc9b6a8, hemiGround: 0x3a2a30, hemi: 0.8, sunColor: 0xffd2a0, sun: 0.85 },
    { name: "Hoggie's Tower", sky: 0x141a3a, fog: 0x232a52, hemiSky: 0xcfd4ff, hemiGround: 0x5a4636, hemi: 0.9, sunColor: 0xffdcb0, sun: 0.8 },
  ];

  function mesh(geo, mat, parent, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  // Rounded slab, so islands read as glossy toys rather than raw boxes.
  function slabGeo(w, h, d, r = 0.35) {
    const s = new THREE.Shape(), x = w / 2 - r, z = d / 2 - r;
    s.moveTo(-x, -d / 2 + r * 0.2);
    s.absarc(x, -z, r, -Math.PI / 2, 0);
    s.absarc(x, z, r, 0, Math.PI / 2);
    s.absarc(-x, z, r, Math.PI / 2, Math.PI);
    s.absarc(-x, -z, r, Math.PI, Math.PI * 1.5);
    const b = 0.12;
    const g = new THREE.ExtrudeGeometry(s, { depth: h - b * 2, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 3, curveSegments: 6 });
    g.rotateX(-Math.PI / 2);
    g.translate(0, -h + b, 0);
    return g;
  }

  // A curved slab: part of a ring between two angles (0 is +Z), with its top at y = 0.
  function arcGeo(r0, r1, a0, a1, thick) {
    const s = new THREE.Shape(), n = Math.max(2, Math.ceil((a1 - a0) / 0.12));
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n;
      s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r1, -Math.cos(a) * r1);
    }
    for (let i = n; i >= 0; i--) {
      const a = a0 + ((a1 - a0) * i) / n;
      s.lineTo(Math.sin(a) * Math.max(0.01, r0), -Math.cos(a) * Math.max(0.01, r0));
    }
    const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    g.translate(0, -thick, 0);
    return g;
  }

  function build(scene, level = 0, flags = {}) {
    const root = new THREE.Group();
    scene.add(root);
    const platforms = [], coins = [], enemies = [], crates = [], bars = [], pendulums = [], geysers = [], shots = [], checkpoints = [], clouds = [], friends = [], spikes = [], spots = [], solids = [];
    let bridge = null, tower = null, quest = null, axe = null, dawn = false, dawnT = 0, sunDisc = null, dome = null, deckMats = [];
    const nearHidden = []; // roof decorations that would block the view up close
    // Something you can't walk through: a post of radius r standing from y to y + h.
    const solid = (x, y, z, r, h, live, stand) => solids.push({ x, y, z, r, top: y + h, live, stand });
    const hub = level === 'hub';
    let boss = null, wave = null;
    const actors = []; // everything that moves, so the finish replay can rewind it
    const actor = (o) => (actors.push(o), o);
    const puff = new THREE.SphereGeometry(1, 16, 12);
    const coinGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.09, 24);
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = glossy(0xffd23f, { metalness: 0.55, roughness: 0.25, emissive: level ? 0x8a5c00 : 0x5a3800 });
    let pad = null, padMesh = null, goal = null, ring = null;

    // --- Building blocks ---
    function box(x, y, z, w, d, h = 2, top = 0x72d957, side = 0xc98a52) {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      root.add(g);
      mesh(slabGeo(w, 0.5, d), glossy(top), g);
      if (h > 0.5) mesh(slabGeo(w - 0.3, h - 0.45, d - 0.3), glossy(side, { roughness: 0.6 }), g, 0, -0.45);
      const p = { type: 'box', x, y, z, w, d, h, obj: g, dx: 0, dy: 0, dz: 0, off: false };
      platforms.push(p);
      return p;
    }
    function disc(x, y, z, r, top = 0xff9ecb, side = 0x8d6bd6) {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      root.add(g);
      mesh(new THREE.CylinderGeometry(r, r, 0.4, 36), glossy(top), g, 0, -0.2);
      mesh(new THREE.CylinderGeometry(r * 0.92, r * 0.45, 1.6, 36), glossy(side), g, 0, -1.2);
      const p = { type: 'disc', x, y, z, r, h: 2, obj: g, dx: 0, dy: 0, dz: 0, off: false };
      platforms.push(p);
      return p;
    }
    function moving(p, path) {
      p.move = path;
      actor(p.obj);
      return p;
    }
    // Vanishes on a timer, flickering first as a warning.
    function blinking(p, delay) {
      p.blink = delay;
      actor(p.obj);
      return p;
    }
    // Shakes and drops a moment after you step on it, then comes back.
    function crumbling(p) {
      p.crumble = 0;
      actor(p.obj);
      return p;
    }
    function coin(x, y, z) {
      const m = actor(mesh(coinGeo, coinMat, root, x, y, z));
      coins.push({ m, taken: false, fly: null });
    }
    // Coins that burst out of enemies and crates, then home in on the player.
    function burst(pos, n) {
      for (let i = 0; i < n; i++) {
        coin(pos.x, pos.y + 0.6, pos.z);
        const a = (i / n) * Math.PI * 2;
        coins[coins.length - 1].fly = { v: V(Math.cos(a) * 4, 8, Math.sin(a) * 4), age: 0 };
      }
    }
    function crate(x, y, z) {
      const g = actor(new THREE.Group());
      g.position.set(x, y, z);
      root.add(g);
      mesh(slabGeo(1.1, 1.1, 1.1, 0.15), glossy(level ? 0x5c7cc9 : 0xf2a44b), g, 0, 1.1);
      mesh(new THREE.BoxGeometry(1.14, 0.18, 1.14), glossy(level ? 0x2e3a78 : 0x9b5a24), g, 0, 0.55);
      const it = { g, pos: g.position, alive: true };
      crates.push(it);
      solid(x, y, z, 0.66, 1.15, () => it.alive, true);
    }

    function eyes(g, y, z, s = 0.13, white = 0xffffff) {
      [-1, 1].forEach((k) => {
        mesh(new THREE.SphereGeometry(s, 14, 10), glossy(white, { emissive: white === 0xffffff ? 0x000000 : white }), g, k * s * 1.5, y, z);
        mesh(new THREE.SphereGeometry(s * 0.5, 10, 8), glossy(0x111111), g, k * s * 1.4, y - 0.01, z + s * 0.75);
        const brow = mesh(new THREE.BoxGeometry(s * 2, s * 0.45, 0.06), glossy(0x1d1030), g, k * s * 1.4, y + s * 1.05, z + s * 0.7);
        brow.rotation.z = k * 0.4;
      });
    }
    // Day: 'grump' (chases and lunges), 'brute' (two hits), 'spitter' (lobs goo).
    // Night: 'bat' (swoops), 'ghost' (only solid some of the time), 'bomb' (lights a fuse).
    function enemy(kind, plat, x, z) {
      const g = actor(new THREE.Group()), inner = actor(new THREE.Group());
      g.add(inner);
      root.add(g);
      if (kind === 'slime' || kind === 'spider' || kind === 'skeleton') return creature(kind, plat, x, z, g, inner);
      const color = { grump: 0x8a4fe0, brute: 0xe0455e, spitter: 0xff8a2a, bat: 0x5b3b8c, ghost: 0xd8f4ff, bomb: 0x23232e }[kind];
      const mat = glossy(color, { emissive: 0xffffff, emissiveIntensity: 0, transparent: kind === 'ghost' });
      const e = { kind, g, inner, mat, plat, pos: g.position };
      let y = plat.y, radius = 0.62;
      if (kind === 'ghost') {
        mesh(new THREE.SphereGeometry(0.62, 24, 18, 0, Math.PI * 2, 0, Math.PI / 2), mat, inner, 0, 0.75);
        mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.45, 24, 1, true), mat, inner, 0, 0.52);
        for (let i = 0; i < 8; i++) mesh(new THREE.ConeGeometry(0.2, 0.34, 10), mat, inner, Math.cos(i * 0.785) * 0.45, 0.16, Math.sin(i * 0.785) * 0.45).rotation.x = Math.PI;
        eyes(inner, 0.9, 0.52, 0.12, 0x66f6ff);
      } else {
        const body = mesh(new THREE.SphereGeometry(kind === 'bat' ? 0.48 : 0.62, 24, 18), mat, inner, 0, 0.62);
        body.scale.y = 0.9;
        if (kind === 'bat') {
          radius = 0.55;
          y = plat.y + 1.5;
          e.wings = [-1, 1].map((k) => {
            const w = actor(new THREE.Group());
            w.position.set(k * 0.38, 0.68, 0);
            inner.add(w);
            const membrane = mesh(new THREE.ConeGeometry(0.42, 1.05, 3), glossy(0x9a5fd6), w, k * 0.5, 0, 0);
            membrane.rotation.z = -k * Math.PI / 2;
            membrane.scale.z = 0.15;
            return w;
          });
          [-1, 1].forEach((k) => mesh(new THREE.ConeGeometry(0.14, 0.36, 8), mat, inner, k * 0.24, 1.08, 0));
          eyes(inner, 0.68, 0.4, 0.11, 0xffe14d);
        } else if (kind === 'bomb') {
          mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.2, 14), glossy(0x8d90a8, { metalness: 0.6 }), inner, 0, 1.22);
          mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8), glossy(0xc9a36a), inner, 0.06, 1.42).rotation.z = -0.4;
          mesh(puff, new THREE.MeshBasicMaterial({ color: 0xffb23d }), inner, 0.13, 1.57).scale.setScalar(0.1);
          eyes(inner, 0.72, 0.52, 0.13, 0xff5a3d);
          e.ring = actor(new THREE.Mesh(new THREE.RingGeometry(2.55, 2.8, 40), new THREE.MeshBasicMaterial({ color: 0xff2d4a, transparent: true, opacity: 0.85 })));
          e.ring.rotation.x = -Math.PI / 2;
          e.ring.visible = false;
          root.add(e.ring);
        } else if (kind === 'spitter') {
          mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.5, 18), glossy(0x3d2a55), inner, 0, 1.28);
          mesh(new THREE.TorusGeometry(0.25, 0.08, 8, 20), glossy(0x3d2a55), inner, 0, 1.52).rotation.x = Math.PI / 2;
          eyes(inner, 0.78, 0.52);
        } else {
          [-0.3, 0, 0.3].forEach((sx) => mesh(new THREE.ConeGeometry(0.13, 0.36, 10), glossy(0xfff0c2), inner, sx, 1.23 - Math.abs(sx) * 0.4).rotation.z = -sx);
          eyes(inner, 0.78, 0.52);
        }
      }
      const scale = kind === 'brute' ? 1.5 : 1;
      g.scale.setScalar(scale);
      g.position.set(x, y, z);
      enemies.push(Object.assign(e, { home: V(x, y, z), radius: radius * scale, hp: kind === 'brute' ? 2 : 1, alive: true, state: 'idle', timer: 1 + Math.random(), seed: Math.random() * 4, dir: V(0, 0, 1), knock: V(0, 0, 0), stun: 0, gone: 0, faded: false }));
    }

    function register(e, y, radius, hp) {
      e.g.position.set(e.pos.x, y, e.pos.z);
      enemies.push(Object.assign(e, { home: V(e.pos.x, y, e.pos.z), radius, hp, alive: true, state: 'idle', timer: 1 + Math.random(), seed: Math.random() * 4, dir: V(0, 0, 1), knock: V(0, 0, 0), stun: 0, gone: 0, faded: false }));
    }
    function creature(kind, plat, x, z, g, inner) {
      const color = { slime: 0x5fe07a, spider: 0x3a2438, skeleton: 0xe9e2cf }[kind];
      const mat = glossy(color, { emissive: 0xffffff, emissiveIntensity: 0 });
      const e = { kind, g, inner, mat, plat, pos: g.position };
      g.position.set(x, plat.y, z);
      if (kind === 'slime') {
        mat.transparent = true;
        mat.opacity = 0.85;
        mesh(new THREE.SphereGeometry(0.68, 24, 18), mat, inner, 0, 0.45).scale.y = 0.68;
        mesh(puff, mat, inner, 0.18, 0.92, 0).scale.setScalar(0.2);
        eyes(inner, 0.56, 0.6, 0.11);
      } else if (kind === 'spider') {
        mesh(new THREE.SphereGeometry(0.46, 20, 16), mat, inner, 0, 0.55, -0.12).scale.y = 0.85;
        mesh(new THREE.SphereGeometry(0.3, 18, 14), mat, inner, 0, 0.52, 0.34);
        for (let i = 0; i < 8; i++) {
          const s = i % 2 ? 1 : -1, dz = (Math.floor(i / 2) - 1.5) * 0.28;
          mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.62, 6), mat, inner, s * 0.58, 0.6, dz).rotation.z = s * 1.05;
          mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.62, 6), mat, inner, s * 0.92, 0.46, dz).rotation.z = -s * 0.45;
        }
        [-1, 1].forEach((s) => [[0.09, 0.62], [0.19, 0.52]].forEach(([ex, ey]) => mesh(puff, new THREE.MeshBasicMaterial({ color: 0xff3b3b }), inner, s * ex, ey, 0.61).scale.setScalar(0.055)));
      } else {
        mesh(new THREE.SphereGeometry(0.4, 20, 16), mat, inner, 0, 1.32);
        mesh(new THREE.BoxGeometry(0.34, 0.18, 0.3), mat, inner, 0, 1.0, 0.08);
        mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.6, 8), mat, inner, 0, 0.68);
        [0.82, 0.66, 0.5].forEach((ry, i) => mesh(new THREE.TorusGeometry(0.27 - i * 0.04, 0.045, 8, 20), mat, inner, 0, ry).rotation.x = Math.PI / 2);
        [-1, 1].forEach((s) => {
          mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.55, 8), mat, inner, s * 0.42, 0.66).rotation.z = s * 0.5;
          mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.45, 8), mat, inner, s * 0.16, 0.22);
          mesh(puff, new THREE.MeshBasicMaterial({ color: 0x120a14 }), inner, s * 0.14, 1.36, 0.36).scale.setScalar(0.1);
          mesh(puff, new THREE.MeshBasicMaterial({ color: 0x66ffd0 }), inner, s * 0.14, 1.36, 0.45).scale.setScalar(0.035);
        });
      }
      register(e, plat.y, kind === 'spider' ? 0.72 : 0.62, kind === 'skeleton' ? 2 : 1);
    }
    // The boss. Ten hits to beat; every attack costs a heart.
    function sunnyBoss(plat, x, z) {
      const g = actor(new THREE.Group()), inner = actor(new THREE.Group());
      g.add(inner);
      root.add(g);
      const model = Characters.sunny(3), cube = model.cube;
      inner.add(model.root);
      g.position.set(x, plat.y, z);
      boss = { kind: 'sunny', boss: true, name: 'Sunny', mats: cube.userData.mats, attacks: ['stomp', 'push', 'spin'], g, inner, cube, arms: model.arms, wheels: model.wheels, mat: { color: new THREE.Color(0xd9822b) }, plat, pos: g.position };
      register(boss, plat.y, 1.65, 10);
      Object.assign(boss, { max: 10, timer: 2, active: false, harmless: false, armored: false, next: 0 });
      makeWave();
    }
    function spikeTrap(x, y, z, delay, width = 2.8) {
      mesh(new THREE.BoxGeometry(width + 0.2, 0.08, 1.5), glossy(0x2a2430), root, x, y + 0.04, z);
      const teeth = actor(new THREE.Group());
      teeth.position.set(x, y, z);
      root.add(teeth);
      for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) mesh(new THREE.ConeGeometry(0.17, 0.7, 8), glossy(0xc8cbd8, { metalness: 0.7 }), teeth, -width / 2 + (i * width) / 5, 0.35, j * 0.7 - 0.35);
      spikes.push({ x, y, z, delay, width, teeth });
    }

    function hogTree(x, y, z) {
      const tree = actor(new THREE.Group());
      tree.position.set(x, y, z);
      root.add(tree);
      mesh(new THREE.CylinderGeometry(0.42, 0.62, 3.8, 14), glossy(0x8a5a32, { roughness: 0.8 }), tree, 0, 1.9);
      [[0, 4.4, 0, 1.7, 0x2aa85e], [1.1, 3.9, 0.4, 1.1, 0x3fc672], [-1.1, 3.9, 0.2, 1.1, 0x35bb68], [0, 3.9, -1, 1.1, 0x2aa85e], [0, 5.5, 0.1, 1.05, 0x52d97f]]
        .forEach(([px, py, pz, s, color]) => mesh(puff, glossy(color, { roughness: 0.8 }), tree, px, py, pz).scale.setScalar(s));
      let felled = false;
      solid(x, y, z, 0.7, 6, () => !felled);
      if (flags.hoggie !== 'fled') return;
      const hog = actor(new THREE.Group());
      hog.add(Characters.hoggie().root);
      hog.position.set(x, y + 6.35, z + 0.25);
      root.add(hog);
      quest = { pos: V(x, y, z), tree, hog, ground: y, chops: 0, done: false, shake: 0, fall: 0, noticed: false, fell: () => (felled = true) };
    }
    function chop(fx, hasAxe) {
      if (!quest || quest.done) return;
      quest.shake = 0.35;
      if (!hasAxe) return fx.needAxe();
      fx.chop(quest.pos);
      if (++quest.chops >= 3) {
        quest.done = true;
        quest.fell();
        fx.hoggieSaved();
      }
    }
    function updateQuest(dt, t, player, fx) {
      if (!quest) return;
      const q = quest, d = Math.hypot(player.pos.x - q.pos.x, player.pos.z - q.pos.z);
      if (!q.noticed && d < 9 && Math.abs(player.pos.y - q.ground) < 4) { q.noticed = true; fx.spotted(); }
      q.shake = Math.max(0, q.shake - dt);
      if (!q.done) {
        q.tree.rotation.z = Math.sin(t * 40) * q.shake * 0.12;
        q.hog.position.y = q.ground + 6.35 + Math.abs(Math.sin(t * 3)) * 0.12;
        q.hog.rotation.y = Math.atan2(player.pos.x - q.hog.position.x, player.pos.z - q.hog.position.z);
        return;
      }
      // Timber! The tree tips away and Hoggie drops down to say thank you.
      q.fall += dt;
      q.tree.rotation.z = -Math.min(Math.PI / 2, q.fall * q.fall * 2.2);
      q.tree.visible = q.fall < 2.2;
      const drop = Math.max(q.ground, q.ground + 6.35 - q.fall * q.fall * 9);
      q.hog.position.y = drop > q.ground ? drop : q.ground + Math.abs(Math.sin(q.fall * 6)) * 0.5;
      q.hog.position.x += (q.pos.x - 2 - q.hog.position.x) * Math.min(1, dt * 3);
      q.hog.rotation.y = Math.atan2(player.pos.x - q.hog.position.x, player.pos.z - q.hog.position.z);
    }
    function placeAxe(x, y, z) {
      mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.7, 14), glossy(0x6b4a2e, { roughness: 0.9 }), root, x, y + 0.35, z);
      solid(x, y, z, 0.6, 0.7, null, true);
      const item = actor(new THREE.Group());
      item.position.set(x, y + 1.6, z);
      root.add(item);
      mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.2, 8), glossy(0xc08a4a), item);
      const steel = glossy(0xdfe6f5, { metalness: 0.7, emissive: 0x556699 });
      mesh(new THREE.BoxGeometry(0.55, 0.42, 0.1), steel, item, 0.25, 0.42);
      mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 18, 1, false, 0, Math.PI), steel, item, 0.5, 0.42).rotation.x = Math.PI / 2;
      const beam = mesh(new THREE.CylinderGeometry(0.25, 0.25, 9, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: 0.25, depthWrite: false }), root, x, y + 5.5, z);
      beam.castShadow = beam.receiveShadow = false;
      axe = { item, beam, pos: V(x, y, z), taken: false };
    }
    function updateAxe(t, player, fx) {
      if (!axe || axe.taken) return;
      axe.item.rotation.y = t * 2;
      if (Math.hypot(player.pos.x - axe.pos.x, player.pos.z - axe.pos.z) < 1.5 && Math.abs(player.pos.y - axe.pos.y) < 2.5) {
        axe.taken = true;
        axe.item.visible = axe.beam.visible = false;
        fx.getAxe();
      }
    }

    // ---------- Level 4: a spiral staircase up the inside of a tower ----------
    function arc(r0, r1, a0, a1, y, color, thick = 0.5, mat) {
      const m = mesh(arcGeo(r0, r1, a0, a1, thick), mat || glossy(color, { roughness: 0.8 }), root, 0, y, 0);
      const p = { type: 'arc', x: 0, z: 0, r0, r1, a0, a1, y, h: thick, obj: m, dx: 0, dy: 0, dz: 0, off: false };
      platforms.push(p);
      return p;
    }
    function towerLevel() {
      const IN = 8, OUT = 13, MID = 10.5, STEP = 0.1, RISE = 0.22;
      const at = (a, r = MID) => [Math.sin(a) * r, Math.cos(a) * r];
      let a = 0.35, y = 0;
      const tones = [0xb99a72, 0xa8875f];
      const rail = [];
      const stairs = (span) => {
        for (let i = 0; i < Math.round(span / STEP); i++) {
          y += RISE;
          arc(IN, OUT, a, a + STEP + 0.004, y, tones[i % 2]);
          if (i % 2 === 0) rail.push([a, y]);
          if (i % 7 === 3) { const [x, z] = at(a); coin(x, y + 1, z); }
          a += STEP;
        }
      };
      const gap = (span) => { const [x, z] = at(a + span / 2); coin(x, y + 1.8, z); a += span; };
      const landing = (span) => {
        const p = arc(IN, OUT, a, a + span, y, 0x8d7b8f);
        for (let q = a; q < a + span; q += 0.2) rail.push([q, y]);
        const mid = a + span / 2;
        const foe = (kind, turn, r = MID) => { const [x, z] = at(mid + turn, r); enemy(kind, p, x, z); };
        a += span;
        return { p, mid, y, foe };
      };
      const flag = (l, turn) => {
        const [x, z] = at(l.mid + turn, 12), [sx, sz] = at(l.mid + turn, MID);
        checkpoint(x, l.y, z);
        checkpoints[checkpoints.length - 1].at = V(sx, l.y, sz);
      };
      const pal = (kind, l, turn) => { const [x, z] = at(l.mid + turn, 11.9); captive(kind, x, l.y, z); };

      // Ground floor
      arc(0, OUT + 0.4, 0, Math.PI * 2, 0, 0x6f6274, 1.5);
      [[-3, 3], [3, -2], [-2, -4]].forEach(([x, z]) => crate(x, 0, z));

      stairs(1.2);
      let l = landing(0.8); l.foe('slime', -0.1, 9.6); l.foe('slime', 0.2, 11.4);
      stairs(0.9); gap(0.28); stairs(0.9);
      l = landing(0.9); flag(l, -0.3); l.foe('skeleton', 0.1); pal('elephant', l, 0.3);
      stairs(1.0);
      l = landing(0.8); l.foe('spider', -0.1, 9.8); l.foe('spider', 0.2, 11.3); flag(l, -0.3);
      stairs(0.8); gap(0.28); stairs(0.8); gap(0.28); stairs(0.6);
      l = landing(1.0); flag(l, -0.4); l.foe('bat', -0.1); l.foe('bat', 0.25); l.foe('spitter', 0.4, 12); pal('bear', l, 0.05);
      stairs(1.2);
      l = landing(0.9); l.foe('brute', 0.05); l.foe('ghost', 0.3, 9.6); pal('lamb', l, -0.25);
      { const [x, z] = at(l.mid - 0.05, 9.4); geyser(x, l.y, z, 0.6); }
      stairs(0.8); gap(0.3); stairs(0.8);
      l = landing(0.9); flag(l, -0.3); l.foe('skeleton', 0.05, 9.6); l.foe('skeleton', 0.3, 11.4);
      stairs(2.0);

      // The roof: open to the sky, with the stairwell left clear.
      const top = y + RISE, entry = a;
      const deck = () => new THREE.MeshStandardMaterial({ color: 0x9a8796, roughness: 0.85, transparent: true });
      deckMats = [deck(), deck()];
      arc(0, OUT, entry, entry + Math.PI * 2 - 2, top, 0, 0.6, deckMats[0]);
      arc(0, IN, entry - 2, entry + 0.002, top, 0, 0.6, deckMats[1]);
      // Once you're up, this piece slides across the stairwell.
      deckMats.push(deck());
      const lid = arc(IN, OUT, entry - 2.001, entry + 0.002, top, 0, 0.6, deckMats[2]);
      lid.off = true;
      lid.obj.visible = false;
      tower = { inner: IN, outer: OUT, top, entry, sealed: false, seal() { tower.sealed = true; lid.off = false; lid.obj.visible = true; } };
      sunnyOrHoggie(top);
      const [gx, gz] = at(entry + Math.PI, 7);
      finish(gx, top + 0.6, gz);
      goal.off = true;
      goal.obj.visible = ring.visible = false;
      actor(goal.obj); actor(ring);

      // Handrail on the open side of the stairs.
      const wood = glossy(0x6b4a2e, { roughness: 0.7 });
      rail.forEach(([q, ry], i) => {
        const [x, z] = at(q, IN + 0.1);
        if (i % 2 === 0) mesh(new THREE.CylinderGeometry(0.09, 0.09, 1, 8), wood, root, x, ry + 0.5, z);
        mesh(new THREE.BoxGeometry(0.14, 0.14, 1), wood, root, x, ry + 1, z).rotation.y = q + Math.PI / 2;
      });

      // Stone walls with arched windows to see the sky through.
      const brick = document.createElement('canvas');
      brick.width = brick.height = 256;
      const b = brick.getContext('2d');
      b.fillStyle = '#3f3648';
      b.fillRect(0, 0, 256, 256);
      for (let row = 0; row < 8; row++) for (let col = -1; col < 4; col++) {
        b.fillStyle = ['#6d6076', '#75687e', '#655870'][(row * 5 + col + 9) % 3];
        b.fillRect(col * 64 + (row % 2) * 32 + 2, row * 32 + 2, 60, 28);
      }
      b.globalCompositeOperation = 'destination-out';
      b.beginPath();
      b.moveTo(96, 190);
      b.lineTo(96, 110);
      b.arc(128, 110, 32, Math.PI, 0);
      b.lineTo(160, 190);
      b.fill();
      const wall = (r, from, to, repeatY) => {
        const t = new THREE.CanvasTexture(brick);
        t.encoding = THREE.sRGBEncoding;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(12, repeatY);
        // Only the inside face is drawn, so the near wall never blocks the view.
        const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, to - from, 72, 1, true), new THREE.MeshStandardMaterial({ map: t, side: THREE.BackSide, alphaTest: 0.5, roughness: 1 }));
        m.position.y = (from + to) / 2;
        m.receiveShadow = true;
        root.add(m);
      };
      wall(OUT + 0.45, -1, top, Math.round((top + 1) / 6));
      wall(OUT + 0.45, top, top + 1.2, 0.2);
      // The outside of the tower, so the view from the roof shows stonework rather than the stairs.
      const skin = mesh(new THREE.CylinderGeometry(OUT + 0.6, OUT + 0.6, top + 0.4, 72, 1, true), glossy(0x5a5066, { roughness: 1 }), root, 0, top / 2 - 0.8, 0);
      skin.castShadow = false;
      for (let i = 0; i < 24; i++) {
        const [x, z] = at((i / 24) * Math.PI * 2, OUT + 0.55);
        const merlon = mesh(new THREE.BoxGeometry(1.3, 0.8, 0.5), wood, root, x, top + 1.6, z);
        merlon.rotation.y = (i / 24) * Math.PI * 2;
        nearHidden.push(merlon);
      }
      // Lamps up the walls.
      const glow = new THREE.MeshBasicMaterial({ color: 0xffc56b });
      for (let q = 0.6; q < entry; q += 0.9) {
        const [x, z] = at(q, OUT + 0.2);
        const lamp = mesh(puff, glow, root, x, 2.6 + ((q - 0.35) / (entry - 0.35)) * (top - 1), z);
        lamp.scale.setScalar(0.3);
        nearHidden.push(lamp);
      }

      // Night sky, and the sunrise waiting behind it.
      const pts = [];
      for (let i = 0; i < 700; i++) {
        const th = Math.random() * Math.PI * 2, h2 = Math.random() * 1.1 - 0.2, r = 190, k = Math.sqrt(1 - h2 * h2);
        pts.push(Math.cos(th) * k * r, top + h2 * r, Math.sin(th) * k * r);
      }
      const sg = new THREE.BufferGeometry();
      sg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true }));
      root.add(stars);
      const sky = document.createElement('canvas');
      sky.width = 4;
      sky.height = 512;
      const k = sky.getContext('2d'), grad = k.createLinearGradient(0, 0, 0, 512);
      [[0, '#3b5ba8'], [0.34, '#8f8fd0'], [0.44, '#f49ab0'], [0.5, '#ffd27a'], [0.56, '#ff9a5c'], [1, '#6a4a78']].forEach(([s, col]) => grad.addColorStop(s, col));
      k.fillStyle = grad;
      k.fillRect(0, 0, 4, 512);
      const st = new THREE.CanvasTexture(sky);
      st.encoding = THREE.sRGBEncoding;
      dome = new THREE.Mesh(new THREE.SphereGeometry(210, 32, 24), new THREE.MeshBasicMaterial({ map: st, side: THREE.BackSide, fog: false, transparent: true, opacity: 0, depthWrite: false }));
      dome.position.y = top;
      dome.userData.stars = stars;
      root.add(dome);
      sunDisc = new THREE.Mesh(puff, new THREE.MeshBasicMaterial({ color: 0xfff1b0, fog: false, transparent: true, opacity: 0 }));
      const [sx, sz] = at(entry + Math.PI, 160);
      sunDisc.position.set(sx, top - 30, sz);
      sunDisc.scale.setScalar(13);
      root.add(sunDisc);
    }
    // The tower's boss. Same ten hits, different tricks.
    function sunnyOrHoggie(top) {
      const g = actor(new THREE.Group()), inner = actor(new THREE.Group());
      g.add(inner);
      root.add(g);
      const model = Characters.hoggie();
      model.root.scale.setScalar(2.5);
      inner.add(model.root);
      g.position.set(0, top, 0);
      boss = { kind: 'hoggie', boss: true, name: 'Hoggie', g, inner, mats: model.mats, mat: { color: new THREE.Color(0x93877b) }, plat: { x: 0, z: 0, y: top, r: 12.8, wake: 0.1 }, pos: g.position };
      register(boss, top, 1.55, 10);
      Object.assign(boss, { max: 10, timer: 2, active: false, harmless: false, armored: false, next: 0, attacks: ['push', 'quills'] });
      makeWave();
    }
    function makeWave() {
      wave = actor(new THREE.Mesh(new THREE.TorusGeometry(1, 0.16, 8, 56), new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.85 })));
      wave.rotation.x = Math.PI / 2;
      wave.visible = false;
      root.add(wave);
    }

    function checkpoint(x, y, z) {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      root.add(g);
      mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.4, 10), glossy(0xffffff), g, 0, 1.2);
      const flag = mesh(new THREE.BoxGeometry(0.9, 0.55, 0.06), glossy(0x8892a8), g, 0.48, 2.05);
      checkpoints.push({ pos: g.position, flag, on: false });
    }
    function bar(x, y, z, len, speed) {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      root.add(g);
      mesh(new THREE.CylinderGeometry(0.3, 0.4, 1.1, 16), glossy(0x44507a), g, 0, 0.55);
      const arm = actor(new THREE.Group());
      arm.position.y = 0.6;
      g.add(arm);
      mesh(new THREE.CylinderGeometry(0.16, 0.16, len * 2, 12), glossy(0xffffff), arm).rotation.z = Math.PI / 2;
      [-1, 1].forEach((k) => mesh(new THREE.SphereGeometry(0.36, 18, 14), glossy(0xff3d5a), arm, k * len));
      bars.push({ pos: g.position, arm, len, speed, angle: 0 });
    }
    // Giant swinging mace.
    function pendulum(x, y, z, phase) {
      const pivot = actor(new THREE.Group());
      pivot.position.set(x, y + 6, z);
      root.add(pivot);
      mesh(new THREE.CylinderGeometry(0.09, 0.09, 5, 10), glossy(0x9aa0c4, { metalness: 0.6 }), pivot, 0, -2.5);
      mesh(new THREE.SphereGeometry(0.78, 24, 18), glossy(0x6a5acd, { emissive: 0x2a1a6a }), pivot, 0, -5);
      for (let i = 0; i < 8; i++) {
        const spike = mesh(new THREE.ConeGeometry(0.18, 0.45, 10), glossy(0xff5d8f, { emissive: 0x66112a }), pivot, Math.cos(i * 0.785) * 0.85, -5 + Math.sin(i * 0.785) * 0.85, 0);
        spike.rotation.z = i * 0.785 - Math.PI / 2;
      }
      mesh(new THREE.BoxGeometry(1.2, 0.3, 0.6), glossy(0x44507a), root, x, y + 6.1, z);
      pendulums.push({ pivot, x, y, z, phase });
    }
    // Fire vent: glows as a warning, then erupts.
    function geyser(x, y, z, delay) {
      mesh(new THREE.CylinderGeometry(0.85, 1, 0.16, 24), glossy(0x3a2b4f), root, x, y + 0.06, z);
      const glow = actor(mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.06, 24), new THREE.MeshBasicMaterial({ color: 0xff8a2a }), root, x, y + 0.17, z));
      const flame = actor(new THREE.Group());
      flame.position.set(x, y, z);
      root.add(flame);
      [[0.75, 3.4, 0xff6a2a], [0.45, 2.7, 0xffd23f]].forEach(([r, h, color]) => {
        const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 18), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 }));
        m.position.y = h / 2;
        flame.add(m);
      });
      flame.visible = glow.visible = false;
      geysers.push({ x, y, z, delay, glow, flame });
    }
    // A plushie trapped in a bubble, with a beam of light so it can be spotted.
    function captive(kind, x, y, z) {
      const g = actor(Characters.friend(kind));
      g.position.set(x, y, z);
      g.scale.setScalar(0.62);
      root.add(g);
      actor(g.children[0]);
      const bubble = actor(new THREE.Group());
      bubble.position.set(x, y + 0.65, z);
      root.add(bubble);
      bubble.add(new THREE.Mesh(new THREE.SphereGeometry(0.95, 28, 20), new THREE.MeshStandardMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.28, roughness: 0.1, emissive: 0x2a6a88, depthWrite: false })));
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.97, 0.035, 8, 40), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      hoop.rotation.x = Math.PI / 2;
      bubble.add(hoop);
      const beam = actor(new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 9, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff2a8, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false })));
      beam.position.set(x, y + 6.2, z);
      root.add(beam);
      const friend = { kind, g, bubble, beam, pos: g.position, saved: false, noticed: false };
      friends.push(friend);
      solid(x, y, z, 0.95, 2.2, () => !friend.saved);
    }
    function finish(x, y, z) {
      goal = moving(disc(x, y, z, 2.4, 0xffd23f, 0xe89b00), () => [x, goal.y, z]);
      goal.goal = true;
      delete goal.move;
      ring = mesh(new THREE.TorusGeometry(3, 0.22, 12, 48), glossy(0xffd23f, { emissive: 0x9a6500 }), root, x, y + 3.6, z);
    }
    function spring(x, y, z) {
      pad = V(x, y, z);
      padMesh = actor(mesh(new THREE.CylinderGeometry(1.3, 1.5, 0.35, 32), glossy(0xff4fa0, { emissive: 0x550022 }), root, x, y + 0.15, z));
    }
    function sprinkle(list, colors, y, size) {
      const mats = colors.map((c) => new THREE.MeshBasicMaterial({ color: c }));
      list.forEach((p) => {
        for (let i = 0; i < 40; i++) {
          const m = new THREE.Mesh(puff, mats[i % mats.length]);
          m.scale.set(size, size * 0.6, size);
          m.position.set(p.x + (Math.random() - 0.5) * (p.w - 1.5), p.y + y, p.z + (Math.random() - 0.5) * (p.d - 1.5));
          root.add(m);
        }
      });
    }
    function cloudBank(color, emissive) {
      const mat = new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: 0.45, roughness: 1 });
      for (let i = 0; i < 44; i++) {
        const c = new THREE.Group();
        const side = i % 2 ? 1 : -1;
        c.position.set(side * (18 + Math.random() * 45), -14 + Math.random() * 30, 25 - Math.random() * 210);
        [[0, 0, 0, 3], [2.6, -0.4, 0.5, 2.2], [-2.6, -0.5, 0, 2]].forEach(([x, y, z, s]) => {
          const m = new THREE.Mesh(puff, mat);
          m.position.set(x, y, z);
          m.scale.set(s, s * 0.7, s);
          c.add(m);
        });
        root.add(c);
        clouds.push(c);
      }
    }

    function meadows() {
      const a = box(0, 0, 0, 14, 18, 3);
      [-2, -4.5, -7].forEach((z) => coin(0, 0.8, z));
      crate(-5, 0, 2); crate(5, 0, -2); crate(5.2, 0, -3.3);
      enemy('grump', a, -3, -4); enemy('grump', a, 3.5, -6);

      // Stepping stones
      [[0, 0.4, -13], [2, 0.9, -18], [-1, 1.2, -23]].forEach(([x, y, z]) => { disc(x, y, z, 1.6); coin(x, y + 1, z); });

      // Orchard
      const b = box(0, 1.5, -35, 14, 16, 3);
      enemy('grump', b, -3, -33); enemy('grump', b, 3, -37); enemy('spitter', b, 0, -41);
      crate(-5.5, 1.5, -40); crate(5.5, 1.5, -30);
      [[-4, -31], [-4, -33], [4, -39], [4, -41]].forEach(([x, z]) => coin(x, 2.3, z));
      checkpoint(5.5, 1.5, -28.5);

      // Rescue: elephant, off the side of the orchard.
      box(-12.5, 1.5, -36, 5, 5, 1.5);
      captive('elephant', -13, 1.5, -36);

      // A tall old tree. Hoggie hides up it after running away from the tower.
      hogTree(4.6, 1.5, -36);

      // Sliding platforms
      [-47.5, -54].forEach((z, i) => moving(box(0, 1.5, z, 3.6, 3.6, 0.9, 0x55d6ff, 0x2b7fd0), (t) => [Math.sin(t * 0.9 + i * Math.PI) * 3, 1.5, z]));
      coin(0, 3, -47.5); coin(0, 3, -50.8); coin(0, 3, -54);

      // Spring landing
      box(0, 1.5, -62, 10, 8, 3);
      checkpoint(-3.8, 1.5, -59.5);
      spring(0, 1.5, -64);
      [4, 5.5, 7, 8.5].forEach((y, i) => coin(0, y, -64.8 - i * 0.7));

      // Sky deck and hammer bridge
      const d = box(0, 8, -76, 14, 14, 2, 0xffe27a, 0xd9874a);
      checkpoint(5.5, 8, -71.5);
      enemy('grump', d, -3.5, -77); enemy('brute', d, 0, -80); enemy('grump', d, 3.5, -77);
      crate(-5.5, 8, -71);
      // Rescue: lamb, on a perch beside the sky deck.
      disc(12, 9, -76, 2.2, 0x7cf0c8);
      captive('lamb', 12.4, 9, -76);
      box(0, 8, -92, 3.2, 18, 1, 0xffffff, 0x8fb4e8);
      bar(0, 8, -88, 2.6, 2.0); bar(0, 8, -96, 2.6, -2.5);
      [-85, -88, -92, -96, -99].forEach((z) => coin(0, z === -88 || z === -96 ? 10.2 : 8.8, z));

      // Grand arena
      const f = box(0, 8, -112, 20, 20, 3);
      checkpoint(-4, 8, -104);
      enemy('grump', f, -6, -110); enemy('grump', f, 6, -110); enemy('brute', f, 0, -114);
      enemy('spitter', f, -7.5, -119); enemy('spitter', f, 7.5, -119); enemy('grump', f, 0, -119);
      crate(-8, 8, -105); crate(8, 8, -105); crate(8, 8, -106.3);
      for (let i = 0; i < 8; i++) coin(Math.cos(i * 0.785) * 4, 8.8, -112 + Math.sin(i * 0.785) * 4);

      // Rescue: bear, on a ledge beside the arena.
      box(-15.5, 8.5, -113, 5, 5, 1.5, 0xffe27a, 0xd9874a);
      captive('bear', -16, 8.5, -113);

      // Climb to the finish
      [[0, 9, -126], [-2, 10.2, -131], [1, 11.4, -136]].forEach(([x, y, z]) => { disc(x, y, z, 1.7, 0x7cf0c8); coin(x, y + 1, z); });
      box(0, 12, -147, 12, 14, 3, 0xffffff, 0x8d6bd6);
      checkpoint(4.5, 12, -141.5);
      finish(0, 12.6, -149);

      // Scenery
      cloudBank(0xffffff, 0x88aacc);
      function tree(x, y, z, s) {
        mesh(new THREE.CylinderGeometry(0.18 * s, 0.26 * s, 1.4 * s, 10), glossy(0x9b6436), root, x, y + 0.7 * s, z);
        mesh(puff, glossy(0x2fbf6b), root, x, y + 1.9 * s, z).scale.setScalar(0.9 * s);
        mesh(puff, glossy(0x52d97f), root, x + 0.5 * s, y + 1.6 * s, z + 0.3 * s).scale.setScalar(0.55 * s);
        solid(x, y, z, 0.3 * s + 0.1, 2.4 * s);
      }
      [[-6, 0, -7, 1.3], [6, 0, 6, 1], [-6, 0, 7, 0.9], [-6, 1.5, -29, 1.2], [6, 1.5, -42, 1.4], [-6, 8, -82, 1], [-9, 8, -121, 1.5], [9, 8, -121, 1.3], [-5, 12, -153, 1.4], [5, 12, -153, 1.4]].forEach((t) => tree(...t));
      sprinkle([a, b, f], [0xff6fae, 0xffffff, 0xffd23f], 0.06, 0.13);
    }

    function ruins() {
      const grass = 0x3f9c93, stone = 0x4b3f78;
      // Graveyard gate
      const a = box(0, 0, 0, 12, 14, 3, grass, stone);
      enemy('bat', a, -3, -3); enemy('bat', a, 3.5, -4); enemy('bomb', a, 0, -5);
      crate(-4.5, 0, 3); crate(4.5, 0, 3);
      [-2, -4, -6].forEach((z) => coin(0, 0.8, z));

      // Crumbling tiles
      [[0, 0.5, -11], [1.5, 1, -15.5], [0, 1.5, -20]].forEach(([x, y, z]) => { crumbling(box(x, y, z, 3, 3, 0.8, 0xc9a2ff, 0x6c4fb0)); coin(x, y + 1, z); });

      // Haunted courtyard
      const b = box(0, 2, -30, 14, 14, 3, grass, stone);
      checkpoint(5, 2, -25);
      enemy('ghost', b, -3.5, -30); enemy('ghost', b, 3.5, -33); enemy('bomb', b, 0, -34);
      geyser(-3, 2, -27, 0); geyser(3, 2, -29, 1.1); geyser(0, 2, -31.5, 2.2);
      crate(-5.5, 2, -35);
      [[-5, -28], [-5, -30], [5, -32], [5, -34]].forEach(([x, z]) => coin(x, 2.8, z));

      if (flags.hoggie === 'fled' && !flags.axe) placeAxe(-4.2, 2, -24.8);

      // Rescue: lamb, across a gap from the courtyard.
      box(12.5, 2.5, -31, 5, 5, 1.5, grass, stone);
      captive('lamb', 13, 2.5, -31);

      // Blinking moonstones
      [[0, 2, -41.5], [2.5, 2.5, -46.5], [-1, 3, -51.5]].forEach(([x, y, z], i) => { blinking(disc(x, y, z, 1.7, 0x7df3ff, 0x2b6fb0), i * 1.0); coin(x, y + 1, z); });

      // Elevator landing
      box(0, 3, -59, 10, 8, 3, grass, stone);
      checkpoint(-3.8, 3, -56.5);
      moving(box(0, 3, -67, 3.6, 3.6, 0.7, 0xffd23f, 0xa8741a), (t) => {
        const c = t % 8, up = c < 2 ? 0 : c < 4 ? (c - 2) / 2 : c < 6 ? 1 : 1 - (c - 6) / 2;
        return [0, 3 + 7 * up * up * (3 - 2 * up), -67];
      });
      [5, 7, 9].forEach((y) => coin(0, y, -67));

      // Belfry
      const c = box(0, 10, -77, 14, 14, 2, grass, stone);
      checkpoint(5.5, 10, -72);
      enemy('bat', c, -4, -77); enemy('bat', c, 4, -79); enemy('ghost', c, 0, -80);
      crate(-5.5, 10, -82);
      for (let i = 0; i < 6; i++) coin(Math.cos(i * 1.047) * 3, 10.8, -77 + Math.sin(i * 1.047) * 3);

      // Rescue: bear, on a floating stone beside the belfry.
      disc(-12, 11, -78, 2.2, 0x7df3ff, 0x2b6fb0);
      captive('bear', -12.4, 11, -78);

      // Mace bridge
      box(0, 10, -96, 3.2, 22, 1, 0xb9aee8, 0x574a8a);
      pendulum(0, 10, -90, 0); pendulum(0, 10, -96, 1.7); pendulum(0, 10, -102, 3.4);
      [-87, -93, -99, -105].forEach((z) => coin(0, 10.8, z));

      // Boss yard
      const f = box(0, 10, -118, 18, 18, 3, grass, stone);
      checkpoint(-4, 10, -111);
      enemy('bomb', f, -5, -117); enemy('bomb', f, 5, -117); enemy('bat', f, -3, -121); enemy('bat', f, 3, -121);
      enemy('ghost', f, -6, -123); enemy('ghost', f, 6, -123); enemy('spitter', f, 0, -124);
      geyser(-4, 10, -114, 0.5); geyser(4, 10, -114, 2.1); geyser(-2, 10, -120, 1.3); geyser(2, 10, -120, 2.9);
      crate(-7.5, 10, -111); crate(7.5, 10, -111); crate(7.5, 10, -112.4);

      // Rescue: elephant, on a ledge beside the boss yard.
      box(14.5, 10, -120, 5, 5, 1.5, grass, stone);
      captive('elephant', 15, 10, -120);

      // Sliding tombstones
      [-131.5, -137.5].forEach((z, i) => moving(box(0, 10.5, z, 3.6, 3.6, 0.9, 0xc9a2ff, 0x6c4fb0), (t) => [Math.sin(t * 1.2 + i * Math.PI) * 3.5, 10.5, z]));
      coin(0, 12, -131.5); coin(0, 12, -137.5);

      box(0, 11, -148, 12, 14, 3, 0xb9aee8, 0x574a8a);
      checkpoint(4.5, 11, -142.5);
      finish(0, 11.6, -150);

      // Scenery: stars, moon, drifting clouds, dead trees, lanterns, glowing mushrooms.
      cloudBank(0x5a4a9c, 0x2a1d66);
      const pts = [];
      for (let i = 0; i < 700; i++) {
        const th = Math.random() * Math.PI * 2, h = Math.random() * 0.9 - 0.15, r = 170, k = Math.sqrt(1 - h * h);
        pts.push(Math.cos(th) * k * r, h * r, Math.sin(th) * k * r - 75);
      }
      const sg = new THREE.BufferGeometry();
      sg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      root.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false })));
      const moon = new THREE.Mesh(puff, new THREE.MeshBasicMaterial({ color: 0xfff6d5, fog: false }));
      moon.position.set(-35, 45, -230);
      moon.scale.setScalar(14);
      root.add(moon);
      const wood = glossy(0x2a1c3d, { roughness: 0.9 });
      [[-5, 0, -5], [5, 0, 5], [-6, 2, -36], [6, 2, -24], [-6, 10, -72], [-8, 10, -126], [8, 10, -126], [-5, 11, -154], [5, 11, -154]].forEach(([x, y, z]) => {
        mesh(new THREE.CylinderGeometry(0.12, 0.3, 2.6, 8), wood, root, x, y + 1.3, z);
        solid(x, y, z, 0.35, 2.6);
        [-1, 1].forEach((k) => mesh(new THREE.CylinderGeometry(0.04, 0.11, 1.4, 6), wood, root, x + k * 0.5, y + 2.1 + k * 0.2, z).rotation.z = -k * 0.9);
      });
      const glow = new THREE.MeshBasicMaterial({ color: 0xffc56b });
      [[-5.4, 0, 1], [5.4, 0, -6], [-6.3, 2, -27], [6.3, 2, -36], [4.5, 3, -62], [-6.3, 10, -76], [6.3, 10, -83], [-8.3, 10, -115], [8.3, 10, -120], [-5.3, 11, -146], [5.3, 11, -146]].forEach(([x, y, z]) => {
        mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.6, 8), wood, root, x, y + 0.8, z);
        mesh(puff, glow, root, x, y + 1.75, z).scale.setScalar(0.26);
        solid(x, y, z, 0.25, 2);
      });
      sprinkle([a, b, c, f], [0x7df3ff, 0xc9a2ff, 0xff8fd0], 0.1, 0.09);
    }

    function dungeon() {
      const floor = 0x6d6478, brick = 0x40384c;
      // Entrance hall
      const a = box(0, 0, 0, 12, 14, 3, floor, brick);
      enemy('slime', a, -3, -3); enemy('slime', a, 3.5, -5); enemy('spider', a, 0, -5.5);
      crate(-4.5, 0, 3); crate(4.5, 0, 3);
      [-2, -4].forEach((z) => coin(0, 0.8, z));

      // Spike corridor
      box(0, 0, -16, 4, 14, 1.5, floor, brick);
      spikeTrap(0, 0, -12, 0); spikeTrap(0, 0, -16, 0.9); spikeTrap(0, 0, -20, 1.8);
      [-14, -18].forEach((z) => coin(0, 0.8, z));

      // Bone yard
      const b = box(0, 0, -33, 14, 14, 3, floor, brick);
      checkpoint(5, 0, -28);
      enemy('skeleton', b, -3, -36); enemy('spider', b, 3, -34); enemy('slime', b, 0, -37);
      geyser(-3.5, 0, -30, 0); geyser(3.5, 0, -30, 1.8);
      crate(-5.5, 0, -38);
      box(12.5, 0.5, -33, 5, 5, 1.5, floor, brick);
      captive('elephant', 13, 0.5, -33);

      // Crumbling steps
      [[0, 0.5, -44], [-1.5, 1, -48.5], [0, 1.5, -53]].forEach(([x, y, z]) => { crumbling(box(x, y, z, 3, 3, 0.8, 0x9b7d6a, 0x5c483c)); coin(x, y + 1, z); });

      // Crypt
      const c = box(0, 2, -63, 14, 14, 3, floor, brick);
      checkpoint(5, 2, -58);
      enemy('skeleton', c, -3.5, -65); enemy('skeleton', c, 3.5, -67); enemy('spider', c, 0, -64);
      crate(5.5, 2, -68);
      disc(-12, 3, -63, 2.2, 0x9b7d6a, 0x5c483c);
      captive('bear', -12.4, 3, -63);

      // Axe bridge
      box(0, 2, -81, 3.2, 20, 1, 0x8b8296, brick);
      pendulum(0, 2, -76, 0); pendulum(0, 2, -81, 1.7); pendulum(0, 2, -86, 3.4);
      [-73.5, -78.5, -83.5, -88.5].forEach((z) => coin(0, 2.8, z));

      // Guard room
      const d = box(0, 2, -99, 12, 12, 3, floor, brick);
      checkpoint(4.5, 2, -95);
      enemy('slime', d, -3, -101); enemy('slime', d, 3, -101); enemy('skeleton', d, 0, -102);
      box(-11.5, 2.5, -99, 5, 5, 1.5, floor, brick);
      captive('lamb', -12, 2.5, -99);

      // Sunny's arena
      const arena = disc(0, 2, -121, 14, 0x7a5a66, 0x3b2b3c);
      Object.assign(arena, { w: 26, d: 26 });
      sunnyBoss(arena, 0, -123);
      finish(0, 2.6, -130);
      goal.off = true;
      goal.obj.visible = ring.visible = false;
      actor(goal.obj); actor(ring);

      // Scenery: pillars, torches and chains of bricks in the dark.
      const stone = glossy(0x4a4058, { roughness: 0.9 });
      const fire = new THREE.MeshBasicMaterial({ color: 0xffa23d });
      const torch = (x, y, z) => {
        solid(x, y - 2, z, 0.62, 5);
        mesh(new THREE.BoxGeometry(0.9, 5, 0.9), stone, root, x, y + 0.5, z);
        mesh(new THREE.BoxGeometry(1.3, 0.3, 1.3), stone, root, x, y + 3.1, z);
        mesh(new THREE.ConeGeometry(0.35, 0.9, 10), fire, root, x, y + 3.7, z);
      };
      [[-7, 0, 6], [7, 0, 6], [-7, 0, -6], [7, 0, -6], [-8, 0, -27], [-8, 0, -39], [8, 2, -57], [8, 2, -69], [-7, 2, -94], [7, 2, -104]].forEach((p) => torch(...p));
      for (let i = 0; i < 10; i++) {
        const q = (i / 10) * Math.PI * 2 + 0.31;
        torch(Math.sin(q) * 15, 2, -121 + Math.cos(q) * 15);
      }
      for (let i = 0; i < 90; i++) {
        const s = i % 2 ? 1 : -1;
        mesh(new THREE.BoxGeometry(3 + Math.random() * 4, 4 + Math.random() * 14, 3 + Math.random() * 4), stone, root, s * (22 + Math.random() * 22), -10 + Math.random() * 10, 10 - Math.random() * 165);
      }
    }

    // Lettered sign that always faces the camera.
    function sign(text, x, y, z, color, parent = root) {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 112;
      const g = c.getContext('2d');
      g.fillStyle = color;
      g.beginPath();
      g.roundRect ? g.roundRect(4, 4, 504, 104, 36) : g.rect(4, 4, 504, 104);
      g.fill();
      g.lineWidth = 7;
      g.strokeStyle = '#fff';
      g.stroke();
      g.fillStyle = '#fff';
      g.font = 'bold 48px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, 256, 60);
      const t = new THREE.CanvasTexture(c);
      t.encoding = THREE.sRGBEncoding;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, fog: false }));
      sp.position.set(x, y, z);
      sp.scale.set(6.4, 1.4, 1);
      parent.add(sp);
    }
    // The secret half of the map: a bridge to snow, desert, lake and forest.
    function eastLand() {
      const CX = 58, open = !!flags.bridge;
      const land = new THREE.Group(), planks = [];
      root.add(land);
      const floor = (p) => { p.off = !open; platforms.push(p); return p; };
      const floors = [
        floor({ type: 'box', x: 28, y: 0, z: 0, w: 14, d: 4.4, h: 0.6, dx: 0, dy: 0, dz: 0 }),
        floor({ type: 'disc', x: CX, y: 0, z: 0, r: 24, h: 2, dx: 0, dy: 0, dz: 0 }),
      ];
      bridge = {
        open,
        set(k) {
          // Planks drop into place one by one while the land rises out of the clouds.
          land.visible = k > 0;
          land.position.y = -18 * Math.pow(1 - Math.min(1, k * 1.4), 2);
          planks.forEach((p, i) => {
            const at = Math.min(1, Math.max(0, k * 1.6 * planks.length - i * 1.3 - 3));
            p.visible = at > 0;
            p.position.y = -0.15 - (1 - at) * 5;
          });
          button.position.y = k > 0 ? 0.32 : 0.55;
          if (k >= 1) { bridge.open = true; floors.forEach((p) => (p.off = false)); }
        },
      };
      // The switch beside the bridge.
      mesh(new THREE.CylinderGeometry(0.9, 1.05, 0.35, 24), glossy(0x8d7b8f), root, 19.3, 0.18, 3.2);
      const button = mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.35, 24), glossy(0xe0242f), root, 19.3, 0.55, 3.2);
      const wood = glossy(0xb9814a, { roughness: 0.8 });
      for (let i = 0; i < 14; i++) {
        const g = new THREE.Group();
        g.position.set(21.6 + i, 0, 0);
        mesh(new THREE.BoxGeometry(0.92, 0.3, 4.4), wood, g);
        [-2.1, 2.1].forEach((z) => mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.2, 8), wood, g, 0, 0.7, z));
        [-2.1, 2.1].forEach((z) => mesh(new THREE.BoxGeometry(1.02, 0.12, 0.12), wood, g, 0, 1.25, z));
        root.add(g);
        planks.push(g);
      }
      mesh(new THREE.CylinderGeometry(24, 24, 0.5, 64), glossy(0x8fd070), land, CX, -0.27, 0);
      mesh(new THREE.CylinderGeometry(23, 11, 4, 48), glossy(0x9a6b45, { roughness: 0.8 }), land, CX, -2.5, 0);
      const wedge = (a, color) => {
        const m = mesh(arcGeo(0, 23.7, a, a + Math.PI / 2, 0.06), glossy(color, { roughness: 0.85 }), land, CX, 0.02, 0);
        m.castShadow = false;
      };
      wedge(Math.PI, 0xf2f7ff);        // snow: north-west
      wedge(Math.PI / 2, 0xecc979);    // desert: north-east
      wedge(0, 0x9fd68a);              // lake: south-east
      wedge(Math.PI * 1.5, 0x3f9a54);  // forest: south-west
      const at = (dx, dz) => [CX + dx, dz];
      const post = (dx, dz, r, h) => solid(CX + dx, 0, dz, r, h, () => bridge.open);
      const area = (name, dx, dz, color) => {
        const [x, z] = at(dx, dz);
        mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.6, 8), wood, land, x, 1.8, z);
        post(dx, dz, 0.3, 3.6);
        sign(name, x, 4.3, z, color, land);
        spots.push({ type: 'soon', name, x, z, live: () => bridge.open });
      };
      const white = glossy(0xffffff, { roughness: 0.9 }), coal = glossy(0x222222), orange = glossy(0xff8a2a);
      const pine = (dx, dz, s, snowy) => {
        const [x, z] = at(dx, dz);
        mesh(new THREE.CylinderGeometry(0.22 * s, 0.3 * s, s, 8), wood, land, x, 0.5 * s, z);
        [0, 1, 2].forEach((i) => mesh(new THREE.ConeGeometry((1.3 - i * 0.3) * s, 1.4 * s, 12), glossy(snowy && i === 2 ? 0xffffff : snowy ? 0x2f7a68 : 0x1f7a3c), land, x, (1.4 + i * 0.8) * s, z));
        post(dx, dz, 0.45 * s, 3 * s);
      };

      // Snow
      area('❄ Snowy Peaks', -8, -8, '#3d7fc4');
      [[-16, -5], [-6, -17]].forEach(([dx, dz]) => {
        const [x, z] = at(dx, dz);
        [[0.9, 0.8], [0.65, 2.0], [0.45, 2.9]].forEach(([r, y]) => mesh(puff, white, land, x, y, z).scale.setScalar(r));
        [-0.15, 0.15].forEach((k) => mesh(puff, coal, land, x + k, 3.05, z + 0.42).scale.setScalar(0.07));
        mesh(new THREE.ConeGeometry(0.09, 0.45, 8), orange, land, x, 2.9, z + 0.6).rotation.x = Math.PI / 2;
        post(dx, dz, 0.9, 3);
      });
      [[-19, -9, 1.3], [-13, -15, 1.6], [-10, -19, 1.1], [-17, -13, 1], [-3, -20, 1.2]].forEach(([dx, dz, s]) => pine(dx, dz, s, true));
      [[-12, -9, 2], [-4, -13, 1.4]].forEach(([dx, dz, s]) => { const [x, z] = at(dx, dz); mesh(puff, white, land, x, 0, z).scale.set(s * 1.4, s * 0.35, s); });

      // Desert
      area('☀ Sandy Dunes', 8, -8, '#c4862a');
      const cactus = glossy(0x3f9a4a);
      [[6, -17, 1.2], [17, -6, 1], [13, -17, 0.8], [3, -12, 0.9]].forEach(([dx, dz, s]) => {
        const [x, z] = at(dx, dz);
        mesh(new THREE.CylinderGeometry(0.4 * s, 0.4 * s, 3 * s, 12), cactus, land, x, 1.5 * s, z);
        mesh(puff, cactus, land, x, 3 * s, z).scale.setScalar(0.4 * s);
        [-1, 1].forEach((k) => {
          mesh(new THREE.CylinderGeometry(0.22 * s, 0.22 * s, 0.8 * s, 8), cactus, land, x + k * 0.6 * s, 1.5 * s, z).rotation.z = Math.PI / 2;
          mesh(new THREE.CylinderGeometry(0.22 * s, 0.22 * s, 1.1 * s, 8), cactus, land, x + k * 0.95 * s, 2 * s, z);
        });
        post(dx, dz, 0.55 * s, 3 * s);
      });
      [[14, -11, 3.2], [19, -10, 2]].forEach(([dx, dz, s]) => {
        const [x, z] = at(dx, dz);
        mesh(new THREE.ConeGeometry(s, s * 1.3, 4), glossy(0xd9a94f, { roughness: 0.9 }), land, x, s * 0.65, z).rotation.y = Math.PI / 4;
        post(dx, dz, s * 0.75, s);
      });

      // Lake
      area('🌊 Crystal Lake', 6, 7, '#1f7fa8');
      const [wx, wz] = at(12.5, 12);
      mesh(new THREE.CylinderGeometry(7.4, 7.4, 0.1, 40), glossy(0xe8d9a8), land, wx, 0.1, wz);
      mesh(new THREE.CylinderGeometry(6.6, 6.6, 0.12, 40), glossy(0x3fb6e8, { roughness: 0.08, metalness: 0.3 }), land, wx, 0.14, wz);
      post(12.5, 12, 6.7, 1);
      [[-3, -2], [2, 1], [-1, 3.5], [3.5, -2.5]].forEach(([dx, dz]) => {
        mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.08, 16, 1, false, 0.5, 5.5), glossy(0x2f9a4a), land, wx + dx, 0.24, wz + dz);
        mesh(puff, glossy(0xff9ecb), land, wx + dx, 0.42, wz + dz).scale.setScalar(0.18);
      });
      for (let i = 0; i < 18; i++) {
        const a = i * 0.9 + 0.3, x = wx + Math.sin(a) * 7, z = wz + Math.cos(a) * 7;
        mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.3, 6), cactus, land, x, 0.65, z);
        mesh(puff, glossy(0x8a5a32), land, x, 1.35, z).scale.set(0.12, 0.28, 0.12);
      }

      // Forest
      area('🌲 Deep Forest', -8, 8, '#2a7a3a');
      [[-13, 5, 1.4], [-18, 7, 1.7], [-6, 13, 1.3], [-12, 13, 1.9], [-16, 14, 1.2], [-4, 19, 1.6], [-10, 19, 1.4], [-20, 3, 1.1], [-3, 9, 1], [-14, 18, 1.5]].forEach(([dx, dz, s]) => pine(dx, dz, s, false));
      [[-7, 16], [-15, 10], [-11, 6]].forEach(([dx, dz]) => {
        const [x, z] = at(dx, dz);
        mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.5, 8), white, land, x, 0.25, z);
        mesh(puff, glossy(0xe0455e), land, x, 0.55, z).scale.set(0.45, 0.3, 0.45);
      });

      bridge.set(open ? 1 : 0);
    }

    // World map: walk up to a gate to play it, or to the stall to shop.
    function worldMap() {
      disc(0, 0, 0, 22, 0x7fd95f, 0x9a6b45);
      const path = glossy(0xe9d3a0, { roughness: 0.9 });
      const gates = [
        { x: -12, z: -7, color: 0x35b558, css: '#2e9e4c', label: '1 · Sunny Meadows' },
        { x: 0, z: -14, color: 0x6a5acd, css: '#4b3da8', label: '2 · Moonlit Ruins' },
        { x: 12, z: -7, color: 0x6d5a62, css: '#5a3a48', label: "3 · Sunny's Dungeon" },
        { x: -14, z: 7, color: 0x9a7f6a, css: '#7a5a40', label: "4 · Hoggie's Tower" },
      ];
      const trail = (x, z) => {
        for (let i = 1; i < 9; i++) mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.06, 18), path, root, (x * i) / 9, 0.04, 6 + ((z - 6) * i) / 9);
      };
      gates.forEach((gate, n) => {
        trail(gate.x, gate.z);
        const g = new THREE.Group();
        g.position.set(gate.x, 0, gate.z);
        g.rotation.y = Math.atan2(-gate.x, 6 - gate.z);
        root.add(g);
        const mat = glossy(gate.color);
        [-1, 1].forEach((s) => mesh(new THREE.CylinderGeometry(0.5, 0.65, 3.4, 16), mat, g, s * 1.9, 1.7));
        mesh(new THREE.TorusGeometry(1.9, 0.45, 14, 32, Math.PI), mat, g, 0, 3.4);
        const portal = mesh(new THREE.CircleGeometry(1.7, 32), new THREE.MeshBasicMaterial({ color: [0x9fe8ff, 0x2d2166, 0x2a1420, 0xffd9a8][n], side: THREE.DoubleSide }), g, 0, 2.1, -0.1);
        portal.castShadow = false;
        if (n === 2) { const s = Characters.spongeCube(0.9); s.position.set(0, 6.4, 0); g.add(s); }
        g.updateMatrixWorld();
        [-1, 1].forEach((s) => { const p = g.localToWorld(V(s * 1.9, 0, 0)); solid(p.x, 0, p.z, 0.65, 3.4); });
        if (n === 3) {
          mesh(new THREE.CylinderGeometry(0.55, 0.65, 1.3, 14), glossy(0x8d7b8f), g, 0, 6.1);
          mesh(new THREE.ConeGeometry(0.85, 0.9, 14), glossy(0xd1553f), g, 0, 7.2);
        }
        sign(gate.label, gate.x, n >= 2 ? 8.5 : 6.8, gate.z, gate.css);
        spots.push({ type: 'level', level: n, x: gate.x, z: gate.z });
      });
      // The store
      const sx = 11, sz = 7;
      trail(sx, sz);
      const wood = glossy(0xa86b3c, { roughness: 0.8 });
      mesh(new THREE.BoxGeometry(4.4, 1.3, 1.2), wood, root, sx, 0.65, sz);
      [-2.1, 2.1].forEach((dx) => mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.8, 10), wood, root, sx + dx, 1.9, sz - 0.5));
      for (let i = 0; i < 8; i++) mesh(new THREE.BoxGeometry(0.62, 0.18, 2.2), glossy(i % 2 ? 0xffffff : 0xff4f6d), root, sx - 2.17 + i * 0.62, 3.85, sz - 0.1).rotation.x = 0.25;
      [0xff4f6d, 0xffd23f, 0x55d6ff, 0xc9a2ff].forEach((color, i) => mesh(puff, glossy(color), root, sx - 1.5 + i, 1.65, sz).scale.setScalar(0.34));
      sign('STORE', sx, 5.4, sz, '#d1334f');
      [-1.5, 0, 1.5].forEach((dx) => solid(sx + dx, 0, sz, 0.8, 1.3));
      spots.push({ type: 'shop', x: sx, z: sz });

      cloudBank(0xffffff, 0x88aacc);
      // Keep clouds below the land to the east.
      clouds.forEach((c) => { if (c.position.x > 10 && Math.abs(c.position.z) < 50) c.position.y = -16 - Math.random() * 5; });
      eastLand();
      function tree(x, z, s) {
        mesh(new THREE.CylinderGeometry(0.18 * s, 0.26 * s, 1.4 * s, 10), glossy(0x9b6436), root, x, 0.7 * s, z);
        mesh(puff, glossy(0x2fbf6b), root, x, 1.9 * s, z).scale.setScalar(0.9 * s);
        solid(x, 0, z, 0.3 * s + 0.1, 2.5 * s);
      }
      [[-19, 4, 1.6], [-16, 12, 1.2], [-7, 18, 1.4], [7, 18, 1.2], [-18, -9, 1.3], [17, -11, 1.5], [-6, -19, 1.7], [6, -19, 1.4], [19, 8, 1.1]].forEach((t) => tree(...t));
      sprinkle([{ x: 0, y: 0, z: 0, w: 30, d: 30 }, { x: 0, y: 0, z: 0, w: 30, d: 30 }], [0xff6fae, 0xffffff, 0xffd23f], 0.06, 0.13);
    }

    (hub ? worldMap : [meadows, ruins, dungeon, towerLevel][level])();
    // Coins needed for the third star: a bit over half of what's in the level.
    const coinGoal = Math.floor(((coins.length + enemies.length * 4 + crates.length * 3) * 0.55) / 10) * 10;

    function removeShot(i) {
      root.remove(shots[i].m, shots[i].mark);
      shots.splice(i, 1);
    }

    // Damage an enemy from a punch, spin or stomp.
    function hit(e, from, fx, sword) {
      if (!e.alive || e.stun > 0 || e.faded || e.armored) return false;
      if (e.boss) return hitBoss(e, fx);
      e.hp = sword ? 0 : e.hp - 1;
      e.stun = 0.35;
      e.knock.set(e.pos.x - from.x, 0, e.pos.z - from.z).normalize().multiplyScalar(9);
      if (e.hp <= 0) {
        e.alive = false;
        e.gone = 0.3;
        if (e.ring) e.ring.visible = false;
        burst(e.pos, e.kind === 'brute' || e.kind === 'skeleton' ? 8 : e.kind === 'spitter' ? 6 : level ? 5 : 4);
        fx.kill(e);
      } else fx.thud(e);
      return true;
    }
    function hitBoss(e, fx) {
      if (!e.active) return false;
      e.hp--;
      e.stun = 0.8;
      if (e.hp <= 0) {
        e.alive = false;
        e.gone = 0.6;
        wave.visible = false;
        burst(e.pos, 30);
        if (e.kind === 'hoggie') {
          // She doesn't pop: she scampers off, and the sun comes up.
          e.flee = 0;
          dawn = true;
        }
        goal.off = false;
        goal.obj.visible = ring.visible = true;
        fx.kill(e);
        fx.bossDown(e);
      } else fx.thud(e);
      return true;
    }
    function smash(c, fx) {
      if (!c.alive) return;
      c.alive = false;
      c.g.visible = false;
      burst(c.pos, 3);
      fx.smash(c);
    }

    function rescue(f, fx) {
      if (f.saved) return;
      f.saved = true;
      f.bubble.visible = f.beam.visible = false;
      fx.rescue(f);
    }

    function updateBoss(e, dt, t, player, fx) {
      const dx = player.pos.x - e.pos.x, dz = player.pos.z - e.pos.z, dist = Math.hypot(dx, dz);
      const inArena = Math.hypot(player.pos.x - e.plat.x, player.pos.z - e.plat.z) < e.plat.r - 0.5 && player.pos.y > e.plat.y - (e.plat.wake || 1);
      if (!e.active && inArena) { e.active = true; e.timer = 1.6; fx.sound('roar'); fx.bossIntro(); e.woken = true; }
      e.stun = Math.max(0, e.stun - dt);
      const rage = e.hp <= 5 ? 1.3 : 1;
      e.timer -= dt * rage;
      e.mats.forEach((m) => (m.emissiveIntensity = e.stun > 0.5 ? 0.6 : 0));
      e.inner.position.set(0, 0, 0);
      e.inner.rotation.set(0, 0, 0);
      e.inner.scale.set(1, 1, 1);
      e.harmless = e.armored = false;
      if (!e.active) return;
      const face = () => (e.g.rotation.y = Math.atan2(dx, dz));
      const move = (vx, vz, speed) => { e.pos.x += vx * speed * dt; e.pos.z += vz * speed * dt; };

      // Shockwave from a stomp: jump over it.
      if (e.ripple !== undefined) {
        e.ripple += dt * 9;
        wave.visible = true;
        wave.scale.set(e.ripple, e.ripple, 1.6);
        wave.position.set(e.slamX, e.plat.y + 0.2, e.slamZ);
        const d = Math.hypot(player.pos.x - e.slamX, player.pos.z - e.slamZ);
        if (Math.abs(d - e.ripple) < 0.5 && player.pos.y < e.plat.y + 0.55) fx.hurt(V(e.slamX, e.plat.y, e.slamZ));
        if (e.ripple > 11) { delete e.ripple; wave.visible = false; }
      }

      if (e.state === 'idle') {
        face();
        if (dist > 3.4) move(dx / dist, dz / dist, 2.6 * rage);
        e.inner.position.y = Math.abs(Math.sin(t * 6)) * 0.25;
        if (e.timer <= 0) {
          const attack = e.attacks[e.next++ % e.attacks.length];
          e.state = attack + 'Ready';
          e.timer = attack === 'stomp' ? 0.6 : 0.85;
          fx.sound('roar');
        }
      } else if (e.state === 'stompReady') {
        face();
        e.inner.scale.set(1.15, 0.7, 1.15);
        if (e.timer <= 0) {
          e.state = 'stomp';
          e.timer = 1;
          e.fromX = e.pos.x; e.fromZ = e.pos.z;
          e.toX = player.pos.x; e.toZ = player.pos.z;
        }
      } else if (e.state === 'stomp') {
        const k = Math.min(1, 1 - e.timer);
        e.pos.x = e.fromX + (e.toX - e.fromX) * k;
        e.pos.z = e.fromZ + (e.toZ - e.fromZ) * k;
        e.inner.position.y = Math.sin(k * Math.PI) * 6;
        if (e.timer <= 0) {
          e.slamX = e.pos.x; e.slamZ = e.pos.z; e.ripple = 1.8;
          fx.sound('slam'); fx.quake();
          if (dist < 2.3 && player.pos.y < e.plat.y + 1.5) fx.hurt(e.pos);
          e.state = 'tired'; e.timer = 2.2;
        }
      } else if (e.state === 'pushReady') {
        face();
        e.inner.position.x = Math.sin(t * 60) * 0.14;
        e.inner.rotation.x = -0.25;
        if (e.timer <= 0) { e.state = 'push'; e.timer = e.kind === 'hoggie' ? 1.3 : 0.75; e.dir.set(dx, 0, dz).normalize(); }
      } else if (e.state === 'push') {
        e.inner.rotation.x = 0.35;
        // Hoggie steers toward you a little as she rolls.
        if (e.kind === 'hoggie' && dist > 3) e.dir.lerp(V(dx / dist, 0, dz / dist), Math.min(1, dt * 1.8)).normalize();
        if (e.kind === 'hoggie') face();
        move(e.dir.x, e.dir.z, e.kind === 'hoggie' ? 11.5 * rage : 14);
        if (e.timer <= 0) { e.state = 'tired'; e.timer = 1.8; }
      } else if (e.state === 'spinReady') {
        e.g.rotation.y += dt * 4 * (1 - e.timer);
        e.inner.scale.set(0.9, 1.1, 0.9);
        if (e.timer <= 0) { e.state = 'spin'; e.timer = 2.4; }
      } else if (e.state === 'spin') {
        e.armored = true;
        e.g.rotation.y += dt * 17;
        move(dx / (dist || 1), dz / (dist || 1), 4.2 * rage);
        if (dist < 2.9 && player.pos.y < e.plat.y + 2.4) fx.hurt(e.pos);
        if (e.timer <= 0) { e.state = 'tired'; e.timer = 2.6; }
      } else if (e.state === 'quillsReady') {
        face();
        e.inner.scale.set(1.2, 0.8, 1.2);
        if (e.timer <= 0) { e.state = 'quills'; e.timer = 0.9; e.volley = 0; }
      } else if (e.state === 'quills') {
        // Two fans of spikes, shot straight at you: jump them or slip between.
        face();
        if (e.volley === 0 || (e.volley === 1 && e.timer < 0.45)) {
          const aim = Math.atan2(dx, dz) + (e.volley ? 0.13 : 0);
          for (let i = -2; i <= 2; i++) spike(e, aim + i * 0.26, fx);
          e.volley++;
        }
        if (e.timer <= 0) { e.state = 'tired'; e.timer = 2.2; }
      } else if (e.state === 'tired') {
        e.harmless = true;
        e.inner.rotation.z = Math.sin(t * 5) * 0.14;
        e.inner.scale.set(1.04, 0.92, 1.04);
        if (e.timer <= 0) { e.state = 'idle'; e.timer = 1.3; }
      }
      const rolling = e.state === 'push' || (e.state === 'idle' && dist > 3.4) || e.state === 'spin';
      // Hoggie curls up and rolls instead of shoving.
      if (e.kind === 'hoggie' && e.state === 'push') {
        const a = t * 18, h = 1.68;
        e.inner.rotation.x = a;
        e.inner.position.set(0, h - h * Math.cos(a), -h * Math.sin(a));
      }
      if (rolling && e.wheels) e.wheels.forEach((q) => (q.rotation.x += dt * (e.state === 'push' ? 22 : 9)));
      if (e.arms) e.arms.forEach((arm, i) => {
        const side = i ? 1 : -1;
        const x = e.state === 'push' ? -0.35 : e.state === 'pushReady' ? 0.5 : e.state === 'tired' ? 0.45 : 0;
        const z = e.state === 'spin' ? side * 1.3 : e.state === 'stompReady' || e.state === 'stomp' ? side * 1.9 : 0;
        arm.rotation.set(x, 0, z);
      });
      // Stay inside the arena.
      const ox = e.pos.x - e.plat.x, oz = e.pos.z - e.plat.z, o = Math.hypot(ox, oz), max = e.plat.r - 2.4;
      if (o > max) { e.pos.x = e.plat.x + (ox / o) * max; e.pos.z = e.plat.z + (oz / o) * max; }
    }

    function updateBat(e, dt, t, player, fx, near) {
      e.wings.forEach((w, i) => (w.rotation.z = Math.sin(t * (e.state === 'idle' ? 11 : 22)) * (i ? 0.6 : -0.6)));
      const dx = player.pos.x - e.pos.x, dz = player.pos.z - e.pos.z;
      if (e.state === 'windup') {
        e.mat.emissiveIntensity = Math.sin(t * 34) > 0 ? 0.45 : 0;
        if (e.timer <= 0) {
          e.state = 'swoop';
          e.timer = 0.7;
          e.dir.set(player.pos.x, player.pos.y + 0.1, player.pos.z).sub(e.pos).divideScalar(0.55);
          fx.sound('rustle');
        }
      } else if (e.state === 'swoop') {
        e.pos.addScaledVector(e.dir, dt);
        e.pos.y = Math.max(e.pos.y, e.plat.y);
        if (e.timer <= 0) { e.state = 'return'; e.timer = 1.4; }
      } else {
        const tx = e.home.x + Math.cos(t * 0.9 + e.seed) * 1.8, tz = e.home.z + Math.sin(t * 0.9 + e.seed) * 1.8;
        const k = Math.min(1, dt * 1.8);
        e.pos.x += (tx - e.pos.x) * k;
        e.pos.y += (e.home.y + Math.sin(t * 3 + e.seed) * 0.2 - e.pos.y) * k;
        e.pos.z += (tz - e.pos.z) * k;
        e.g.rotation.y = Math.atan2(dx, dz);
        if (e.state === 'return' && e.timer <= 0) { e.state = 'idle'; e.timer = 0.8; }
        else if (e.state === 'idle' && near && e.timer <= 0) { e.state = 'windup'; e.timer = 0.65; }
      }
    }

    function updateEnemy(e, dt, t, player, fx) {
      if (e.boss && e.alive) return updateBoss(e, dt, t, player, fx);
      if (e.flee !== undefined) {
        // Run for the edge, hop over the wall and disappear.
        e.flee += dt;
        const away = Math.atan2(e.pos.x - player.pos.x, e.pos.z - player.pos.z);
        e.pos.x += Math.sin(away) * dt * 7;
        e.pos.z += Math.cos(away) * dt * 7;
        e.g.rotation.y = away;
        e.inner.rotation.set(0, 0, 0);
        e.inner.scale.set(1, 1, 1);
        e.mats.forEach((m) => (m.emissiveIntensity = 0));
        const off = Math.hypot(e.pos.x, e.pos.z) - 10;
        e.inner.position.y = off > 0 ? off * 2 - off * off * 0.25 : Math.abs(Math.sin(e.flee * 11)) * 0.7;
        e.g.visible = e.flee < 2.6;
        return;
      }
      if (!e.alive) {
        e.gone -= dt;
        e.g.scale.multiplyScalar(Math.max(0, 1 - dt * 9));
        if (e.gone <= 0) e.g.visible = false;
        return;
      }
      const dx = player.pos.x - e.pos.x, dz = player.pos.z - e.pos.z;
      const dist = Math.hypot(dx, dz), dy = player.pos.y - e.plat.y;
      const near = dist < 9 && dy > -1.5 && dy < 4;
      e.stun = Math.max(0, e.stun - dt);
      e.timer -= dt;
      e.mat.emissiveIntensity = e.stun > 0 ? 0.8 : 0;
      e.inner.scale.set(1, 1, 1);
      e.inner.position.y = 0;

      if (e.kind === 'ghost') {
        e.faded = (t + e.seed) % 4.2 > 2.7;
        e.mat.opacity = e.faded ? 0.22 : 0.95;
        e.inner.position.y = 0.2 + Math.sin(t * 3 + e.seed) * 0.15;
      }

      if (e.stun > 0) {
        e.pos.addScaledVector(e.knock, dt);
        e.knock.multiplyScalar(1 - dt * 6);
        e.state = 'idle';
      } else if (e.kind === 'slime') {
        // Hops toward you, pausing to wobble between jumps.
        if (e.state === 'hop') {
          const k = 1 - e.timer / 0.6;
          e.pos.addScaledVector(e.dir, (near ? 4.6 : 1.6) * dt);
          e.inner.position.y = Math.sin(Math.min(1, k) * Math.PI) * 1.3;
          if (e.timer <= 0) { e.state = 'idle'; e.timer = 0.55; }
        } else {
          e.inner.scale.set(1 + Math.sin(t * 9) * 0.07, 1 - Math.sin(t * 9) * 0.07, 1);
          if (e.timer <= 0) {
            const tx = near ? player.pos.x : e.home.x + Math.cos(t + e.seed) * 2, tz = near ? player.pos.z : e.home.z + Math.sin(t + e.seed) * 2;
            e.dir.set(tx - e.pos.x, 0, tz - e.pos.z).normalize();
            e.g.rotation.y = Math.atan2(e.dir.x, e.dir.z);
            e.state = 'hop';
            e.timer = 0.6;
          }
        }
      } else if (e.kind === 'skeleton' && e.state === 'idle' && near && dist > 4.5 && e.timer <= 0) {
        e.g.rotation.y = Math.atan2(dx, dz);
        e.timer = 2.6;
        lob(e, player.pos, fx, 0xf2ecd8);
      } else if (e.kind === 'bat') {
        updateBat(e, dt, t, player, fx, near);
      } else if (e.kind === 'spitter') {
        if (near || dist < 13) e.g.rotation.y = Math.atan2(dx, dz);
        if (e.timer < 0.55 && dist < 13 && dy > -1.5) {
          const k = 1 + (0.55 - Math.max(0, e.timer)) * 0.5;
          e.inner.scale.set(k, 2 - k, k);
          e.mat.emissiveIntensity = Math.sin(t * 30) > 0 ? 0.35 : 0;
        }
        if (e.timer <= 0) {
          e.timer = level ? 2.3 : 2.8;
          if (dist < 13 && dy > -1.5 && dy < 4) lob(e, player.pos, fx);
        }
      } else if (e.state === 'fuse') {
        const k = 1 + (1.2 - e.timer) * 0.3;
        e.inner.scale.set(k, k, k);
        e.mat.emissiveIntensity = Math.sin(t * (20 + (1.2 - e.timer) * 30)) > 0 ? 0.6 : 0;
        if (e.timer <= 0) {
          e.alive = false;
          e.gone = 0.25;
          e.ring.visible = false;
          fx.boom(e.pos);
          if (dist < 2.8 && Math.abs(dy) < 2.4) fx.hurt(e.pos);
        }
      } else if (e.state === 'windup') {
        // Telegraph: squash and flash so the player can jump or sidestep.
        e.inner.scale.set(1.2, 0.7, 1.2);
        e.mat.emissiveIntensity = Math.sin(t * 34) > 0 ? 0.45 : 0;
        if (e.timer <= 0) { e.state = 'lunge'; e.timer = 0.38; }
      } else if (e.state === 'lunge') {
        e.pos.addScaledVector(e.dir, dt * 10);
        e.inner.position.y = Math.sin((1 - e.timer / 0.38) * Math.PI) * 0.6;
        if (e.timer <= 0) { e.state = 'rest'; e.timer = 0.9; }
      } else if (e.state === 'rest') {
        if (e.timer <= 0) e.state = 'idle';
      } else {
        let tx = e.home.x + Math.cos(t * 0.6 + e.home.x) * 2, tz = e.home.z + Math.sin(t * 0.6 + e.home.x) * 2, speed = 1.4;
        if (near) { tx = player.pos.x; tz = player.pos.z; speed = { brute: 2.4, ghost: 2.6, bomb: 3.6, spider: 4.6, skeleton: 2.4 }[e.kind] || 3.2; }
        e.dir.set(tx - e.pos.x, 0, tz - e.pos.z);
        const len = e.dir.length();
        if (len > 0.15) {
          e.dir.divideScalar(len);
          e.pos.addScaledVector(e.dir, speed * dt);
          e.g.rotation.y = Math.atan2(e.dir.x, e.dir.z);
          if (e.kind !== 'ghost') e.inner.position.y = Math.abs(Math.sin(t * 8)) * 0.16;
        }
        if (near && e.kind === 'bomb' && dist < 2.3 && Math.abs(dy) < 1.5) {
          e.state = 'fuse';
          e.timer = 1.2;
          e.ring.visible = true;
          fx.sound('rustle');
        } else if (near && ['grump', 'brute', 'spider', 'skeleton'].includes(e.kind) && dist < 2.6 && Math.abs(dy) < 1.5) {
          e.state = 'windup';
          e.timer = e.kind === 'spider' ? 0.4 : 0.6;
          e.dir.set(dx, 0, dz).normalize();
          e.g.rotation.y = Math.atan2(dx, dz);
        }
      }
      // Never leave the home island.
      const p = e.plat, m = e.radius;
      if (p.type === 'arc') {
        const r = Math.min(p.r1 - m, Math.max(p.r0 + m, Math.hypot(e.pos.x, e.pos.z)));
        const half = (p.a1 - p.a0) / 2, mid = p.a0 + half, at = Math.atan2(e.pos.x, e.pos.z);
        const off = Math.atan2(Math.sin(at - mid), Math.cos(at - mid)), room = Math.max(0, half - m / r);
        const q = mid + Math.min(room, Math.max(-room, off));
        e.pos.x = Math.sin(q) * r;
        e.pos.z = Math.cos(q) * r;
      } else {
        e.pos.x = Math.min(p.x + p.w / 2 - m, Math.max(p.x - p.w / 2 + m, e.pos.x));
        e.pos.z = Math.min(p.z + p.d / 2 - m, Math.max(p.z - p.d / 2 + m, e.pos.z));
      }
      if (e.ring) e.ring.position.set(e.pos.x, p.y + 0.1, e.pos.z);
    }

    function spike(e, angle, fx) {
      const m = mesh(new THREE.ConeGeometry(0.2, 0.9, 10), glossy(0x5c4a3e, { emissive: 0x6a3a1a, emissiveIntensity: 0.6 }), root);
      const vel = V(Math.sin(angle) * 13, 0, Math.cos(angle) * 13);
      m.position.set(e.pos.x + Math.sin(angle) * 1.5, e.plat.y + 0.75, e.pos.z + Math.cos(angle) * 1.5);
      m.quaternion.setFromUnitVectors(V(0, 1, 0), vel.clone().normalize());
      const mark = new THREE.Object3D();
      root.add(mark);
      shots.push({ m, mark, vel, age: 0, G: 0, floor: e.plat.y, life: 1.7, quiet: true });
      fx.sound('shoot');
    }
    function lob(e, target, fx, color = 0x9cff3d) {
      const from = V(e.pos.x, e.pos.y + 1.6, e.pos.z), to = V(target.x, e.plat.y, target.z), T = 1.15, G = 18;
      const vel = V((to.x - from.x) / T, (to.y - from.y + 0.5 * G * T * T) / T, (to.z - from.z) / T);
      const m = mesh(new THREE.SphereGeometry(0.33, 14, 10), glossy(color, { emissive: color, emissiveIntensity: 0.3 }), root);
      m.position.copy(from);
      const mark = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.85, 28), new THREE.MeshBasicMaterial({ color: 0xff2d4a, transparent: true, opacity: 0.8 }));
      mark.rotation.x = -Math.PI / 2;
      mark.position.set(to.x, to.y + 0.08, to.z);
      root.add(mark);
      shots.push({ m, mark, vel, age: 0, G, floor: to.y });
      fx.sound('shoot');
    }

    function updatePlatforms(dt, t, player, fx) {
      platforms.forEach((p) => {
        if (p.move) {
          const [x, y, z] = p.move(t);
          p.dx = x - p.x; p.dy = y - p.y; p.dz = z - p.z;
          p.x = x; p.y = y; p.z = z;
          p.obj.position.set(x, y, z);
        } else if (p.blink !== undefined) {
          const c = (((t - p.blink) % 5) + 5) % 5;
          p.off = c > 3.8;
          p.left = 3.8 - c;
          p.obj.visible = !p.off && !(c > 2.9 && Math.sin(t * 30) > 0);
        } else if (p.crumble !== undefined) {
          if (!p.crumble && player.ground === p) { p.crumble = 0.001; fx.sound('crumble'); }
          if (p.crumble) p.crumble += dt;
          const fallen = p.crumble - 0.8;
          p.off = fallen > 0;
          p.obj.position.set(p.x + (p.crumble && !p.off ? Math.sin(t * 60) * 0.07 : 0), p.y - (p.off ? fallen * fallen * 18 : 0), p.z);
          p.obj.visible = fallen < 0.8;
          if (p.crumble > 3.8) p.crumble = 0;
        }
      });
    }

    function update(dt, t, player, fx) {
      updatePlatforms(dt, t, player, fx);
      friends.forEach((f, i) => {
        if (f.saved) return;
        // Trapped: bob gently, turn toward the player and call out when close.
        const bob = Math.sin(t * 2 + i * 2) * 0.12;
        f.g.position.y = f.bubble.position.y - 0.65;
        f.g.rotation.y = Math.atan2(player.pos.x - f.pos.x, player.pos.z - f.pos.z);
        f.bubble.scale.setScalar(1 + Math.sin(t * 3 + i) * 0.03);
        f.g.children[0].position.y = bob;
        if (!f.noticed && Math.hypot(player.pos.x - f.pos.x, player.pos.z - f.pos.z) < 14 && Math.abs(player.pos.y - f.pos.y) < 4) { f.noticed = true; fx.notice(f); }
      });
      updateQuest(dt, t, player, fx);
      updateAxe(t, player, fx);
      nearHidden.forEach((m) => (m.visible = Math.hypot(m.position.x - player.pos.x, m.position.z - player.pos.z) > 11 || Math.abs(m.position.y - player.pos.y) > 7));
      if (deckMats.length) deckMats.forEach((m) => (m.opacity = player.pos.y > tower.top - 0.3 ? 1 : 0.22));
      if (dawn) {
        dawnT = Math.min(1, dawnT + dt / 3.5);
        dome.material.opacity = dawnT;
        dome.userData.stars.material.opacity = 1 - dawnT;
        sunDisc.material.opacity = dawnT;
        sunDisc.position.y = tower.top - 30 + 42 * dawnT;
      }
      clouds.forEach((c, i) => (c.position.y += Math.sin(t * 0.5 + i) * dt * 0.3));
      if (ring) ring.rotation.y = t;
      spikes.forEach((s) => {
        const c = (t + s.delay) % 2.8;
        const up = c > 1.8;
        s.teeth.position.y = s.y + (up ? 0 : c > 1.35 ? -0.52 : -0.8);
        if (up && Math.abs(player.pos.x - s.x) < s.width / 2 + 0.3 && Math.abs(player.pos.z - s.z) < 0.85 && player.pos.y < s.y + 0.55 && player.pos.y > s.y - 0.5) fx.hurt(V(s.x, s.y, s.z + (player.pos.z > s.z ? -1 : 1)));
      });
      if (padMesh) padMesh.scale.y += (1 - padMesh.scale.y) * Math.min(1, dt * 8);
      enemies.forEach((e) => updateEnemy(e, dt, t, player, fx));

      bars.forEach((b) => {
        b.angle += b.speed * dt;
        b.arm.rotation.y = b.angle;
        // Distance from the player to the bar segment, in the XZ plane.
        const ax = Math.cos(b.angle), az = -Math.sin(b.angle);
        const rx = player.pos.x - b.pos.x, rz = player.pos.z - b.pos.z;
        const k = Math.max(-b.len, Math.min(b.len, rx * ax + rz * az));
        const rel = player.pos.y - b.pos.y;
        if (Math.hypot(rx - ax * k, rz - az * k) < 0.55 && rel > -0.8 && rel < 0.85) fx.hurt(V(b.pos.x + ax * k, b.pos.y, b.pos.z + az * k));
      });

      pendulums.forEach((p) => {
        const a = Math.sin(t * 1.9 + p.phase) * 0.85;
        p.pivot.rotation.z = a;
        const bx = p.x + Math.sin(a) * 5, by = p.y + 6 - Math.cos(a) * 5;
        if (Math.hypot(player.pos.x - bx, player.pos.y + 0.7 - by, player.pos.z - p.z) < 1.3) fx.hurt(V(bx, by, p.z + (player.pos.z > p.z ? -0.5 : 0.5)));
      });

      geysers.forEach((g) => {
        const c = (t + g.delay) % 3.6, warn = c > 1.6 && c <= 2.5, fire = c > 2.5;
        g.glow.visible = fire || (warn && Math.sin(t * 24) > 0);
        g.flame.visible = fire;
        if (fire) g.flame.scale.set(1, 0.85 + Math.sin(t * 40) * 0.12, 1);
        if (fire && Math.hypot(player.pos.x - g.x, player.pos.z - g.z) < 0.95 && player.pos.y > g.y - 0.5 && player.pos.y < g.y + 3) fx.hurt(V(g.x, g.y, g.z));
      });

      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i];
        s.age += dt;
        s.vel.y -= s.G * dt;
        s.m.position.addScaledVector(s.vel, dt);
        s.mark.scale.setScalar(1 + Math.sin(t * 20) * 0.1);
        const p = s.m.position;
        if (Math.hypot(p.x - player.pos.x, p.z - player.pos.z) < 0.75 && Math.abs(p.y - (player.pos.y + 0.8)) < 1) { fx.hurt(p); removeShot(i); }
        else if ((p.y <= s.floor && s.vel.y < 0) || s.age > (s.life || 3)) { if (!s.quiet) fx.splat(p); removeShot(i); }
      }

      for (let i = coins.length - 1; i >= 0; i--) {
        const c = coins[i];
        if (c.taken) continue;
        const p = c.m.position;
        c.m.rotation.y = t * 3 + p.z;
        const dx = player.pos.x - p.x, dy = player.pos.y + 0.8 - p.y, dz = player.pos.z - p.z;
        const dist = Math.hypot(dx, dy, dz);
        if (c.fly) {
          c.fly.age += dt;
          if (c.fly.age < 0.35) { c.fly.v.y -= 22 * dt; p.addScaledVector(c.fly.v, dt); }
          else p.addScaledVector(V(dx, dy, dz).normalize(), Math.min(dist, (10 + c.fly.age * 18) * dt));
        }
        if (dist < 1.1 && (!c.fly || c.fly.age > 0.3)) {
          c.taken = true;
          c.m.visible = false;
          fx.coin(p);
        }
      }
    }

    // After a death: remove projectiles and put fallen tiles back.
    function reset() {
      while (shots.length) removeShot(0);
      platforms.forEach((p) => { if (p.crumble !== undefined) p.crumble = 0; });
      // The boss goes home and gets all his health back.
      if (boss && boss.alive) {
        boss.active = false;
        boss.state = 'idle';
        boss.stun = 0;
        boss.hp = boss.max;
        boss.timer = 2;
        boss.next = 0;
        boss.pos.copy(boss.home);
        boss.g.rotation.y = 0;
        delete boss.ripple;
        wave.visible = false;
      }
    }
    function dispose() { scene.remove(root); }

    return { level, bridge, spots, solids, tower, quest, chop, axe, get dawn() { return dawnT; }, get boss() { return boss; }, theme: themes[hub ? 0 : level], platforms, coins, enemies, crates, checkpoints, friends, rescue, actors, coinGoal, pad, padMesh, goal, spawn: tower ? V(0, 0, 10.5) : V(0, 0, hub || !level ? 6 : 4), spawnYaw: tower ? Math.PI / 2 : Math.PI, update, hit, smash, reset, dispose };
  }

  return { build, themes };
})();
