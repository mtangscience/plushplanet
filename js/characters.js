// The three heroes, built in code from the plush toys. Each faces +Z and stands with feet at y = 0.
const Characters = (() => {
  // Treat hex colours as sRGB so they render as saturated as written.
  if (window.THREE) THREE.ColorManagement.legacyMode = false;
  // Speckled bump map gives the fabric its terry-cloth look.
  function fuzzTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#888';
    g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 2600; i++) {
      const v = Math.floor(Math.random() * 255);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.beginPath();
      g.arc(Math.random() * 128, Math.random() * 128, 1 + Math.random() * 1.4, 0, 7);
      g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 2);
    return t;
  }
  let fuzz;
  const cache = {};
  function plush(color) {
    fuzz = fuzz || fuzzTexture();
    return cache[color] || (cache[color] = new THREE.MeshStandardMaterial({ color, roughness: 0.95, bumpMap: fuzz, bumpScale: 0.025 }));
  }
  const thread = () => new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 });
  const sphere = new THREE.SphereGeometry(1, 24, 18);

  function ball(parent, mat, x, y, z, sx, sy = sx, sz = sx) {
    const m = new THREE.Mesh(sphere, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.castShadow = true;
    parent.add(m);
    return m;
  }
  function group(parent, x = 0, y = 0, z = 0) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  }
  function smile(parent, x, y, z, r) {
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.18, 8, 20, Math.PI * 0.8), thread());
    m.position.set(x, y, z);
    m.rotation.z = Math.PI * 1.1;
    parent.add(m);
  }

  function broccoli(big) {
    const root = new THREE.Group();
    const body = group(root);
    const light = plush(big ? 0x8cbf55 : 0x86c24e);
    const teal = plush(big ? 0x2aa673 : 0x1fa57c);
    const foot = plush(0x35ab82);

    ball(body, light, 0, 0.56, 0, big ? 0.56 : 0.54, big ? 0.46 : 0.36, 0.44);

    const head = group(body, 0, big ? 1.14 : 0.94, -0.04);
    // Rows of puffy florets: [x, y, z, size]
    const florets = big
      ? [[-0.45, -0.08, 0.12, 0.23], [-0.15, -0.12, 0.2, 0.23], [0.15, -0.12, 0.2, 0.23], [0.45, -0.08, 0.12, 0.23],
         [-0.55, 0.22, 0.05, 0.27], [-0.2, 0.26, 0.17, 0.29], [0.19, 0.3, 0.16, 0.29], [0.55, 0.24, 0.03, 0.27],
         [-0.22, 0.58, 0.02, 0.29], [0.18, 0.62, 0, 0.29],
         [-0.3, 0.1, -0.22, 0.3], [0.3, 0.1, -0.22, 0.3], [0, 0.38, -0.2, 0.34]]
      : [[-0.46, 0.04, 0.05, 0.24], [-0.17, 0.12, 0.14, 0.28], [0.17, 0.14, 0.14, 0.28], [0.46, 0.06, 0.04, 0.24],
         [-0.34, -0.1, 0.1, 0.2], [0, -0.09, 0.16, 0.21], [0.34, -0.1, 0.1, 0.2],
         [-0.22, 0.12, -0.2, 0.28], [0.22, 0.12, -0.2, 0.28], [0, 0.24, -0.04, 0.26]];
    florets.forEach(([x, y, z, s]) => ball(head, teal, x, y, z, s, s * 0.9, s));

    const face = big ? 0.6 : 0.56;
    [-0.2, 0.2].forEach((x) => ball(body, thread(), x, face + 0.04, 0.41, 0.048, 0.055, 0.035));
    smile(body, 0, face - 0.02, 0.445, 0.07);

    const arms = [-1, 1].map((s) => {
      const a = group(body, s * (big ? 0.52 : 0.5), 0.64, 0.02);
      ball(a, light, s * 0.08, -0.12, 0.03, 0.12, big ? 0.24 : 0.17, 0.13).rotation.z = s * 0.45;
      return a;
    });
    const legs = [-1, 1].map((s) => {
      const l = group(root, s * 0.27, 0.22, 0.04);
      ball(l, foot, s * 0.03, -0.08, 0.08, 0.2, 0.14, 0.25);
      return l;
    });
    if (!big) {
      // Little red side tag, like the toy's (left blank).
      const tag = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.14), plush(0xc8282d));
      tag.position.set(0.55, 0.45, 0.05);
      body.add(tag);
    }
    return { root, body, head, arms, legs, cape: null };
  }

  // Tan blanket with soft cream patches and a darker hem, painted to match the toy.
  function blanketMaterial() {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d');
    g.fillStyle = '#cfa27c';
    g.fillRect(0, 0, 512, 512);
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    g.fillStyle = '#ead6bd';
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 7; col++) {
        const x = (col + 0.5 + (row % 2) * 0.5) * (512 / 7) + (rand() - 0.5) * 18;
        const y = 50 + row * 112 + (rand() - 0.5) * 24;
        const pts = Array.from({ length: 7 }, (_, i) => {
          const q = (i / 7) * Math.PI * 2, r = 26 + rand() * 19;
          return [x + Math.cos(q) * r, y + Math.sin(q) * r * 1.15];
        });
        // Rounded irregular patch, drawn twice so it wraps across the seam.
        [0, -512, 512].forEach((shift) => {
          g.beginPath();
          pts.forEach((p, i) => {
            const n = pts[(i + 1) % 7];
            if (!i) g.moveTo((p[0] + n[0]) / 2 + shift, (p[1] + n[1]) / 2);
            const m = pts[(i + 2) % 7];
            g.quadraticCurveTo(n[0] + shift, n[1], (n[0] + m[0]) / 2 + shift, (n[1] + m[1]) / 2);
          });
          g.fill();
        });
      }
    }
    g.fillStyle = '#a97a66';
    g.fillRect(0, 440, 512, 72);
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.13)' : 'rgba(90,50,30,0.13)';
      g.fillRect(rand() * 512, rand() * 512, 3, 3);
    }
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, side: THREE.DoubleSide });
  }

  // A blanket draped from the neck: deep folds, flaring out to four hanging corners.
  function drapeGeometry() {
    const A = 96, T = 24;
    const geo = new THREE.PlaneGeometry(1, 1, A, T);
    const p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const u = uv.getX(i), t = 1 - uv.getY(i);
      const q = -Math.PI + u * Math.PI * 2;
      const corner = Math.pow(Math.abs(Math.sin(2 * q)), 6);
      const fold = 1 + t * (0.13 * Math.sin(q * 7) + 0.06 * Math.sin(q * 13 + 1));
      const r = (0.2 + 0.46 * Math.pow(t, 0.75) + 0.24 * t * t * corner) * fold;
      p.setXYZ(i, Math.sin(q) * r, 0.9 - 0.76 * t - 0.14 * t * t * corner, Math.cos(q) * r * 0.9);
    }
    geo.computeVertexNormals();
    return geo;
  }

  function hweehwee() {
    const root = new THREE.Group();
    const body = group(root);
    const tan = plush(0xc99b72), cream = plush(0xe6dccb), brown = plush(0x7a5238);
    const blanket = blanketMaterial();

    const cape = new THREE.Mesh(drapeGeometry(), blanket);
    cape.castShadow = true;
    cape.userData.base = cape.geometry.attributes.position.array.slice();
    body.add(cape);
    // Bunched cloth held under the chin.
    ball(body, blanket, 0, 0.66, 0.3, 0.19, 0.13, 0.13);
    ball(body, blanket, -0.1, 0.55, 0.34, 0.11, 0.14, 0.09).rotation.z = 0.5;
    ball(body, blanket, 0.11, 0.53, 0.34, 0.1, 0.15, 0.09).rotation.z = -0.4;

    const head = group(body, 0, 1.12, 0.04);
    ball(head, tan, 0, 0.04, 0, 0.47, 0.39, 0.38);
    ball(head, cream, 0, -0.095, 0.11, 0.425, 0.24, 0.31);
    ball(head, cream, 0, -0.085, 0.36, 0.21, 0.15, 0.17);
    [-1, 1].forEach((s) => {
      // Soft ears with a gentle point.
      const ear = group(head, s * 0.29, 0.31, -0.02);
      ear.rotation.z = -s * 0.5;
      // One smooth rounded-triangle profile, spun into an ear.
      const profile = [[0.17, -0.05], [0.15, 0.05], [0.105, 0.14], [0.06, 0.19], [0.025, 0.21], [0, 0.215]].map(([x, y]) => new THREE.Vector2(x, y));
      const outer = new THREE.Mesh(new THREE.LatheGeometry(profile, 24), tan);
      outer.scale.z = 0.5;
      outer.castShadow = true;
      ear.add(outer);
      ball(ear, brown, 0, 0.06, 0.07, 0.065, 0.085, 0.025);
      ball(head, thread(), s * 0.2, 0.085, 0.345, 0.033, 0.036, 0.03);
    });
    ball(head, brown, 0, -0.025, 0.525, 0.085, 0.055, 0.045);
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.075, 0.014), thread());
    line.position.set(0, -0.11, 0.527);
    head.add(line);
    smile(head, -0.058, -0.125, 0.515, 0.062);
    smile(head, 0.058, -0.125, 0.515, 0.062);

    // Arms wrap round the front, paws meeting to clutch the blanket.
    const arms = [-1, 1].map((s) => {
      const a = group(body, s * 0.36, 0.76, 0.1);
      ball(a, tan, -s * 0.08, -0.07, 0.2, 0.2, 0.1, 0.12).rotation.y = s * 0.75;
      ball(a, tan, -s * 0.25, -0.1, 0.33, 0.125, 0.095, 0.1);
      return a;
    });

    return { root, body, head, arms, legs: [], cape, clutch: true, float: 0.2 };
  }

  // The friends waiting to be rescued, built from three more plushies.
  function starBlanket(base, star) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = base;
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = star;
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 7; col++) {
        const x = (col + (row % 2) * 0.5) * 37 + 10, y = row * 50 + 30;
        g.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = (i * Math.PI) / 5 - Math.PI / 2, r = i % 2 ? 4 : 10;
          g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        }
        g.fill();
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, side: THREE.DoubleSide });
  }

  function friend(kind) {
    const root = new THREE.Group();
    const body = group(root);
    const lamb = kind === 'lamb';
    const fur = plush({ elephant: 0xc3c9cf, bear: 0xb9bfc3, lamb: 0xcfccca }[kind]);
    const pale = plush(0xe2dedb), pink = plush(0xc7aab5), dark = plush(0x55585c);
    const cloth = lamb ? starBlanket('#b7a6b6', '#e6dde6') : plush(kind === 'bear' ? 0xaeb1b3 : 0xbfc4c9).clone();
    cloth.side = THREE.DoubleSide;
    const drape = new THREE.Mesh(drapeGeometry(), cloth);
    drape.castShadow = true;
    body.add(drape);

    const head = group(body, 0, 1.18, 0.04);
    ball(head, fur, 0, 0, 0, 0.46, kind === 'bear' ? 0.45 : 0.42, 0.39);

    // A stitched arc: smiling shut eyes curve up, sleeping ones curve down.
    function arc(x, y, z, r, happy) {
      const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.014, 8, 20, Math.PI * 0.75), thread());
      m.position.set(x, y, z);
      m.rotation.z = Math.PI * (happy ? 0.125 : 1.125);
      head.add(m);
    }
    function stitch(x, y, z, len, angle) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.016, len, 0.016), thread());
      m.position.set(x, y, z);
      m.rotation.z = angle;
      head.add(m);
    }
    const arm = (s, mat = fur) => ball(body, mat, s * 0.26, 0.7, 0.34, 0.2, 0.11, 0.13);

    if (kind === 'elephant') {
      [-1, 1].forEach((s) => {
        ball(head, fur, s * 0.5, 0.05, -0.04, 0.25, 0.32, 0.07).rotation.z = -s * 0.2;
        ball(head, pale, s * 0.52, 0.04, 0.02, 0.18, 0.24, 0.04).rotation.z = -s * 0.2;
        arc(s * 0.2, 0.11, 0.365, 0.07, false);
      });
      const curve = new THREE.CatmullRomCurve3([[0.07, -0.02, 0.33], [0.03, -0.19, 0.48], [-0.14, -0.23, 0.52], [-0.24, -0.07, 0.49]].map((p) => new THREE.Vector3(...p)));
      const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.095, 14), fur);
      trunk.castShadow = true;
      head.add(trunk);
      ball(head, fur, -0.24, -0.07, 0.49, 0.095);
      ball(head, fur, 0.07, -0.02, 0.33, 0.12);
      arm(-1); arm(1);
    } else if (kind === 'bear') {
      [-1, 1].forEach((s) => {
        ball(head, fur, s * 0.31, 0.35, 0, 0.14, 0.14, 0.09);
        ball(head, dark, s * 0.18, 0.07, 0.36, 0.05, 0.062, 0.035);
      });
      const nose = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.018, 8, 18), thread());
      nose.position.set(0, -0.09, 0.39);
      head.add(nose);
      // White tie round the neck and arms held out.
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 10, 30), pale);
      tie.position.set(0, 0.84, 0.03);
      tie.rotation.x = Math.PI / 2;
      body.add(tie);
      ball(body, pale, -0.06, 0.82, 0.29, 0.08, 0.06, 0.05);
      [-1, 1].forEach((s) => ball(body, fur, s * 0.42, 0.66, 0.14, 0.26, 0.11, 0.13).rotation.z = -s * 0.25);
    } else {
      // Woolly cap, floppy ears, happy face and paws clasped under the chin.
      ball(head, plush(0xd9d6d3), 0, 0.13, -0.07, 0.48, 0.36, 0.38);
      [-1, 1].forEach((s) => {
        ball(head, fur, s * 0.52, -0.08, 0.02, 0.22, 0.11, 0.09).rotation.z = -s * 0.5;
        arc(s * 0.2, 0.06, 0.375, 0.062, true);
      });
      stitch(-0.035, -0.07, 0.392, 0.085, 0.9);
      stitch(0.035, -0.07, 0.392, 0.085, -0.9);
      stitch(0, -0.13, 0.392, 0.08, 0);
      smile(head, 0, -0.15, 0.385, 0.075);
      arm(-1); arm(1);
      ball(body, pink, -0.28, 0.83, 0.38, 0.15, 0.1, 0.06).rotation.z = 0.5;
    }
    return root;
  }

  // Sunny: a smooth orange-brown cube with a purple 4 on top and a red smiley on the front.
  function spongeTexture(mark) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#d9822b';
    g.fillRect(0, 0, 256, 256);
    g.lineCap = g.lineJoin = 'round';
    if (mark === 'four') {
      g.font = 'bold 190px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = 10;
      g.strokeStyle = '#f7e9ff';
      g.strokeText('4', 128, 138);
      g.fillStyle = '#7b2fc4';
      g.fillText('4', 128, 138);
    } else if (mark === 'face') {
      g.fillStyle = g.strokeStyle = '#d81f2a';
      [82, 174].forEach((x) => { g.beginPath(); g.ellipse(x, 92, 15, 21, 0, 0, 7); g.fill(); });
      g.lineWidth = 18;
      g.beginPath();
      g.arc(128, 130, 66, 0.15 * Math.PI, 0.85 * Math.PI);
      g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    return t;
  }
  function spongeCube(size) {
    const mat = (mark) => new THREE.MeshStandardMaterial({ map: spongeTexture(mark), roughness: 0.55, emissive: 0xffffff, emissiveIntensity: 0 });
    const side = mat(), top = mat('four'), face = mat('face');
    // Box face order: +x, -x, +y, -y, +z (front), -z
    const m = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), [side, side, top, side, face, side]);
    m.castShadow = true;
    m.userData.mats = [side, top, face];
    return m;
  }
  // The whole of Sunny, `size` across: cube, four red wheels and two robot arms.
  function sunny(size) {
    const root = new THREE.Group();
    const body = group(root);
    const paint = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.4, ...extra });
    const red = paint(0xe0242f), steel = paint(0xb9c2d0, { metalness: 0.6, roughness: 0.3 }), joint = paint(0x4a5262, { metalness: 0.5 }), white = paint(0xf4f4f4);
    const part = (geo, mat, parent, x, y, z) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      parent.add(m);
      return m;
    };
    const radius = size * 0.17;
    const head = group(body, 0, size / 2 + radius * 0.8, 0);
    const cube = spongeCube(size);
    head.add(cube);
    const wheels = [];
    [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => {
      const w = group(root, sx * size * 0.45, radius, sz * size * 0.36);
      const tyre = part(new THREE.CylinderGeometry(radius, radius, size * 0.16, 24), red, w, 0, 0, 0);
      tyre.rotation.z = Math.PI / 2;
      part(new THREE.CylinderGeometry(radius * 0.45, radius * 0.45, size * 0.18, 16), white, w, 0, 0, 0).rotation.z = Math.PI / 2;
      // Spokes show the wheel turning.
      part(new THREE.BoxGeometry(size * 0.19, radius * 1.5, radius * 0.2), joint, w, 0, 0, 0);
      wheels.push(w);
    }));
    const arms = [-1, 1].map((s) => {
      const a = group(body, s * size * 0.54, size / 2 + radius * 0.8, 0);
      const rod = (from, to, thick) => {
        const p = new THREE.Vector3(...from), q = new THREE.Vector3(...to), d = q.clone().sub(p);
        const m = part(new THREE.CylinderGeometry(thick, thick, d.length(), 10), steel, a, 0, 0, 0);
        m.position.copy(p).addScaledVector(d, 0.5);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      };
      const knob = (at, r) => part(new THREE.SphereGeometry(r, 14, 10), joint, a, ...at);
      const elbow = [s * size * 0.22, -size * 0.1, 0], wrist = [s * size * 0.24, -size * 0.07, size * 0.3];
      knob([0, 0, 0], size * 0.09);
      rod([0, 0, 0], elbow, size * 0.045);
      knob(elbow, size * 0.075);
      rod(elbow, wrist, size * 0.04);
      knob(wrist, size * 0.065);
      // A two-pronged claw.
      [-1, 1].forEach((k) => {
        const tip = [wrist[0] + k * size * 0.08, wrist[1], wrist[2] + size * 0.1];
        rod(wrist, tip, size * 0.028);
        rod(tip, [wrist[0] + k * size * 0.035, wrist[1], wrist[2] + size * 0.2], size * 0.028);
      });
      return a;
    });
    return { root, body, head, cube, arms, wheels, legs: [], cape: null };
  }

  // Hoggie the hedgehog: shaggy grey back, cream chest, smooth tan face, black button nose.
  function hoggie() {
    const root = new THREE.Group();
    const body = group(root);
    const soft = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.95, emissive: 0xffffff, emissiveIntensity: 0 });
    const fur = soft(0xffffff), grey = soft(0x7a6e67), cream = soft(0xcfc0a4), tan = soft(0xcfae82), earTan = soft(0xb59872);
    const black = new THREE.MeshStandardMaterial({ color: 0x0e0c0c, roughness: 0.15 });
    const greys = [0x6b605a, 0x7e726a, 0x93877b, 0x756961], creams = [0xd8cab0, 0xc9b99c, 0xe0d4bd];
    const tuftGeo = new THREE.SphereGeometry(1, 6, 5);
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    // Hundreds of little yarn loops over an egg shape give the shaggy coat.
    function shag(parent, centre, radii, count, paint, core) {
      ball(parent, core, ...centre, radii[0] * 0.96, radii[1] * 0.96, radii[2] * 0.96);
      const tufts = new THREE.InstancedMesh(tuftGeo, fur, count);
      const m = new THREE.Object3D(), colour = new THREE.Color();
      let used = 0;
      for (let i = 0; i < count; i++) {
        const ny = 1 - (2 * (i + 0.5)) / count, q = Math.sqrt(1 - ny * ny), a = i * 2.39996;
        const nx = Math.cos(a) * q, nz = Math.sin(a) * q;
        const palette = paint(nx, ny, nz);
        if (!palette) continue;
        m.position.set(centre[0] + nx * radii[0], centre[1] + ny * radii[1], centre[2] + nz * radii[2]);
        m.lookAt(m.position.x + nx + (rand() - 0.5), m.position.y + ny + (rand() - 0.5), m.position.z + nz + (rand() - 0.5));
        m.scale.set(0.027, 0.027, 0.05 + rand() * 0.025);
        m.updateMatrix();
        tufts.setMatrixAt(used, m.matrix);
        tufts.setColorAt(used++, colour.set(palette[Math.floor(rand() * palette.length)]));
      }
      tufts.count = used;
      tufts.castShadow = true;
      parent.add(tufts);
    }
    shag(body, [0, 0.67, -0.08], [0.55, 0.66, 0.5], 1100, (x, y, z) => (z > 0.5 && y > -0.45 && Math.abs(x) < 0.66 ? creams : greys), grey);
    ball(body, cream, 0, 0.62, 0.16, 0.34, 0.38, 0.28);
    const head = group(body, 0, 1.06, 0.2);
    shag(head, [0, 0, 0], [0.4, 0.37, 0.29], 520, (x, y, z) => {
      if (z > 0.5 && y < 0.55 && Math.abs(x) < 0.72) return null; // bare face
      return y > 0.72 || z < -0.1 ? greys : creams;
    }, cream);
    ball(head, tan, 0, -0.05, 0.2, 0.275, 0.255, 0.25);
    ball(head, black, 0, -0.065, 0.45, 0.105, 0.078, 0.062);
    [-1, 1].forEach((s) => {
      ball(head, black, s * 0.19, 0.085, 0.37, 0.052, 0.058, 0.045);
      ball(head, soft(0xffffff), s * 0.19 - 0.018, 0.105, 0.414, 0.012);
      const ear = group(head, s * 0.39, 0.17, 0.08);
      ear.rotation.z = -s * 0.5;
      ball(ear, earTan, 0, 0, 0, 0.13, 0.155, 0.05);
      ball(ear, tan, 0, -0.01, 0.035, 0.08, 0.1, 0.025);
    });
    const arms = [-1, 1].map((s) => {
      const a = group(body, s * 0.34, 0.54, 0.02);
      ball(a, tan, s * 0.02, 0, 0.42, 0.11, 0.095, 0.075).rotation.z = -s * 0.5;
      return a;
    });
    const legs = [-1, 1].map((s) => {
      const l = group(root, s * 0.3, 0.2, 0.06);
      ball(l, earTan, 0, -0.13, 0.18, 0.14, 0.075, 0.2);
      return l;
    });
    // Her old sewn-in tag.
    const tag = group(body, 0.45, 0.16, 0.24);
    tag.rotation.set(0, 0.8, -0.4);
    [[0xd9452f, 0.19, 0.11, 0.02], [0xeee6d8, 0.16, 0.08, 0.035]].forEach(([color, x, y, z]) => tag.add(new THREE.Mesh(new THREE.BoxGeometry(x, y, z), soft(color))));
    return { root, body, head, arms, legs, cape: null, rolls: 0.67, mats: [fur, grey, cream, tan, earTan] };
  }

  const stats = [
    { name: 'Little Broccoli', speed: 8.4, jump: 13.2, hover: 1.0, reach: 1.5, scale: 0.9, radius: 0.45, ability: 'fart' },
    { name: 'Broccoli', speed: 7.2, jump: 12.4, hover: 0.95, reach: 2.2, scale: 1.12, radius: 0.55, ability: 'copter' },
    { name: 'Hwee Hwee', speed: 7.7, jump: 12.6, hover: 1.7, reach: 1.7, scale: 1.0, radius: 0.48, ability: 'blanket' },
    { name: 'Sunny', speed: 7.9, jump: 12.8, hover: 1.25, reach: 2.0, scale: 1.0, radius: 0.52, ability: 'rush' },
    { name: 'Hoggie', speed: 8.1, jump: 12.7, hover: 1.4, reach: 1.8, scale: 0.95, radius: 0.52, ability: 'roll' },
  ];

  function create(i) {
    const c = i === 4 ? hoggie() : i === 3 ? sunny(0.95) : i === 2 ? hweehwee() : broccoli(i === 1);
    c.headY = c.head.position.y;
    c.glide = 0; // eases from 0 to 1 while gliding
    if (i === 1) {
      // Broccoli's crown spins like a rotor; the stalk shows when it lifts.
      c.copter = true;
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.24, 0.5, 18), plush(0x8cbf55));
      stalk.position.set(0, 0.95, -0.04);
      stalk.castShadow = true;
      c.body.add(stalk);
    }
    c.root.scale.setScalar(stats[i].scale);
    return c;
  }

  // Shared idle / run / air / punch animation.
  function animate(c, t, { run = 0, air = false, punch = 0, spin = 0, hover = false, dash = false } = {}) {
    const s = Math.sin(t * 13) * run;
    if (c.legs.length) {
      c.legs[0].rotation.x = air ? -0.6 : s * 0.9;
      c.legs[1].rotation.x = air ? 0.4 : -s * 0.9;
    }
    if (c.wheels) c.wheels.forEach((w) => (w.rotation.x += dash ? 1.3 : run * 0.3));
    if (c.float) c.body.position.y = c.float + Math.sin(t * 3.2) * 0.07;
    else c.body.position.y = air ? 0 : Math.abs(Math.cos(t * 13)) * 0.08 * run + Math.sin(t * 2.5) * 0.012;
    c.body.rotation.x = run * 0.14 + (hover ? 0.1 : 0);
    c.body.rotation.z = c.float ? Math.sin(t * 2) * 0.05 : s * 0.06;
    c.head.rotation.z = Math.sin(t * 2.1) * 0.03 - s * 0.05;
    c.arms.forEach((a, i) => {
      const side = i ? 1 : -1;
      if (c.clutch) a.rotation.set(0, 0, 0);
      else a.rotation.set(air ? -0.5 : (i ? s : -s) * 0.8, 0, air ? side * 0.7 : 0);
      a.position.z = 0.02;
      a.scale.setScalar(1);
    });
    if (punch > 0) {
      const k = Math.sin((1 - punch) * Math.PI);
      const a = c.arms[1];
      // A clutching paw swings forward from the blanket; other arms swing from the side.
      if (c.clutch) a.rotation.set(-0.15 * k, 0.3 * k, 0);
      else a.rotation.set(-1.5 * k, -0.5 * k, 0);
      a.position.z = 0.02 + (c.clutch ? 0.2 : 0.55) * k;
      a.scale.setScalar(1 + (c.clutch ? 0.35 : 1.1) * k);
    }
    if (spin > 0) c.arms.forEach((a, i) => { a.rotation.set(0, c.clutch ? (i ? 1 : -1) * 2.2 : 0, c.clutch ? 0 : (i ? 1 : -1) * 1.5); a.scale.setScalar(c.clutch ? 1.25 : 1.7); });
    c.glide += ((hover ? 1 : 0) - c.glide) * 0.2;
    if (c.copter) {
      const w = c.glide;
      if (hover) c.head.rotation.y += 0.6;
      else c.head.rotation.y += (Math.round(c.head.rotation.y / (Math.PI * 2)) * Math.PI * 2 - c.head.rotation.y) * 0.2;
      c.head.scale.set(1 + 0.32 * w, 1 - 0.2 * w, 1 + 0.32 * w);
      c.head.position.y = c.headY + 0.22 * w;
    }
    if (c.cape) {
      // The hem ripples, and trails behind when moving, jumping or hovering.
      const p = c.cape.geometry.attributes.position, base = c.cape.userData.base;
      const drag = Math.min(1.3, run * 0.8 + (air ? 0.3 : 0) + (hover ? 0.4 : 0));
      for (let i = 0; i < p.count; i++) {
        const x = base[i * 3], y = base[i * 3 + 1], z = base[i * 3 + 2];
        const low = Math.max(0, (0.9 - y) / 0.9);
        const wave = Math.sin(t * (4 + drag * 7) + Math.atan2(x, z) * 5) * low * low * (0.025 + drag * 0.05);
        // While gliding the whole blanket billows open like a parachute.
        const open = c.glide, k = 1 + wave + open * low * 0.6, sway = drag * (1 - open * 0.8);
        p.setXYZ(i, x * k, y + low * low * sway * 0.16 + open * low * 0.1 + (hover ? wave : 0), z * k - low * low * sway * 0.3);
      }
      p.needsUpdate = true;
      c.cape.geometry.computeVertexNormals();
    }
    if (c.wheels && dash) c.body.rotation.x = 0.22;
    if (c.rolls) {
      // Curl up and tumble forward around the middle of the body.
      c.legs.forEach((l) => (l.visible = !dash));
      c.body.position.z = 0;
      if (dash) {
        const a = t * 24, h = c.rolls;
        c.body.rotation.set(a, 0, 0);
        c.body.position.set(0, h - h * Math.cos(a), -h * Math.sin(a));
      }
    }
  }

  return { create, animate, friend, spongeCube, sunny, hoggie, stats, plush };
})();
