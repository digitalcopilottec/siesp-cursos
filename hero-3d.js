// Núcleo orbital do hero em Three.js: um poliedro em wireframe, três anéis
// de órbita e um campo de partículas no verde da marca.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const host = document.querySelector('.hero-3d');
const centered = host?.hasAttribute('data-centered');

if (host) {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const LIME = 0xc4f25c;
  const GOLD = 0xf4d895;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  camera.position.set(0, 0, 11);

  const rig = new THREE.Group();
  scene.add(rig);

  // Núcleo: icosaedro em wireframe com um sólido escuro por dentro.
  const core = new THREE.Group();
  const coreGeo = new THREE.IcosahedronGeometry(1.6, 1);
  core.add(
    new THREE.Mesh(coreGeo, new THREE.MeshBasicMaterial({ color: 0x0b140c, transparent: true, opacity: 0.85 })),
    new THREE.LineSegments(
      new THREE.WireframeGeometry(coreGeo),
      new THREE.LineBasicMaterial({ color: LIME, transparent: true, opacity: 0.75 })
    )
  );
  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(2.3, 32, 32),
    new THREE.MeshBasicMaterial({ color: LIME, transparent: true, opacity: 0.022 })
  );
  core.add(glow);
  rig.add(core);

  // Anéis de órbita, cada um com um "satélite".
  const rings = [
    { radius: 3.0, tilt: [1.2, 0.2, 0], color: LIME, speed: 0.5 },
    { radius: 3.8, tilt: [0.4, 0.9, 0.3], color: GOLD, speed: -0.32 },
    { radius: 4.6, tilt: [1.7, -0.5, 0.6], color: 0xaab9aa, speed: 0.22 },
  ].map(({ radius, tilt, color, speed }) => {
    const group = new THREE.Group();
    group.rotation.set(...tilt);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.008, 8, 200),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55 })
    );
    const sat = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 16), new THREE.MeshBasicMaterial({ color }));
    sat.position.x = radius;
    const pivot = new THREE.Group();
    pivot.add(sat);
    group.add(ring, pivot);
    rig.add(group);
    return { pivot, speed };
  });

  // Campo de partículas.
  const count = 900;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = 5 + Math.random() * 9;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    positions[i * 3 + 2] = r * Math.cos(phi);
  }
  const particlesGeo = new THREE.BufferGeometry();
  particlesGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const particles = new THREE.Points(
    particlesGeo,
    new THREE.PointsMaterial({ color: LIME, size: 0.035, transparent: true, opacity: 0.55 })
  );
  scene.add(particles);

  // Em telas largas o núcleo fica à direita do texto; no celular, ao fundo.
  function resize() {
    const { clientWidth: w, clientHeight: h } = host;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const wide = w > 960;
    if (centered) {
      rig.position.set(0, 0, 0);
      rig.scale.setScalar(w < 420 ? 0.6 : 0.78);
    } else {
      rig.position.set(wide ? 3.6 : 0, wide ? 0.2 : -1.8, 0);
      rig.scale.setScalar(wide ? 1 : 0.8);
    }
  }
  resize();
  new ResizeObserver(resize).observe(host);

  const pointer = { x: 0, y: 0 };
  window.addEventListener(
    'pointermove',
    (event) => {
      pointer.x = event.clientX / window.innerWidth - 0.5;
      pointer.y = event.clientY / window.innerHeight - 0.5;
    },
    { passive: true }
  );

  let visible = true;
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
  }).observe(host);

  const clock = new THREE.Clock();
  function frame() {
    requestAnimationFrame(frame);
    if (!visible) return;
    const t = clock.getElapsedTime();
    core.rotation.y = t * 0.25;
    core.rotation.x = t * 0.12;
    glow.scale.setScalar(1 + Math.sin(t * 1.6) * 0.04);
    rings.forEach(({ pivot, speed }) => (pivot.rotation.z = t * speed));
    particles.rotation.y = t * 0.02;
    rig.rotation.y += (pointer.x * 0.5 - rig.rotation.y) * 0.04;
    rig.rotation.x += (pointer.y * 0.3 - rig.rotation.x) * 0.04;
    renderer.render(scene, camera);
  }

  if (reduceMotion) {
    renderer.render(scene, camera);
  } else {
    frame();
  }
  host.dataset.ready = 'true';
}
