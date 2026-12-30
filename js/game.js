// Player physics, camera, input, menus and the main loop.
(() => {
  const $ = (id) => document.getElementById(id);
  if (!window.THREE) { $('title').classList.add('hidden'); $('error').classList.remove('hidden'); return; }

  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const GRAVITY = 32;

  const renderer = new THREE.WebGLRenderer({ canvas: $('game'), antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x6ec6ff);
  scene.fog = new THREE.Fog(0x9fd9ff, 45, 140);
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 400);
  const hemi = new THREE.HemisphereLight(0xdff2ff, 0x8a6fb0, 0.85);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2d8, 0.95);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 70 });
  sun.shadow.bias = -0.0005;
  scene.add(sun, sun.target);

  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  function applyTheme(t) {
    scene.background.set(t.sky);
    scene.fog.color.set(t.fog);
    hemi.color.set(t.hemiSky);
    hemi.groundColor.set(t.hemiGround);
    hemi.intensity = t.hemi;
    sun.color.set(t.sunColor);
    sun.intensity = t.sun;
  }

  const DAWN = { sky: 0xffb888, fog: 0xffc9a8, hemiSky: 0xffe8cc, hemiGround: 0xa87078, hemi: 1, sunColor: 0xffd090, sun: 1.1 };
  const tint = new THREE.Color();
  function blendTheme(from, to, k) {
    const mix = (colour, a, b) => colour.set(a).lerp(tint.set(b), k);
    mix(scene.background, from.sky, to.sky);
    mix(scene.fog.color, from.fog, to.fog);
    mix(hemi.color, from.hemiSky, to.hemiSky);
    mix(hemi.groundColor, from.hemiGround, to.hemiGround);
    mix(sun.color, from.sunColor, to.sunColor);
    hemi.intensity = from.hemi + (to.hemi - from.hemi) * k;
    sun.intensity = from.sun + (to.sun - from.sun) * k;
  }

  // Soft blob under the hero so landings are easy to judge.
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.55, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2;
  scene.add(blob);

  // --- Particles ---
  const bits = [];
  const bitGeo = new THREE.SphereGeometry(0.12, 8, 6);
  const bitMats = {};
  function spray(pos, color, n = 10, speed = 5, up = 4) {
    const mat = bitMats[color] || (bitMats[color] = new THREE.MeshBasicMaterial({ color }));
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(bitGeo, mat);
      m.position.copy(pos);
      scene.add(m);
      bits.push({ m, life: 0.4 + Math.random() * 0.5, v: V((Math.random() - 0.5) * speed * 2, Math.random() * up + up * 0.3, (Math.random() - 0.5) * speed * 2) });
    }
  }
  // Soft puffs that swell as they fade: farts, flying leaves or a breeze off the blanket.
  const puffGeo = new THREE.SphereGeometry(0.2, 12, 9);
  function puffs(n, colors, { y = 0.35, back = 0.45, spread = 1, fall = 2, size = 1, flat = 1 } = {}) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(puffGeo, new THREE.MeshBasicMaterial({ color: colors[Math.floor(Math.random() * colors.length)], transparent: true, opacity: 0.75, depthWrite: false }));
      const bx = -Math.sin(P.yaw), bz = -Math.cos(P.yaw);
      m.position.set(P.pos.x + bx * back, P.pos.y + y, P.pos.z + bz * back);
      scene.add(m);
      const life = 0.45 + Math.random() * 0.35;
      bits.push({ m, gas: true, life, max: life, size, flat, v: V(bx * 2 + (Math.random() - 0.5) * 2 * spread, -Math.random() * fall - fall * 0.6, bz * 2 + (Math.random() - 0.5) * 2 * spread) });
    }
  }
  // Each hero glides their own way.
  const abilities = {
    fart: { bar: '#b6e34f', every: 0.16, start: 'fart', loop: 'toot', burst: () => puffs(9, [0xb6e34f, 0x8fc93a]), trail: () => puffs(2, [0xb6e34f, 0x8fc93a]) },
    copter: { bar: '#4fd69a', every: 0.09, start: 'spinup', loop: 'chop', burst: () => puffs(12, [0x2aa673, 0x8cbf55], { y: 1.9, back: 0, spread: 5, fall: 0.6, size: 0.6, flat: 0.3 }), trail: () => puffs(2, [0x2aa673, 0x8cbf55], { y: 2, back: 0, spread: 4, fall: 0.5, size: 0.45, flat: 0.3 }) },
    blanket: { bar: '#ffd9a8', every: 0.22, start: 'flap', loop: 'rustle', burst: () => puffs(10, [0xffffff, 0xf3e2c8], { y: 0.3, back: 0, spread: 4, fall: 1 }), trail: () => puffs(2, [0xffffff, 0xf3e2c8], { y: 0.15, back: 0.5, spread: 2.5, fall: 1.2, size: 0.6 }) },
    // Dashes: a short burst forward instead of a glide.
    rush: { dash: true, bar: '#ff5a4a', every: 0.04, start: 'spinup', loop: 'chop', burst: () => puffs(12, [0xffd23f, 0xff6a2a], { y: 0.2, back: 0.6, spread: 3, fall: 0.5, size: 0.6 }), trail: () => puffs(2, [0xffd23f, 0xff6a2a, 0xffffff], { y: 0.15, back: 0.6, spread: 1, fall: 0.3, size: 0.45 }) },
    roll: { dash: true, bar: '#e0a45a', every: 0.04, start: 'spin', loop: 'rustle', burst: () => puffs(12, [0xd8c8a8, 0xb59872], { y: 0.2, back: 0.6, spread: 3, fall: 0.5, size: 0.7 }), trail: () => puffs(2, [0xd8c8a8, 0xb59872], { y: 0.2, back: 0.6, spread: 1.5, fall: 0.4, size: 0.55 }) },
  };

  function updateBits(dt) {
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i];
      b.life -= dt;
      if (b.gas) {
        b.v.multiplyScalar(1 - dt * 3);
        const k = (0.6 + (1 - b.life / b.max) * 1.8) * b.size;
        b.m.scale.set(k, k * b.flat, k);
        b.m.material.opacity = Math.max(0, b.life / b.max) * 0.75;
      } else {
        b.v.y -= 14 * dt;
        b.m.scale.setScalar(Math.min(1, b.life * 2.5));
      }
      b.m.position.addScaledVector(b.v, dt);
      if (b.life <= 0) { scene.remove(b.m); bits.splice(i, 1); }
    }
  }

  // --- State ---
  let mode = 'title', world = null, hero = null, heroIndex = 0, P = null, time = 0, coinCount = 0, kills = 0, toastT = 0, shake = 0, winT = 0;
  let level = 0, deaths = 0, saved = [], trail = [], finishTime = 0, entry = null, rec = [], recLen = 0, replay = null;
  let camYaw = 0, camPitch = 0.34, camSnap = true;
  let hogBonus = false, slowT = 0, worldTime = 0, near = null, focusAt = 0, boughtNote = '';

  // Points to spend, items owned and whether Sunny has been beaten, kept in this browser.
  const SAVE = 'plushPlanet.save';
  const save = { wallet: 0, items: { heart: 0, slow: 0, sword: 0, shield: 0 }, sunny: false, hoggie: '', axe: false, bridge: false };
  try {
    const old = JSON.parse(localStorage.getItem(SAVE)) || {};
    Object.assign(save, old, { items: { ...save.items, ...old.items } });
  } catch (e) { /* storage blocked: keep progress for this visit */ }
  const persist = () => { try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch (e) { /* not kept */ } };

  const ITEMS = [
    { id: 'heart', icon: '💗', name: 'Extra Heart', price: 5000, info: 'One more heart for this level (up to 6).' },
    { id: 'slow', icon: '⏳', name: 'Time Slower', price: 4000, info: 'Slows the world and your timer for 10 seconds.' },
    { id: 'sword', icon: '🗡️', name: 'Sword', price: 8000, info: 'One hit beats any enemy, 6 times. Not Sunny.' },
    { id: 'shield', icon: '🛡️', name: 'Shield', price: 6000, info: 'Soaks up 4 enemy hits.' },
  ];
  const FRIENDS = { elephant: 'Da Xiang', bear: 'Xiong Xiong', lamb: 'Yang Yang' };
  const camFocus = V();

  function toast(text, secs = 2) {
    $('toast').textContent = text;
    $('toast').classList.add('show');
    toastT = secs;
  }

  const fx = {
    sound: (n) => Sound.play(n),
    coin(p) { coinCount++; Sound.play('coin'); spray(p, 0xffe680, 4, 2, 3); },
    kill(e) {
      kills++; shake = 0.18;
      if (P.sword > 0 && !e.boss && --P.sword === 0) toast('Your sword wore out', 1.6); Sound.play('pop'); spray(V(e.pos.x, e.pos.y + 0.7, e.pos.z), e.mat.color.getHex(), 18, 6, 6);
    },
    bossIntro() {
      const her = world.boss.kind === 'hoggie';
      toast(her ? 'The stairs sealed shut! Hit Hoggie 10 times' : 'Sunny woke up! Hit him 10 times', 3);
    },
    spotted() { toast(save.axe ? "There's Hoggie! Chop the tree with your axe" : "Hoggie is up that tree! You need an axe… try Moonlit Ruins", 4); },
    needAxe() { Sound.play('nope'); toast('Too sturdy! Find an axe in Moonlit Ruins', 3); },
    chop(p) { shake = 0.25; Sound.play('clang'); spray(V(p.x, p.y + 1.4, p.z), 0xb98a52, 14, 5, 4); },
    getAxe() {
      save.axe = true;
      persist();
      Sound.play('buy');
      toast('You got the axe! Take it back to Sunny Meadows', 4);
    },
    hoggieSaved() {
      save.hoggie = 'saved';
      persist();
      refreshCards();
      hogBonus = true;
      shake = 0.5;
      Sound.play('win');
      toast('You saved Hoggie! She is now playable', 4);
    },
    quake() { shake = 0.6; spray(V(world.boss.pos.x, world.boss.pos.y + 0.2, world.boss.pos.z), 0xcbb59a, 24, 9, 3); },
    bossDown(e) {
      shake = 0.8;
      for (let i = 0; i < 6; i++) spray(V(e.pos.x, e.pos.y + 1.5, e.pos.z), [0xcf8432, 0x7b2fc4, 0xffd23f][i % 3], 14, 8, 9);
      Sound.play('win');
      if (e.kind === 'hoggie') {
        const saved = save.hoggie === 'saved';
        if (!saved) save.hoggie = 'fled';
        persist();
        refreshCards();
        toast(saved ? 'Hoggie scampers off. Reach the golden pad!' : 'Hoggie ran away! Search the earlier levels for her', 4);
        camPitch = 0.16;
        return;
      }
      const first = !save.sunny;
      save.sunny = true;
      persist();
      refreshCards();
      toast(first ? 'You beat Sunny! Sunny is now playable' : 'You beat Sunny! Reach the golden pad', 3.5);
    },
    thud(e) { shake = 0.12; Sound.play('punch'); spray(V(e.pos.x, e.pos.y + 1, e.pos.z), 0xffffff, 8, 4, 4); },
    smash(c) { Sound.play('pop'); spray(V(c.pos.x, c.pos.y + 0.5, c.pos.z), 0xf2a44b, 16, 5, 6); },
    splat(p) { spray(p, 0x9cff3d, 8, 3, 3); },
    notice() { toast('A friend needs help! Punch the bubble', 2.6); },
    rescue(f) {
      saved.push(f);
      shake = 0.15;
      Sound.play('check');
      spray(V(f.pos.x, f.pos.y + 0.8, f.pos.z), 0x9fe8ff, 22, 5, 5);
      toast(`You saved ${FRIENDS[f.kind]}! +2,000`, 2.2);
    },
    boom(p) { shake = 0.4; Sound.play('boom'); const c = V(p.x, p.y + 0.7, p.z); spray(c, 0xff6a2a, 18, 7, 6); spray(c, 0xffd23f, 12, 5, 5); },
    hurt(from) {
      if (P.invuln > 0 || mode !== 'play') return;
      const away = V(P.pos.x - from.x, 0, P.pos.z - from.z).normalize();
      // Sunny hits hard enough to send you flying.
      const push = world.boss && world.boss.active && world.boss.alive ? 13 : 7;
      if (P.shield > 0) {
        P.shield--;
        P.invuln = 1.2;
        P.stagger = 0.2;
        P.vel.set(away.x * push, 6, away.z * push);
        Sound.play('clang');
        spray(V(P.pos.x, P.pos.y + 0.9, P.pos.z), 0x8fd8ff, 16, 6, 4);
        if (!P.shield) toast('Your shield broke', 1.6);
        return;
      }
      P.hp--;
      P.invuln = 1.5;
      P.stagger = 0.25;
      P.charge = P.spin = 0;
      shake = 0.3;
      Sound.play('hurt');
      P.vel.set(away.x * push, 7, away.z * push);
      if (P.hp <= 0) respawn('Ouch! Back to the checkpoint');
    },
  };

  function respawn(msg) {
    deaths++;
    P.pos.copy(P.checkpoint);
    P.vel.set(0, 0, 0);
    P.hp = P.maxHp;
    P.invuln = 1.5;
    P.stagger = P.spin = P.punch = P.dash = 0;
    camFocus.copy(P.pos);
    camYaw = 0;
    camSnap = true;
    P.groundY = P.pos.y;
    P.onDeck = false;
    world.reset();
    trail = [];
    saved.forEach((f) => f.pos.copy(P.checkpoint));
    const again = world.boss && world.boss.alive && world.boss.woken ? ` ${world.boss.name} is back to full health.` : '';
    if (msg) toast(`${msg}.${again}`.replace(/!\./, '!'), 2.6);
    // Restart the animation so every death shows it.
    $('penalty').classList.remove('show');
    void $('penalty').offsetWidth;
    $('penalty').classList.add('show');
  }

  const OVERLAYS = ['title', 'menu', 'shop', 'bag', 'pause', 'win', 'confirm'];
  function showOnly(id) {
    OVERLAYS.forEach((o) => $(o).classList.toggle('hidden', o !== id));
    focusAt = 0;
    if (document.activeElement) document.activeElement.blur();
    markFocus();
  }
  const focusables = () => {
    const open = OVERLAYS.map($).find((o) => !o.classList.contains('hidden'));
    return open ? [...open.querySelectorAll('button')].filter((b) => b.offsetParent && !b.disabled && !b.classList.contains('card')) : [];
  };
  // A highlighted button, so menus work from the keyboard or a controller.
  function markFocus(show = false) {
    document.querySelectorAll('.focus').forEach((b) => b.classList.remove('focus'));
    const list = focusables();
    if (!list.length || (!show && mode === 'menu')) return;
    focusAt = (focusAt + list.length) % list.length;
    list[focusAt].classList.add('focus');
    list[focusAt].scrollIntoView({ block: 'nearest' });
  }
  const moveFocus = (d) => { focusAt += d; markFocus(true); Sound.play('rustle'); };
  const pressFocus = () => { const b = focusables()[focusAt]; if (b) b.click(); };

  function loadWorld(n) {
    if (world) world.dispose();
    level = n;
    world = World.build(scene, n, { hoggie: save.hoggie, axe: save.axe, bridge: save.bridge });
    applyTheme(world.theme);
  }

  const heroKit = () => {
    const sword = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: 0xe8f0ff, metalness: 0.7, roughness: 0.25, emissive: 0x335577 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xffc93a, metalness: 0.5, roughness: 0.35 });
    [[steel, 0.14, 1.05, 0.05, 0.72], [gold, 0.44, 0.09, 0.12, 0.17], [gold, 0.09, 0.3, 0.09, 0]].forEach(([mat, w, h, d, y]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.y = y;
      sword.add(m);
    });
    sword.position.set(0.82, 0.6, 0.2);
    const axe = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 8), gold);
    handle.position.y = 0.4;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.07), steel);
    blade.position.set(0.18, 0.72, 0);
    axe.add(handle, blade);
    axe.position.set(-0.82, 0.55, 0.2);
    const shield = new THREE.Mesh(new THREE.SphereGeometry(1.15, 24, 18), new THREE.MeshStandardMaterial({ color: 0x8fd8ff, transparent: true, opacity: 0.22, roughness: 0.1, emissive: 0x2a6a99, depthWrite: false }));
    shield.position.y = 0.8;
    return { sword, shield, axe };
  };

  function spawnHero(i) {
    if (hero) scene.remove(hero.root);
    bits.splice(0).forEach((b) => scene.remove(b.m));
    hero = Characters.create(i);
    Object.assign(hero, heroKit());
    hero.root.add(hero.sword, hero.shield, hero.axe);
    hero.sword.visible = hero.shield.visible = hero.axe.visible = false;
    scene.add(hero.root);
    const s = Characters.stats[i];
    P = { s, dash: 0, groundY: 0, onDeck: false, pos: world.spawn.clone(), vel: V(), checkpoint: world.spawn.clone(), yaw: world.spawnYaw, hp: 3, maxHp: 3, sword: 0, shield: 0, invuln: 0, stagger: 0, grounded: true, ground: null, coyote: 0, buffer: 0, hovering: false, hoverLeft: s.hover, farted: false, toot: 0, punch: 0, charge: 0, spin: 0, run: 0, swung: new Set() };
    time = coinCount = kills = shake = winT = slowT = worldTime = deaths = recLen = 0;
    saved = [];
    trail = [];
    rec = [];
    entry = replay = near = null;
    camYaw = 0;
    camPitch = 0.34;
    camSnap = true;
    hogBonus = false;
    camFocus.copy(P.pos);
    $('hoverbar').firstElementChild.style.background = abilities[s.ability].bar;
    ['replayui', 'levelcard', 'bossbar'].forEach((id) => $(id).classList.add('hidden'));
    $('penalty').classList.remove('show');
  }

  function startLevel(i = heroIndex, n = level) {
    heroIndex = i;
    loadWorld(n);
    spawnHero(i);
    measureLevel();
    mode = 'play';
    showOnly(null);
    $('hud').classList.remove('hidden', 'onmap');
    Sound.init();
    Sound.music(true, n ? 1 : 0);
    toast(n === 2 ? "Sunny's Dungeon: find the boss!" : n === 3 ? 'Climb the tower to the very top!' : `${world.theme.name}: reach the golden pad!`, 2.5);
  }

  function goTitle() {
    mode = 'title';
    Sound.music(false);
    if (hero) scene.remove(hero.root);
    hero = null;
    blob.visible = false;
    loadWorld('hub');
    ['hud', 'replayui', 'levelcard'].forEach((id) => $(id).classList.add('hidden'));
    $('toast').classList.remove('show');
    showOnly('title');
  }
  function goSelect() {
    mode = 'menu';
    ['hud', 'replayui', 'levelcard'].forEach((id) => $(id).classList.add('hidden'));
    $('toast').classList.remove('show');
    Sound.init();
    refreshCards();
    select(heroIndex);
    showOnly('menu');
  }
  // Hoggie dashes across the map and hits the switch for the secret bridge.
  let cutscene = null;
  function startCutscene(from) {
    loadWorld('hub');
    if (hero) scene.remove(hero.root);
    bits.splice(0).forEach((b) => scene.remove(b.m));
    blob.visible = false;
    const hog = Characters.create(4);
    scene.add(hog.root);
    const path = new THREE.CatmullRomCurve3([V(-14, 0, 9), V(-5, 0, 10), V(6, 0, 3), V(17.6, 0, 3.2)]);
    cutscene = { t: 0, from, hog, path, stomped: false };
    mode = 'cutscene';
    showOnly(null);
    ['hud', 'levelcard', 'bossbar'].forEach((id) => $(id).classList.add('hidden'));
    $('penalty').classList.remove('show');
    $('replayui').querySelector('span').textContent = 'Meanwhile…';
    $('replayui').classList.remove('hidden');
    Sound.init();
    Sound.music(true, 0);
    updateCutscene(0);
  }
  function updateCutscene(dt) {
    const c = cutscene, hog = c.hog;
    c.t += dt;
    const t = c.t, p = V();
    let dashing = false, run = 0, yaw = 0;
    if (t < 2.6) {
      const k = t / 2.6;
      p.copy(c.path.getPoint(k));
      const d = c.path.getTangent(k);
      yaw = Math.atan2(d.x, d.z);
      dashing = true;
    } else if (t < 3.3) {
      const k = (t - 2.6) / 0.7;
      p.set(17.6 + 1.7 * k, 0.6 * k + Math.sin(k * Math.PI) * 2.2, 3.2);
      yaw = Math.PI / 2;
    } else if (t < 6.6) {
      p.set(19.3, 0.5 + Math.abs(Math.sin(t * 7)) * 0.35, 3.2);
      yaw = Math.PI / 2;
    } else {
      const k = Math.min(1, (t - 6.6) / 2.2);
      p.set(19.3 - 31.3 * k, Math.max(0, 0.5 - k * 5), 3.2 - 9.7 * k);
      yaw = Math.atan2(-31.3, -9.7);
      dashing = true;
    }
    if (!c.stomped && t >= 3.3) {
      c.stomped = true;
      Sound.play('slam');
      toast('Hoggie hit a secret switch!', 2.5);
    }
    world.bridge.set(Math.min(1, Math.max(0, (t - 3.3) / 3)));
    Characters.animate(hog, t, { run, dash: dashing });
    hog.root.position.copy(p);
    hog.root.rotation.y = yaw;
    world.update(dt, t, { pos: V(0, 50, 0), ground: null }, fx);
    const wide = t > 3.6 && t < 6.6;
    const want = wide ? V(9, 17, 30) : V(p.x - 2, p.y + 6, p.z + 12);
    const look = wide ? V(38, -2, 0) : V(p.x, p.y + 1, p.z);
    if (t === 0) { camera.position.copy(want); c.look = look.clone(); }
    camera.position.lerp(want, Math.min(1, dt * 3.5));
    c.look.lerp(look, Math.min(1, dt * 4.5));
    camera.lookAt(c.look);
    sun.position.set(c.look.x + 9, 24, c.look.z + 12);
    sun.target.position.copy(c.look);
    if (t > 9) endCutscene();
  }
  function endCutscene() {
    if (mode !== 'cutscene') return;
    const { hog, from } = cutscene;
    scene.remove(hog.root);
    cutscene = null;
    $('replayui').classList.add('hidden');
    save.bridge = true;
    persist();
    goMap(from);
    toast('A secret bridge appeared! Cross it to explore', 3.5);
  }

  // The world map. After a level you come out next to its gate.
  function goMap(from) {
    // The first visit after beating Hoggie starts with her cut scene.
    if (save.hoggie && !save.bridge) return startCutscene(from);
    loadWorld('hub');
    spawnHero(heroIndex);
    const gate = world.spots.find((s) => s.type === 'level' && s.level === from);
    if (gate) {
      P.pos.set(gate.x * 0.55, 0, gate.z * 0.55 + 2.5);
      P.yaw = 0;
      camFocus.copy(P.pos);
    }
    mode = 'map';
    showOnly(null);
    $('hud').classList.remove('hidden');
    $('hud').classList.add('onmap');
    Sound.init();
    Sound.music(true, 0);
    toast('Walk up to a gate or the store', 2.5);
  }

  function setPaused(p) {
    if (p && mode !== 'play' && mode !== 'map') return;
    if (!p && mode !== 'pause') return;
    if (p) {
      const onMap = mode === 'map';
      $('pause').dataset.from = mode;
      mode = 'pause';
      ['bagbtn2', 'quit'].forEach((id) => $(id).classList.toggle('hidden', onMap));
      ['lovey', 'totitle'].forEach((id) => $(id).classList.toggle('hidden', !onMap));
      $('pause').querySelector('h1').textContent = onMap ? 'Menu' : 'Paused';
      showOnly('pause');
    } else {
      mode = $('pause').dataset.from;
      showOnly(null);
    }
    Sound.music(!p, level === 'hub' || !level ? 0 : 1);
  }

  // --- Store (world map) and item bag (in a level) ---
  function renderShop() {
    $('wallet2').textContent = save.wallet.toLocaleString();
    $('shoplist').innerHTML = ITEMS.map((it) => `<button class="item ${save.wallet < it.price ? 'poor' : ''}" data-id="${it.id}"><i>${it.icon}</i><b>${it.name}</b><span>${it.info}</span><em>${it.price.toLocaleString()} pts</em><small>Owned: ${save.items[it.id]}</small></button>`).join('');
    $('shoplist').querySelectorAll('button').forEach((b) => (b.onclick = () => buy(b.dataset.id)));
    $('shopnote').textContent = boughtNote;
  }
  function openShop() {
    mode = 'shop';
    boughtNote = 'Finish levels to earn points.';
    renderShop();
    showOnly('shop');
    $('levelcard').classList.add('hidden');
  }
  function closeShop() {
    mode = 'map';
    showOnly(null);
  }
  function buy(id) {
    const it = ITEMS.find((x) => x.id === id);
    if (save.wallet < it.price) {
      boughtNote = `You need ${(it.price - save.wallet).toLocaleString()} more points for the ${it.name}.`;
      Sound.play('nope');
    } else {
      save.wallet -= it.price;
      save.items[id]++;
      persist();
      boughtNote = `Bought: ${it.name}! Open your bag during a level to use it.`;
      Sound.play('buy');
    }
    const at = focusAt;
    renderShop();
    focusAt = at;
    markFocus(true);
  }
  const usable = (id) => ({ heart: P.hp < 6, slow: slowT <= 0, sword: P.sword <= 0, shield: P.shield <= 0 })[id];
  function openBag() {
    if (mode !== 'play' && !(mode === 'pause' && $('pause').dataset.from === 'play')) return;
    mode = 'bag';
    $('baglist').innerHTML = ITEMS.map((it) => `<button class="item ${save.items[it.id] && usable(it.id) ? '' : 'poor'}" data-id="${it.id}"><i>${it.icon}</i><b>${it.name}</b><span>${it.info}</span><em>${save.items[it.id] ? `You have ${save.items[it.id]}` : 'None: buy at the store'}</em></button>`).join('');
    $('baglist').querySelectorAll('button').forEach((b) => (b.onclick = () => useItem(b.dataset.id)));
    showOnly('bag');
    Sound.music(false);
  }
  function closeBag() {
    mode = 'play';
    showOnly(null);
    Sound.music(true, level ? 1 : 0);
  }
  function useItem(id) {
    if (mode !== 'bag') return;
    if (!save.items[id] || !usable(id)) { Sound.play('nope'); return; }
    save.items[id]--;
    persist();
    closeBag();
    if (id === 'heart') {
      P.maxHp = Math.min(6, P.maxHp + 1);
      P.hp = Math.min(P.maxHp, P.hp + 1);
      Sound.play('check');
      toast('Extra heart!', 1.6);
    } else if (id === 'slow') {
      slowT = 10;
      Sound.play('slow');
      toast('Time slows down…', 1.6);
    } else if (id === 'sword') {
      P.sword = 6;
      Sound.play('clang');
      toast('Sword ready: 6 one-hit wins', 2);
    } else {
      P.shield = 4;
      Sound.play('buy');
      toast('Shield up: 4 hits', 1.8);
    }
  }

  // --- Input: keyboard, mouse and gamepad ---
  const keys = {};
  const pressed = { jump: false, punch: false };
  let mouseDown = false, drag = null, padPrev = [], stickPrev = 0;

  const unlocked = (i) => (i === 3 ? save.sunny : i === 4 ? save.hoggie === 'saved' : true);
  function refreshCards() {
    const lock = (i, name, text, hint) => {
      const card = document.querySelector(`.card[data-i="${i}"]`);
      card.classList.toggle('locked', !unlocked(i));
      card.querySelector('h2').textContent = unlocked(i) ? name : '???';
      card.querySelector('span').textContent = unlocked(i) ? text : hint;
    };
    lock(3, 'Sunny', 'Wheel rush. Big heart.', 'Beat the dungeon boss to unlock.');
    lock(4, 'Hoggie', 'Rolling dash. Quick paws.', save.hoggie === 'fled' ? 'She ran away! Go find her.' : 'Climb the tower to find out.');
  }
  function select(i) {
    const n = Characters.stats.length, step = i < heroIndex ? -1 : 1;
    let k = (i + n) % n;
    while (!unlocked(k)) k = (k + step + n) % n;
    heroIndex = k;
    document.querySelectorAll('.card').forEach((c, j) => c.classList.toggle('sel', j === heroIndex));
  }
  const chooseHero = () => goMap();
  const interact = () => {
    if (!near || near.type === 'soon') return false;
    if (near.type === 'shop') openShop();
    else startLevel(heroIndex, near.level);
    return true;
  };

  document.querySelectorAll('.card').forEach((c) => {
    c.onclick = () => unlocked(+c.dataset.i) && select(+c.dataset.i);
    c.ondblclick = () => unlocked(+c.dataset.i) && chooseHero();
  });
  $('press').onclick = goSelect;
  $('start').onclick = chooseHero;
  $('resume').onclick = () => setPaused(false);
  $('bagbtn').onclick = openBag;
  $('bagbtn2').onclick = openBag;
  $('bagclose').onclick = closeBag;
  $('shopclose').onclick = closeShop;
  $('quit').onclick = () => goMap(level);
  $('tomap').onclick = () => goMap(level);
  $('quit2').onclick = $('lovey').onclick = goSelect;
  $('totitle').onclick = goTitle;
  $('playlevel').onclick = interact;
  $('clear').onclick = () => { mode = 'confirm'; showOnly('confirm'); };
  $('keep').onclick = () => backAction();
  $('erase').onclick = () => {
    try { localStorage.removeItem(SAVE); localStorage.removeItem(STORE); } catch (e) { /* nothing was stored */ }
    Object.assign(save, { wallet: 0, items: { heart: 0, slow: 0, sword: 0, shield: 0 }, sunny: false, hoggie: '', axe: false, bridge: false });
    tables = {};
    heroIndex = 0;
    goTitle();
    toast('All cleared. A fresh start!', 2.5);
  };
  $('again').onclick = () => startLevel();
  $('next').onclick = () => startLevel(heroIndex, level + 1);
  $('watch').onclick = () => startReplay();
  $('skip').onclick = () => (mode === 'cutscene' ? endCutscene() : endReplay());

  const backAction = () => {
    if (mode === 'menu') goTitle();
    else if (mode === 'shop') closeShop();
    else if (mode === 'bag') closeBag();
    else if (mode === 'pause') setPaused(false);
    else if (mode === 'results') goMap(level);
    else if (mode === 'confirm') { mode = 'pause'; showOnly('pause'); }
  };

  addEventListener('keydown', (e) => {
    if (['Space', 'Enter', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys[e.code] = true;
    if (e.code === 'KeyM') Sound.toggleMute();
    const confirm = e.code === 'Enter' || e.code === 'Space';
    const prev = ['ArrowLeft', 'ArrowUp'].includes(e.code);
    const next = ['ArrowRight', 'ArrowDown'].includes(e.code);
    if (mode === 'title') { if (confirm || e.code === 'KeyA') goSelect(); return; }
    if (mode === 'cutscene') { if (confirm || e.code === 'Escape') endCutscene(); return; }
    if (mode === 'menu') {
      if (prev) select(heroIndex - 1);
      if (next) select(heroIndex + 1);
      if (confirm) chooseHero();
      if (e.code === 'Escape') goTitle();
      return;
    }
    if (mode === 'replay') { if (confirm || e.code === 'Escape') endReplay(); return; }
    if (['shop', 'bag', 'pause', 'results', 'confirm'].includes(mode)) {
      if (prev) moveFocus(-1);
      if (next) moveFocus(1);
      if (confirm) pressFocus();
      const digit = +(e.code.match(/^Digit([1-4])$/) || [])[1];
      if (digit && mode === 'bag') useItem(ITEMS[digit - 1].id);
      if (digit && mode === 'shop') buy(ITEMS[digit - 1].id);
      if (e.code === 'Escape' || (mode === 'pause' && e.code === 'KeyP') || (mode === 'bag' && (e.code === 'KeyI' || e.code === 'Tab'))) backAction();
      return;
    }
    if (mode !== 'play' && mode !== 'map') return;
    if (e.code === 'KeyP' || e.code === 'Escape') setPaused(true);
    if (mode === 'play' && (e.code === 'KeyI' || e.code === 'Tab')) openBag();
    if (mode === 'map' && e.code === 'Enter') interact();
    if (e.code === 'KeyA' || e.code === 'Space') pressed.jump = true;
    if (e.code === 'KeyQ') pressed.punch = true;
  });
  addEventListener('keyup', (e) => (keys[e.code] = false));
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouseDown = false; drag = null; if (mode === 'play') setPaused(true); });

  $('game').addEventListener('pointerdown', (e) => {
    if (drag) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
    if (e.button === 0) mouseDown = true;
  });
  addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    if (drag.moved > 6) {
      mouseDown = false;
      camYaw -= dx * 0.006;
      camPitch = Math.min(0.9, Math.max(0.1, camPitch + dy * 0.004));
    }
  });
  addEventListener('pointercancel', (e) => { if (drag && e.pointerId === drag.id) { drag = null; mouseDown = false; } });
  addEventListener('pointerup', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.moved <= (touchOn ? 14 : 6) && (mode === 'play' || mode === 'map')) pressed.punch = true;
    drag = null;
    mouseDown = false;
  });

  // On-screen buttons for iPads and phones.
  const touch = { x: 0, y: 0, jump: false, punch: false };
  let touchOn = false;
  function enableTouch() {
    touchOn = true;
    document.body.classList.add('touch');
  }
  if (navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches) enableTouch();
  addEventListener('touchstart', enableTouch, { passive: true });
  function hold(el, move, end) {
    let id = null;
    const stop = (e) => { if (e.pointerId === id) { id = null; el.classList.remove('down'); end(); } };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      id = e.pointerId;
      try { el.setPointerCapture(id); } catch (err) { /* pointer already gone */ }
      el.classList.add('down');
      move(e, true);
    });
    el.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e, false); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((n) => el.addEventListener(n, stop));
  }
  function steer(x, y) {
    touch.x = x;
    touch.y = y;
    const on = { up: y > 0, down: y < 0, left: x < 0, right: x > 0 };
    document.querySelectorAll('#dpad b').forEach((b) => b.classList.toggle('on', on[b.dataset.d]));
  }
  // Slide a thumb anywhere on the pad; corners go diagonally.
  hold($('dpad'), (e) => {
    const r = $('dpad').getBoundingClientRect();
    const dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2;
    const far = Math.hypot(dx, dy) > r.width * 0.09;
    steer(far && Math.abs(dx) > Math.abs(dy) * 0.45 ? Math.sign(dx) : 0, far && Math.abs(dy) > Math.abs(dx) * 0.45 ? -Math.sign(dy) : 0);
  }, () => steer(0, 0));
  hold($('tjump'), (e, first) => { if (first) { touch.jump = true; pressed.jump = true; } }, () => (touch.jump = false));
  hold($('tpunch'), (e, first) => { if (first) { touch.punch = true; pressed.punch = true; } }, () => (touch.punch = false));
  $('tmenu').onclick = () => setPaused(true);
  function showTouch() {
    const on = touchOn && (mode === 'play' || mode === 'map');
    $('touch').classList.toggle('hidden', !on);
    if (!on) { steer(0, 0); touch.jump = touch.punch = false; }
  }
  // Stop Safari zooming the page on a pinch.
  addEventListener('gesturestart', (e) => e.preventDefault());

  // Returns movement and held buttons; also records one-frame presses.
  function readInput(dt) {
    const k = (...c) => c.some((n) => keys[n]);
    let x = (k('ArrowRight') ? 1 : 0) - (k('ArrowLeft') ? 1 : 0);
    let y = (k('ArrowUp') ? 1 : 0) - (k('ArrowDown') ? 1 : 0);
    x += touch.x;
    y += touch.y;
    let jump = k('KeyA', 'Space') || touch.jump, punch = k('KeyQ') || mouseDown || touch.punch;
    camYaw += ((keys.KeyZ ? 1 : 0) - (keys.KeyX ? 1 : 0)) * 2.2 * dt;

    const pad = navigator.getGamepads && [...navigator.getGamepads()].find(Boolean);
    if (pad) {
      const dz = (v) => (Math.abs(v) < 0.18 ? 0 : v);
      const b = pad.buttons.map((q) => q.pressed);
      const was = padPrev;
      const hit = (i) => b[i] && !was[i];
      x += dz(pad.axes[0]) + (b[15] ? 1 : 0) - (b[14] ? 1 : 0);
      y += -dz(pad.axes[1]) + (b[12] ? 1 : 0) - (b[13] ? 1 : 0);
      camYaw -= dz(pad.axes[2] || 0) * 2.6 * dt;
      camPitch = Math.min(0.9, Math.max(0.1, camPitch + dz(pad.axes[3] || 0) * 1.4 * dt));
      jump = jump || b[0];
      punch = punch || b[2];
      // D-pad or left stick for menus; the stick must return to centre between steps.
      const ax = Math.abs(pad.axes[0]) > Math.abs(pad.axes[1]) ? pad.axes[0] : pad.axes[1];
      const tilt = Math.abs(ax) > 0.5 ? Math.sign(ax) : 0;
      const prev = hit(14) || hit(12) || (tilt < 0 && stickPrev >= 0);
      const next = hit(15) || hit(13) || (tilt > 0 && stickPrev <= 0);
      stickPrev = tilt;
      // Update first: an action below can change the screen.
      padPrev = b;
      if (mode === 'title') {
        if (hit(0) || hit(9)) goSelect();
      } else if (mode === 'menu') {
        if (prev) select(heroIndex - 1);
        if (next) select(heroIndex + 1);
        if (hit(0) || hit(9)) chooseHero();
        else if (hit(1)) goTitle();
      } else if (mode === 'cutscene') {
        if (hit(0) || hit(9)) endCutscene();
      } else if (mode === 'replay') {
        if (hit(0) || hit(9)) endReplay();
      } else if (['shop', 'bag', 'pause', 'results', 'confirm'].includes(mode)) {
        if (prev) moveFocus(-1);
        if (next) moveFocus(1);
        if (hit(0)) pressFocus();
        else if (hit(1) || (hit(9) && mode !== 'results')) backAction();
        else if (hit(3) && mode === 'bag') closeBag();
      } else if (mode === 'play' || mode === 'map') {
        if (hit(9)) setPaused(true);
        else if (hit(3) && mode === 'play') openBag();
        else if (mode === 'map' && near && hit(0)) { interact(); jump = false; }
        else {
          if (hit(0)) pressed.jump = true;
          if (hit(2)) pressed.punch = true;
        }
      }
    }
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    return { x, y, jump, punch };
  }

  // --- Physics ---
  function overlaps(p, x, z, r) {
    if (p.type === 'disc') return Math.hypot(x - p.x, z - p.z) < p.r + r * 0.4;
    if (p.type === 'arc') {
      const d = Math.hypot(x, z), m = r * 0.4;
      if (d < p.r0 - m || d > p.r1 + m) return false;
      const turn = Math.PI * 2, from = (((Math.atan2(x, z) - p.a0) % turn) + turn) % turn, edge = d > 0 ? m / d : 0;
      return from <= p.a1 - p.a0 + edge || from >= turn - edge;
    }
    return Math.abs(x - p.x) < p.w / 2 + r * 0.4 && Math.abs(z - p.z) < p.d / 2 + r * 0.4;
  }
  function pushOut(pos, r, fromX, fromZ) {
    for (const p of world.platforms) {
      if (p.off || pos.y >= p.y - 0.3 || pos.y + 1.3 <= p.y - p.h) continue;
      if (p.type === 'arc') {
        if (overlaps(p, pos.x, pos.z, r)) { pos.x = fromX; pos.z = fromZ; }
      } else if (p.type === 'disc') {
        const dx = pos.x - p.x, dz = pos.z - p.z, d = Math.hypot(dx, dz), min = p.r + r;
        if (d < min && d > 0) { pos.x = p.x + (dx / d) * min; pos.z = p.z + (dz / d) * min; }
      } else {
        const ox = p.w / 2 + r - Math.abs(pos.x - p.x), oz = p.d / 2 + r - Math.abs(pos.z - p.z);
        if (ox > 0 && oz > 0) {
          if (ox < oz) pos.x += Math.sign(pos.x - p.x || 1) * ox;
          else pos.z += Math.sign(pos.z - p.z || 1) * oz;
        }
      }
    }
  }
  // Slide around anything round that stands in the way.
  function shove(pos, x, z, min) {
    const dx = pos.x - x, dz = pos.z - z, d = Math.hypot(dx, dz);
    if (d >= min) return;
    pos.x = x + (d > 0.001 ? dx / d : 0) * min;
    pos.z = z + (d > 0.001 ? dz / d : 1) * min;
  }
  function blockSolids(pos, r) {
    for (const o of world.solids) {
      if ((o.live && !o.live()) || pos.y >= o.top - 0.25 || pos.y + 1.3 <= o.y) continue;
      shove(pos, o.x, o.z, o.r + r * 0.8);
    }
  }
  function blockEnemies(pos, r) {
    for (const e of world.enemies) {
      if (!e.alive || e.faded) continue;
      const base = e.pos.y + e.inner.position.y;
      if (pos.y >= base + e.radius * 1.9 - 0.25 || pos.y + 1.3 <= base) continue;
      // Just inside touching distance, so bumping into one still counts as contact.
      const min = e.radius + r * 0.8 - 0.03;
      // Walk into one and you stop. If it runs into you, it is the one held back, so it can't bulldoze you off a ledge.
      const walking = P.vel.x * (e.pos.x - pos.x) + P.vel.z * (e.pos.z - pos.z) > 0.3;
      if (walking || e.boss) shove(pos, e.pos.x, e.pos.z, min);
      else shove(e.pos, pos.x, pos.z, min);
    }
  }
  // The tower's wall, and the handrail while you're on the stairs.
  function keepInTower(pos, r) {
    const t = world.tower;
    if (!t) return;
    const d = Math.hypot(pos.x, pos.z);
    const min = pos.y > 1.6 && pos.y < t.top - 0.1 ? t.inner + 0.25 + r : 0, max = t.outer - r;
    const k = d > max ? max / d : d < min && d > 0 ? min / d : 1;
    pos.x *= k;
    pos.z *= k;
  }
  function floorUnder(x, z, y) {
    let best = null;
    for (const p of world.platforms) if (!p.off && p.y <= y + 0.35 && overlaps(p, x, z, P.s.radius) && (!best || p.y > best.y)) best = p;
    // Boxes and stumps can be stood on.
    for (const o of world.solids) {
      if (!o.stand || (o.live && !o.live()) || o.top > y + 0.35 || Math.hypot(x - o.x, z - o.z) > o.r + 0.1) continue;
      if (!best || o.top > best.y) best = { y: o.top, dx: 0, dy: 0, dz: 0 };
    }
    return best;
  }

  function attack(spinning) {
    const reach = P.s.reach;
    const cx = P.pos.x + (spinning ? 0 : Math.sin(P.yaw) * reach * 0.6);
    const cz = P.pos.z + (spinning ? 0 : Math.cos(P.yaw) * reach * 0.6);
    const radius = spinning ? reach * 1.35 : reach * 0.75;
    const extra = P.sword > 0 ? 0.6 : 0;
    const inRange = (pos, r) => Math.hypot(pos.x - cx, pos.z - cz) < radius + r + extra && Math.abs(pos.y - P.pos.y) < 1.8;
    world.enemies.forEach((e) => { if (e.alive && !P.swung.has(e) && inRange(e.pos, e.radius) && world.hit(e, P.pos, fx, P.sword > 0)) P.swung.add(e); });
    world.crates.forEach((c) => { if (c.alive && inRange(c.pos, 0.6)) world.smash(c, fx); });
    world.friends.forEach((f) => { if (!f.saved && inRange(f.pos, 0.9)) world.rescue(f, fx); });
    const q = world.quest;
    if (q && !q.done && !P.swung.has(q) && inRange(q.pos, 0.9)) { P.swung.add(q); world.chop(fx, save.axe); }
  }

  // Turn a punch toward the closest target, so it feels forgiving.
  function aim() {
    let best = null, bd = P.s.reach + 2;
    [...world.enemies, ...world.crates, ...world.friends, ...(world.quest ? [world.quest] : [])].forEach((t) => {
      if (t.done !== undefined ? t.done : t.saved !== undefined ? t.saved : !t.alive) return;
      const dx = t.pos.x - P.pos.x, dz = t.pos.z - P.pos.z, d = Math.hypot(dx, dz);
      const off = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - P.yaw), Math.cos(Math.atan2(dx, dz) - P.yaw)));
      if (d < bd && off < 1.7 && Math.abs(t.pos.y - P.pos.y) < 1.8) { bd = d; best = Math.atan2(dx, dz); }
    });
    if (best !== null) P.yaw = best;
  }

  function updatePlayer(dt, input) {
    const s = P.s;
    P.invuln = Math.max(0, P.invuln - dt);
    P.stagger = Math.max(0, P.stagger - dt);

    // Camera-relative movement.
    const fwdX = -Math.sin(camYaw), fwdZ = -Math.cos(camYaw);
    const mx = fwdX * input.y - fwdZ * input.x, mz = fwdZ * input.y + fwdX * input.x;
    const moving = Math.hypot(mx, mz);
    if (P.stagger <= 0 && !(P.dash > 0)) {
      const k = Math.min(1, dt * (P.grounded ? 14 : 7));
      P.vel.x += (mx * s.speed - P.vel.x) * k;
      P.vel.z += (mz * s.speed - P.vel.z) * k;
      if (moving > 0.1) {
        const want = Math.atan2(mx, mz);
        P.yaw += Math.atan2(Math.sin(want - P.yaw), Math.cos(want - P.yaw)) * Math.min(1, dt * 16);
      }
    }
    P.run += (Math.min(1, moving) - P.run) * Math.min(1, dt * 10);

    // Jump, with a little grace before landing and after leaving a ledge.
    P.coyote = P.grounded ? 0.12 : P.coyote - dt;
    P.buffer -= dt;
    if (pressed.jump) {
      if (P.coyote > 0) P.buffer = 0.001;
      else if (abilities[s.ability].dash) {
        if (P.hoverLeft > 0 && !P.farted) {
          P.farted = true;
          P.jumping = false;
          P.dash = 0.45;
          P.hoverLeft = 0;
          P.swung.clear();
          abilities[s.ability].burst();
          Sound.play(abilities[s.ability].start);
        }
      } else if (P.hoverLeft > 0) {
        P.hovering = true;
        P.buffer = -1;
        if (!P.farted) {
          P.farted = true;
          P.jumping = false;
          // Add lift whenever it is pressed, so a quick double-tap still counts.
          P.vel.y = Math.min(14, Math.max(P.vel.y + 5, 9));
          abilities[s.ability].burst();
          Sound.play(abilities[s.ability].start);
        }
      }
      if (!P.hovering && P.coyote <= 0) P.buffer = 0.14;
    }
    if (P.buffer > 0 && P.coyote > 0) {
      P.vel.y = s.jump;
      P.coyote = P.buffer = 0;
      P.grounded = false;
      P.jumping = true;
      Sound.play('jump');
    }
    if (P.jumping && !input.jump && P.vel.y > 5) { P.vel.y = 5; P.jumping = false; }
    if (!input.jump || P.grounded || P.hoverLeft <= 0) P.hovering = false;

    P.vel.y -= GRAVITY * dt;
    P.vel.y = Math.max(P.vel.y, -26);
    if (P.dash > 0) {
      P.dash -= dt;
      const stop = P.dash <= 0 || P.stagger > 0;
      const speed = stop ? s.speed : 17;
      P.vel.set(Math.sin(P.yaw) * speed, 0, Math.cos(P.yaw) * speed);
      P.toot -= dt;
      const a = abilities[s.ability];
      if (P.toot <= 0) { P.toot = a.every; a.trail(); Sound.play(a.loop); }
      // Anything you barrel into gets knocked for six.
      attack(true);
      if (stop) P.dash = 0;
    }
    if (P.hovering) {
      P.hoverLeft -= dt;
      P.vel.y = Math.max(P.vel.y, -0.8);
      P.toot -= dt;
      const a = abilities[s.ability];
      if (P.toot <= 0) { P.toot = a.every; a.trail(); Sound.play(a.loop); }
    }

    // Punch: tap to jab, hold and release for a spin.
    if (pressed.punch && P.punch <= 0 && P.spin <= 0) {
      P.punch = 1;
      P.swung.clear();
      aim();
      Sound.play('punch');
    }
    if (input.punch && P.spin <= 0) {
      P.charge += dt;
      if (P.charge > 0.25 && Math.random() < dt * 30) spray(V(P.pos.x, P.pos.y + 0.8, P.pos.z), P.charge > 0.6 ? 0xffd23f : 0xffffff, 1, 2, 2);
    } else {
      if (P.charge > 0.6) { P.spin = 0.45; P.punch = 0; P.swung.clear(); Sound.play('spin'); }
      P.charge = 0;
    }
    if (P.punch > 0) {
      if (P.punch < 0.85 && P.punch > 0.25) attack(false);
      P.punch -= dt / 0.3;
    }
    if (P.spin > 0) { P.spin -= dt; attack(true); }

    // Ride moving platforms, then move horizontally and vertically.
    if (P.grounded && P.ground) {
      P.pos.x += P.ground.dx;
      P.pos.y += P.ground.dy;
      P.pos.z += P.ground.dz;
    }
    const fromX = P.pos.x, fromZ = P.pos.z;
    P.pos.x += P.vel.x * dt;
    P.pos.z += P.vel.z * dt;
    pushOut(P.pos, s.radius, fromX, fromZ);
    blockSolids(P.pos, s.radius);
    keepInTower(P.pos, s.radius);
    const prevY = P.pos.y;
    P.pos.y += P.vel.y * dt;
    const floor = floorUnder(P.pos.x, P.pos.z, prevY);
    const wasAir = !P.grounded;
    P.grounded = false;
    if (floor && P.vel.y <= 0 && (P.pos.y <= floor.y || (!wasAir && P.pos.y - floor.y < 0.3))) {
      P.pos.y = floor.y;
      if (wasAir && P.vel.y < -10) spray(P.pos, 0xffffff, 8, 3, 1.5);
      P.vel.y = 0;
      P.grounded = true;
      P.jumping = false;
      P.hoverLeft = s.hover;
      P.farted = false;
    }
    P.ground = P.grounded ? floor : null;

    // Spring pad
    const pad = world.pad;
    if (pad && P.vel.y <= 0 && Math.hypot(P.pos.x - pad.x, P.pos.z - pad.z) < 1.4 && P.pos.y - pad.y < 0.35 && P.pos.y >= pad.y - 0.2) {
      P.vel.y = 25;
      P.grounded = false;
      P.jumping = false;
      P.coyote = 0;
      P.hoverLeft = s.hover;
      P.farted = false;
      world.padMesh.scale.y = 2.6;
      Sound.play('boing');
    }

    // Enemy contact: stomping from above pops them, otherwise it hurts.
    for (const e of world.enemies) {
      if (!e.alive || e.faded) continue;
      const d = Math.hypot(P.pos.x - e.pos.x, P.pos.z - e.pos.z);
      const top = e.pos.y + e.inner.position.y + e.radius * 1.9;
      if (d > e.radius + s.radius * 0.8 || P.pos.y > top || P.pos.y + 1.4 < e.pos.y + e.inner.position.y) continue;
      if (P.vel.y < -2 && P.pos.y > e.pos.y + e.radius * (e.boss ? 1.35 : 0.8)) {
        world.hit(e, P.pos, fx, P.sword > 0);
        P.vel.y = 11;
        P.hoverLeft = s.hover;
        P.farted = false;
      } else if (e.stun <= 0 && !e.harmless && P.spin <= 0 && !(P.dash > 0)) fx.hurt(e.pos);
    }

    blockEnemies(P.pos, s.radius);
    keepInTower(P.pos, s.radius);

    world.checkpoints.forEach((c) => {
      if (!c.on && Math.hypot(P.pos.x - c.pos.x, P.pos.z - c.pos.z) < 6.5 && Math.abs(P.pos.y - c.pos.y) < 2) {
        c.on = true;
        c.flag.material.color.set(0x32e06a);
        if (c.at) P.checkpoint.copy(c.at);
        else P.checkpoint.set(c.pos.x + (c.pos.x > 0 ? -1.5 : 1.5), c.pos.y, c.pos.z);
        P.hp = P.maxHp;
        Sound.play('check');
        toast('Checkpoint!', 1.4);
      }
    });

    if (P.grounded) P.groundY = P.pos.y;
    const t = world.tower;
    if (t && !t.sealed && P.grounded && P.pos.y > t.top - 0.05) {
      // Only once you're past the stairwell and properly on the roof.
      const turn = Math.PI * 2, past = (((Math.atan2(P.pos.x, P.pos.z) - t.entry) % turn) + turn) % turn;
      if (past > 0.08 && past < turn - 2.05) {
        t.seal();
        P.checkpoint.set(Math.sin(t.entry + 0.3) * 10.5, t.top, Math.cos(t.entry + 0.3) * 10.5);
        Sound.play('slam');
        shake = 0.4;
      }
    }
    // Inside the tower, a long drop through a gap counts as a fall.
    if (P.pos.y < -12 || P.pos.y < P.checkpoint.y - 14 || (world.tower && P.pos.y < P.groundY - 6)) respawn('Whoops! Try again');
    if (P.grounded && P.ground === world.goal) win();
  }

  // Rescued friends float along the hero's own path, one behind another.
  function updateFriends(dt) {
    const last = trail[trail.length - 1];
    if (!last || last.distanceTo(P.pos) > 0.12) trail.push(P.pos.clone());
    if (trail.length > 80) trail.shift();
    saved.forEach((f, i) => {
      const goalSpot = mode === 'win';
      const angle = (i - (saved.length - 1) / 2) * 1.5 + Math.PI;
      const want = goalSpot ? V(world.goal.x + Math.sin(angle) * 1.7, world.goal.obj.position.y, world.goal.z + Math.cos(angle) * 1.7)
        : trail[Math.max(0, trail.length - 1 - 14 * (i + 1))];
      const dx = want.x - f.pos.x, dz = want.z - f.pos.z;
      f.pos.lerp(want, Math.min(1, dt * 9));
      f.g.children[0].position.y = 0.15 + Math.sin(time * 5 + i * 2) * 0.14;
      f.g.rotation.y = goalSpot ? 0 : Math.hypot(dx, dz) > 0.05 ? Math.atan2(dx, dz) : f.g.rotation.y;
    });
  }

  function win() {
    mode = 'win';
    winT = 0;
    slowT = 0;
    finishTime = time;
    $('time').textContent = clock(finishTime);
    saveScore();
    save.wallet += entry.score;
    persist();
    Sound.music(false);
    Sound.play('win');
    $('hud').classList.add('hidden');
    toast('Level clear!', 2);
  }

  const SCORE = { coin: 100, kill: 500, death: -500, friend: 2000, boss: 5000 };
  const bossBonus = () => (world.boss && !world.boss.alive ? SCORE.boss : 0);
  const scoreNow = () => Math.max(0, coinCount * SCORE.coin + kills * SCORE.kill + deaths * SCORE.death + saved.length * SCORE.friend + bossBonus() + (hogBonus ? SCORE.friend : 0));

  // The three best runs of each level, remembered by this browser.
  const STORE = 'plushPlanet.topScores';
  let tables = {};
  try { tables = JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { /* storage blocked: keep them for this visit */ }
  function saveScore() {
    entry = { score: scoreNow(), time: finishTime, hero: Characters.stats[heroIndex].name };
    tables[level] = [...(tables[level] || []), entry].sort((a, b) => b.score - a.score || a.time - b.time).slice(0, 3);
    try { localStorage.setItem(STORE, JSON.stringify(tables)); } catch (e) { /* not saved between visits */ }
  }
  function topTable(n = level) {
    const list = tables[n] || [];
    const rows = [0, 1, 2].map((i) => {
      const r = list[i];
      if (!r) return `<tr><td>${i + 1}.</td><td>—</td><td></td><td></td></tr>`;
      return `<tr class="${r === entry ? 'mine' : ''}"><td>${i + 1}.</td><td>${r.hero}</td><td>${clock(r.time)}</td><td>${r.score.toLocaleString()}</td></tr>`;
    }).join('');
    const note = list.includes(entry) ? (list[0] === entry ? 'New high score!' : 'You made the top 3!') : 'Not in the top 3 this time';
    const footer = mode === 'map' ? '' : `<small>${note}</small>`;
    return `<div><h3>Top 3 · ${World.themes[n].name}</h3><table class="top">${rows}</table>${footer}</div>`;
  }
  function showResults() {
    mode = 'results';
    const totalFoes = world.enemies.length, goal = world.coinGoal;
    const stars = 1 + (kills === totalFoes ? 1 : 0) + (coinCount >= goal ? 1 : 0);
    const score = scoreNow();
    const row = (label, pts) => `<tr><td>${label}</td><td>${pts < 0 ? '−' : '+'}${Math.abs(pts).toLocaleString()}</td></tr>`;
    $('stars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    $('results').innerHTML = `<p>${Characters.stats[heroIndex].name} cleared ${world.theme.name} in ${clock(finishTime)}</p><div class="boards"><div><table>${
      row(`Coins × ${coinCount}`, coinCount * SCORE.coin)}${row(`Enemies beaten × ${kills}/${totalFoes}`, kills * SCORE.kill)}${row(`Friends saved × ${saved.length}/${world.friends.length}`, saved.length * SCORE.friend)}${bossBonus() ? row(world.boss.kind === 'hoggie' ? 'Hoggie chased off' : 'Sunny defeated', bossBonus()) : ''}${hogBonus ? row('Hoggie rescued', SCORE.friend) : ''}${row(`Times died × ${deaths}`, deaths * SCORE.death)
      }<tr class="total"><td>Score</td><td>${score.toLocaleString()}</td></tr></table></div>${topTable()}</div><small>Stars: finish, beat every enemy, collect ${goal} coins</small><p>Store wallet: ${save.wallet.toLocaleString()} points</p>`;
    $('next').classList.toggle('hidden', level + 1 >= World.themes.length);
    showOnly('win');
    markFocus(true);
  }

  // --- Finish replay: remember the last few seconds, then film them from new angles. ---
  function snapshot() {
    const d = new Float32Array(world.actors.length * 9);
    world.actors.forEach((o, i) => d.set([o.position.x, o.position.y, o.position.z, o.rotation.y, o.rotation.z, o.scale.x, o.scale.y, o.scale.z, o.visible ? 1 : 0], i * 9));
    return d;
  }
  function restore(d) {
    world.actors.forEach((o, i) => {
      const k = i * 9;
      if (k >= d.length) { o.visible = false; return; }
      o.position.set(d[k], d[k + 1], d[k + 2]);
      o.rotation.y = d[k + 3];
      o.rotation.z = d[k + 4];
      o.scale.set(d[k + 5], d[k + 6], d[k + 7]);
      o.visible = d[k + 8] === 1;
    });
  }
  function record(dt) {
    const winning = mode === 'win';
    rec.push({ dt, winning, t: time, pos: hero.root.position.clone(), yaw: hero.root.rotation.y, blink: hero.root.visible, anim: heroAnim(), world: snapshot() });
    recLen += dt;
    while (!winning && recLen > 5) recLen -= rec.shift().dt;
  }
  function startReplay() {
    if (rec.length < 2) return;
    mode = 'replay';
    $('replayui').querySelector('span').textContent = '● REPLAY';
    replay = { i: 0, wait: 0, elapsed: 0, total: rec.reduce((sum, f) => sum + f.dt, 0), end: replay ? replay.end : snapshot(), shot: -1, puff: 0 };
    bits.splice(0).forEach((b) => scene.remove(b.m));
    showOnly(null);
    $('replayui').classList.remove('hidden');
    $('toast').classList.remove('show');
  }
  function endReplay() {
    if (mode !== 'replay') return;
    restore(replay.end);
    $('replayui').classList.add('hidden');
    showResults();
  }
  function updateReplay(dt) {
    replay.wait += dt;
    replay.elapsed += dt;
    while (replay.i < rec.length - 1 && replay.wait >= rec[replay.i].dt) replay.wait -= rec[replay.i++].dt;
    const f = rec[replay.i];
    restore(f.world);
    Characters.animate(hero, f.t, f.anim);
    hero.root.position.copy(f.pos);
    hero.root.rotation.y = f.yaw;
    hero.root.visible = true;
    P.pos.copy(f.pos);
    P.yaw = f.yaw;
    replay.puff -= dt;
    if ((f.anim.hover || f.anim.dash) && replay.puff <= 0) { const a = abilities[P.s.ability]; replay.puff = a.every; a.trail(); }
    if (f.winning && Math.random() < dt * 30) confetti();
    const floor = floorUnder(f.pos.x, f.pos.z, f.pos.y);
    blob.visible = !!floor;
    if (floor) blob.position.set(f.pos.x, floor.y + 0.03, f.pos.z);
    updateBits(dt);

    // Shot 1 tracks from the side; shot 2 looks back at the hero from in front.
    const shot = replay.elapsed < replay.total * 0.5 ? 0 : 1;
    const off = shot ? V(-5, 2.2, -8) : V(10, 3, 1);
    const want = off.add(f.pos);
    if (shot !== replay.shot) { replay.shot = shot; camera.position.copy(want); }
    else camera.position.lerp(want, Math.min(1, dt * 5));
    camera.lookAt(f.pos.x, f.pos.y + 0.9, f.pos.z);
    sun.position.set(f.pos.x + 9, f.pos.y + 24, f.pos.z + 12);
    sun.target.position.copy(f.pos);
    if (replay.elapsed > replay.total + 0.8) endReplay();
  }
  const confetti = () => spray(V(world.goal.x + (Math.random() - 0.5) * 7, world.goal.y + 6, world.goal.z + (Math.random() - 0.5) * 5), [0xff4fa0, 0xffd23f, 0x55d6ff, 0x72d957][Math.floor(Math.random() * 4)], 4, 3, 3);

  // Victory: the hero rides the pad up into the ring, then results appear.
  function updateWin(dt) {
    winT += dt;
    const g = world.goal;
    const rise = Math.min(3, winT * 1.6);
    g.obj.position.y = g.y + rise;
    P.pos.x += (g.x - P.pos.x) * dt * 4;
    P.pos.z += (g.z - P.pos.z) * dt * 4;
    P.pos.y = g.y + rise + Math.abs(Math.sin(winT * 6)) * 0.6;
    P.yaw += (winT < 2 ? 12 * dt : Math.atan2(Math.sin(-P.yaw), Math.cos(-P.yaw)) * dt * 6);
    if (Math.random() < dt * 30) confetti();
    if (winT > 2.2) startReplay();
  }

  const clock = (t) => {
    const tenths = Math.floor(t * 10);
    return `${Math.floor(tenths / 600)}:${String(Math.floor(tenths / 10) % 60).padStart(2, '0')}.${tenths % 10}`;
  };

  // A top-down map of the level, with the start at the bottom.
  const mapCanvas = $('minimap');
  let bounds = null;
  function measureLevel() {
    bounds = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
    if (world.tower) { bounds = { x0: -14, x1: 14, z0: -14, z1: 14 }; return; }
    for (const p of world.platforms) {
      const hw = p.type === 'disc' ? p.r : p.w / 2, hd = p.type === 'disc' ? p.r : p.d / 2;
      bounds.x0 = Math.min(bounds.x0, p.x - hw); bounds.x1 = Math.max(bounds.x1, p.x + hw);
      bounds.z0 = Math.min(bounds.z0, p.z - hd); bounds.z1 = Math.max(bounds.z1, p.z + hd);
    }
  }
  function drawMinimap() {
    const height = Math.round(Math.min(250, innerHeight * 0.42)) * (world.tower ? 0.6 : 1) | 0, width = world.tower ? height + 16 : Math.round(Math.min(130, height * 0.55)), dpr = Math.min(devicePixelRatio, 2);
    if (mapCanvas.width !== width * dpr || mapCanvas.height !== height * dpr) {
      mapCanvas.width = width * dpr;
      mapCanvas.height = height * dpr;
      mapCanvas.style.width = `${width}px`;
      mapCanvas.style.height = `${height}px`;
    }
    mapCanvas.style.top = `${$('hud').offsetTop + $('hud').offsetHeight + 10}px`;
    const c = mapCanvas.getContext('2d'), pad = 8;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, width, height);
    const sz = (height - pad * 2) / (bounds.z1 - bounds.z0);
    const sx = world.tower ? sz : Math.min((width - pad * 2) / (bounds.x1 - bounds.x0), sz * 2);
    const X = (x) => width / 2 + (x - (bounds.x0 + bounds.x1) / 2) * sx;
    const Y = (z) => pad + (z - bounds.z0) * sz;
    const dot = (x, z, r, color) => { c.fillStyle = color; c.beginPath(); c.arc(X(x), Y(z), r, 0, 7); c.fill(); };
    for (const p of world.platforms) {
      // In the tower only the stairs near your height are shown.
      if (p.off || (world.tower && (p.y - P.pos.y > 4 || P.pos.y - p.y > 6))) continue;
      c.fillStyle = Math.abs(p.y - P.pos.y) < 3 ? '#e8efff' : '#8fa3c8';
      c.beginPath();
      if (p.type === 'arc') {
        const a0 = Math.PI / 2 - p.a0, a1 = Math.PI / 2 - p.a1, r0 = p.r0 * sz;
        c.arc(X(0), Y(0), p.r1 * sz, a0, a1, true);
        c.arc(X(0), Y(0), r0, a1, a0, false);
      } else if (p.type === 'disc') c.ellipse(X(p.x), Y(p.z), p.r * sx, p.r * sz, 0, 0, 7);
      else c.rect(X(p.x - p.w / 2), Y(p.z - p.d / 2), p.w * sx, Math.max(2, p.d * sz));
      c.fill();
    }
    world.checkpoints.forEach((k) => dot(k.pos.x, k.pos.z, 2.5, k.on ? '#32e06a' : '#ff9f43'));
    world.friends.forEach((f) => { if (!f.saved) dot(f.pos.x, f.pos.z, 3.5, '#ff5fb0'); });
    if (world.axe && !world.axe.taken) { c.font = '14px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('🪓', X(world.axe.pos.x), Y(world.axe.pos.z)); }
    if (world.quest && world.quest.noticed) dot(world.quest.pos.x, world.quest.pos.z, 5, '#8a6a58');
    // How far up the tower you are.
    if (world.tower) {
      c.fillStyle = 'rgba(255,255,255,.3)';
      c.fillRect(width - 9, pad, 5, height - pad * 2);
      c.fillStyle = '#ffd23f';
      const up = Math.min(1, Math.max(0, P.pos.y / world.tower.top));
      c.fillRect(width - 9, height - pad - up * (height - pad * 2), 5, up * (height - pad * 2));
    }
    if (!world.goal.off) {
      c.fillStyle = '#ffb800';
      c.font = 'bold 15px system-ui';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('★', X(world.goal.x), Y(world.goal.z));
    }
    if (world.boss && world.boss.alive && (!world.tower || P.pos.y > world.tower.top - 3)) { c.fillStyle = world.boss.kind === 'hoggie' ? '#8a6a58' : '#d9822b'; c.fillRect(X(world.boss.pos.x) - 5, Y(world.boss.pos.z) - 5, 10, 10); }
    // The hero: an arrow pointing the way they face, with a pulsing ring.
    c.strokeStyle = '#ffd23f';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(X(P.pos.x), Y(P.pos.z), 8 + Math.sin(time * 6) * 2, 0, 7);
    c.stroke();
    c.save();
    c.translate(X(P.pos.x), Y(P.pos.z));
    c.rotate(Math.PI - P.yaw);
    c.fillStyle = '#e0242f';
    c.strokeStyle = '#fff';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(0, -7); c.lineTo(5, 5); c.lineTo(0, 2); c.lineTo(-5, 5);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
  }

  function updateHud() {
    if (mode === 'play') drawMinimap();
    $('hearts').textContent = '♥'.repeat(P.hp) + '♡'.repeat(Math.max(0, P.maxHp - P.hp));
    $('wallet').textContent = save.wallet.toLocaleString();
    $('buffs').textContent = [P.sword > 0 && `🗡️ ${P.sword}`, P.shield > 0 && `🛡️ ${P.shield}`, slowT > 0 && `⏳ ${Math.ceil(slowT)}s`, save.axe && save.hoggie === 'fled' && '🪓'].filter(Boolean).join('   ');
    $('buffs').classList.toggle('hidden', !$('buffs').textContent);
    const boss = world.boss;
    $('bossbar').classList.toggle('hidden', !(mode === 'play' && boss && boss.alive && boss.active));
    if (boss) $('bossbar').querySelector('b').textContent = boss.name.toUpperCase();
    if (boss) $('bossbar').querySelector('i').style.width = `${(Math.max(0, boss.hp) / boss.max) * 100}%`;
    $('coins').textContent = coinCount;
    $('kos').textContent = `${kills}/${world.enemies.length}`;
    $('time').textContent = clock(mode === 'win' ? finishTime : time);
    $('friends').textContent = `${saved.length}/${world.friends.length}`;
    $('hoverbar').firstElementChild.style.width = `${Math.max(0, P.hoverLeft / P.s.hover) * 100}%`;
  }

  function updateCamera(dt) {
    camFocus.x += (P.pos.x - camFocus.x) * Math.min(1, dt * 8);
    camFocus.z += (P.pos.z - camFocus.z) * Math.min(1, dt * 8);
    camFocus.y += (P.pos.y - camFocus.y) * Math.min(1, dt * (P.grounded ? 5 : 3));
    if (P.pos.y - camFocus.y < -3) camFocus.y = P.pos.y + 3;
    const dist = 10.5, cp = Math.cos(camPitch), t = world.tower;
    const climbing = t && P.pos.y < t.top - 0.1;
    let want, look;
    if (climbing) {
      // Follow round the spiral from just behind, so "forward" is always up the stairs.
      const a = Math.atan2(P.pos.x, P.pos.z), back = a - 0.7;
      want = V(Math.sin(back) * 9, camFocus.y + 1 + camPitch * 11, Math.cos(back) * 9);
      look = V(camFocus.x + Math.cos(a) * 1.5, camFocus.y + 1.2, camFocus.z - Math.sin(a) * 1.5);
      camYaw = Math.atan2(-Math.cos(a), Math.sin(a));
      P.onDeck = false;
    } else {
      // Stepping onto the roof turns the view toward the middle, once.
      if (t && !P.onDeck) { P.onDeck = true; camYaw = t.entry; }
      // While she's up and fighting, keep Hoggie in front of you.
      const foe = world.boss;
      if (t && foe && foe.alive && foe.active) {
        const to = Math.atan2(P.pos.x - foe.pos.x, P.pos.z - foe.pos.z);
        if (Math.hypot(P.pos.x - foe.pos.x, P.pos.z - foe.pos.z) > 3) camYaw += Math.atan2(Math.sin(to - camYaw), Math.cos(to - camYaw)) * Math.min(1, dt * 1.4);
      }
      want = V(camFocus.x + Math.sin(camYaw) * dist * cp, camFocus.y + 1.2 + Math.sin(camPitch) * dist, camFocus.z + Math.cos(camYaw) * dist * cp);
      look = V(camFocus.x, camFocus.y + 1.4, camFocus.z);
    }
    // Near Hoggie's tree, tip the view up so you can see her.
    const q = world.quest;
    if (q && !q.done) look.y += 2.6 * Math.max(0, 1 - Math.hypot(P.pos.x - q.pos.x, P.pos.z - q.pos.z) / 11);
    if (!t || camSnap) camera.position.copy(want);
    else camera.position.lerp(want, Math.min(1, dt * 6));
    camSnap = false;
    if (shake > 0) {
      shake -= dt;
      camera.position.x += (Math.random() - 0.5) * shake;
      camera.position.y += (Math.random() - 0.5) * shake;
    }
    camera.lookAt(look);
    sun.position.set(camFocus.x + 9, camFocus.y + 24, camFocus.z + 12);
    sun.target.position.copy(camFocus);
  }

  const heroAnim = () => ({ run: P.grounded ? P.run : 0, air: !P.grounded && mode === 'play', punch: Math.max(0, P.punch), spin: P.spin, hover: P.hovering, dash: P.dash > 0 });

  function drawHero(dt) {
    Characters.animate(hero, time, heroAnim());
    hero.sword.visible = P.sword > 0 && mode !== 'win';
    hero.sword.rotation.set(P.punch > 0 ? Math.sin((1 - P.punch) * Math.PI) * 1.9 : 0.25, 0, -0.2);
    hero.shield.visible = P.shield > 0 && mode === 'play';
    hero.axe.visible = !!(save.axe && world.quest && !world.quest.done);
    hero.axe.rotation.set(P.punch > 0 ? Math.sin((1 - P.punch) * Math.PI) * 1.9 : 0.15, 0, 0.25);
    hero.shield.scale.setScalar(1 + Math.sin(time * 6) * 0.03);
    hero.root.position.copy(P.pos);
    hero.root.rotation.y = P.spin > 0 ? P.yaw + (0.45 - P.spin) * 28 : P.yaw;
    hero.root.visible = P.invuln <= 0 || Math.floor(P.invuln * 12) % 2 === 0;
    const floor = floorUnder(P.pos.x, P.pos.z, P.pos.y);
    blob.visible = !!floor;
    if (floor) {
      blob.position.set(P.pos.x, floor.y + 0.03, P.pos.z);
      blob.scale.setScalar(Math.max(0.35, 1 - (P.pos.y - floor.y) * 0.08));
    }
  }

  // --- Character select previews ---
  const previews = [...document.querySelectorAll('.card canvas')].map((canvas, i) => {
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    r.setSize(canvas.width, canvas.height, false);
    r.outputEncoding = THREE.sRGBEncoding;
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight(0xffffff, 0x8a6fb0, 0.95));
    const l = new THREE.DirectionalLight(0xfff2d8, 0.9);
    l.position.set(3, 5, 6);
    sc.add(l);
    const c = Characters.create(i);
    sc.add(c.root);
    const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
    cam.position.set(0, 1.5, 4.8);
    cam.lookAt(0, 0.88, 0);
    return { r, sc, cam, c };
  });

  // Walking around the world map: show what you're standing next to.
  function updateMap(dt, input) {
    worldTime += dt;
    time += dt;
    world.update(dt, worldTime, P, fx);
    const oldX = P.pos.x, oldZ = P.pos.z;
    updatePlayer(dt, input);
    // Stay on the islands and the bridge, sliding along their edges.
    const walkable = (x, z) => Math.hypot(x, z) <= 20.8 || (world.bridge.open && ((x > 18 && x < 37.5 && Math.abs(z) <= 1.8) || Math.hypot(x - 58, z) <= 22.6));
    if (!walkable(P.pos.x, P.pos.z)) {
      if (walkable(P.pos.x, oldZ)) P.pos.z = oldZ;
      else if (walkable(oldX, P.pos.z)) P.pos.x = oldX;
      else { P.pos.x = oldX; P.pos.z = oldZ; }
    }
    const spot = world.spots.find((s) => (!s.live || s.live()) && Math.hypot(P.pos.x - s.x, P.pos.z - s.z) < 4.2) || null;
    if (spot !== near) {
      near = spot;
      $('levelcard').classList.toggle('hidden', !near);
      if (near) {
        $('toast').classList.remove('show');
        const shop = near.type === 'shop', soon = near.type === 'soon';
        $('cardtitle').textContent = shop ? 'Lovey Store' : soon ? near.name : World.themes[near.level].name;
        $('cardbody').innerHTML = shop ? `<p>You have ${save.wallet.toLocaleString()} points</p>` : soon ? '<p>A new level is coming soon!</p>' : topTable(near.level);
        $('playlevel').textContent = shop ? 'Shop' : 'Play';
        $('playlevel').classList.toggle('hidden', soon);
        $('cardhint').textContent = touchOn || soon ? '' : 'Press Enter or ✕';
        Sound.play('rustle');
      }
    }
    updateBits(dt);
    drawHero(dt);
    updateCamera(dt);
    updateHud();
  }

  let menuT = 0;
  function frame(dt) {
    const input = readInput(dt);
    if (mode === 'title' || mode === 'menu') {
      menuT += dt;
      world.update(dt, menuT, { pos: V(0, 50, 0), ground: null }, fx);
      camera.position.set(Math.sin(menuT * 0.12) * 30, 16, Math.cos(menuT * 0.12) * 30);
      camera.lookAt(0, 1, 0);
      if (mode === 'menu') previews.forEach((p, i) => {
        Characters.animate(p.c, menuT + i, { run: i === heroIndex ? 0.5 : 0 });
        p.c.root.rotation.y = i === heroIndex ? Math.sin(menuT * 1.3) * 0.7 : 0;
        p.r.render(p.sc, p.cam);
      });
    } else if (mode === 'cutscene') {
      updateCutscene(dt);
    } else if (mode === 'map') {
      updateMap(dt, input);
    } else if (mode === 'play' || mode === 'win') {
      // The time slower drags the world and the clock, not your hero.
      slowT = Math.max(0, slowT - dt);
      const slow = slowT > 0 ? 0.4 : 1;
      worldTime += dt * slow;
      time += dt * slow;
      world.update(dt * slow, worldTime, P, mode === 'play' ? fx : { ...fx, hurt() {}, coin() {} });
      if (world.dawn) blendTheme(world.theme, DAWN, world.dawn);
      if (mode === 'play') updatePlayer(dt, input);
      else updateWin(dt);
      // Winning or opening a screen can change the mode mid-frame.
      if (mode === 'play' || mode === 'win') {
        updateFriends(dt);
        updateBits(dt);
        drawHero(dt);
        updateCamera(dt);
        updateHud();
        record(dt);
      }
    } else if (mode === 'replay') {
      updateReplay(dt);
    } else if (mode === 'results') {
      updateBits(dt);
    }
    pressed.jump = pressed.punch = false;
    showTouch();
    if (toastT > 0 && mode !== 'pause' && mode !== 'bag') { toastT -= dt; if (toastT <= 0) $('toast').classList.remove('show'); }
  }

  let last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    let dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    frame(dt);
    renderer.render(scene, camera);
  }

  refreshCards();
  select(0);
  goTitle();
  requestAnimationFrame(loop);

  // Hooks used for automated play-testing.
  window.__game = {
    start: startLevel, map: goMap, get camera() { return camera; }, use: useItem, bag: openBag, save,
    step(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) frame(dt); renderer.render(scene, camera); },
    keys, pressed,
    get state() { return { mode, P, world, coinCount, kills, deaths, saved: saved.length, finishTime, time, level, recorded: rec.length }; },
  };
})();
