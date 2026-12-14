import * as THREE from 'three';

interface GroundVehicle {
  group: THREE.Group;
  axis: 'x' | 'z';
  laneCoord: number;
  direction: 1 | -1;
  pos: number;
  speed: number;
  limit: number;
}

interface FlyingVehicle {
  group: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  t: number;
  speed: number;
}

export interface TrafficSystem {
  update: (delta: number, elapsed: number) => void;
  setEnabled: (enabled: boolean) => void;
  setSpeedMultiplier: (mult: number) => void;
  setActiveFraction: (fraction: number) => void;
  getActiveCount: () => number;
  dispose: () => void;
}

// Module-scope reusable math helpers (zero GC in render loop)
const _pos = new THREE.Vector3();
const _nextPos = new THREE.Vector3();
const _tangent = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();

export function createTrafficSystem(scene: THREE.Scene): TrafficSystem {
  const trafficGroup = new THREE.Group();
  trafficGroup.name = 'CyberTrafficSystem';
  scene.add(trafficGroup);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Composite 5-Part Ground Cyber-Car Geometry (Extruded beveled wedge chassis)
  const carShape = new THREE.Shape();
  carShape.moveTo(-1.85, 0.22);
  carShape.lineTo(1.85, 0.22);
  carShape.lineTo(1.68, 0.56);
  carShape.lineTo(0.75, 0.72);
  carShape.lineTo(-0.45, 0.98);
  carShape.lineTo(-1.45, 0.88);
  carShape.lineTo(-1.85, 0.45);
  carShape.closePath();

  const chassisGeo = trackGeo(
    new THREE.ExtrudeGeometry(carShape, {
      depth: 1.5,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 2,
    })
  );
  chassisGeo.translate(0, 0, -0.75);
  chassisGeo.rotateY(Math.PI / 2); // Forward along +Z

  const canopyGeo = trackGeo(new THREE.BoxGeometry(1.18, 0.36, 1.65));
  const headlightGeo = trackGeo(new THREE.BoxGeometry(1.24, 0.14, 0.12));
  const taillightGeo = trackGeo(new THREE.BoxGeometry(1.28, 0.14, 0.12));
  const wheelPodGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 1.64, 10));
  wheelPodGeo.rotateZ(Math.PI / 2);

  // Materials
  const bodyColors = [0x1e293b, 0x0f172a, 0x334155, 0x164e63, 0x3b0764];
  const bodyMats = bodyColors.map((c) =>
    trackMat(
      new THREE.MeshPhysicalMaterial({
        color: c,
        metalness: 0.85,
        roughness: 0.22,
        clearcoat: 0.9,
        clearcoatRoughness: 0.1,
      })
    )
  );
  const canopyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x020617,
      metalness: 0.4,
      roughness: 0.08,
    })
  );
  const headlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 3.0,
      roughness: 0.1,
    })
  );
  const taillightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfecdd3,
      emissive: 0xf43f5e,
      emissiveIntensity: 2.8,
      roughness: 0.1,
    })
  );
  const wheelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x090d16,
      roughness: 0.82,
      metalness: 0.15,
    })
  );

  const buildGroundCar = (colorIdx: number) => {
    const car = new THREE.Group();

    // Part 1: Sleek Beveled Chassis
    const body = new THREE.Mesh(chassisGeo, bodyMats[colorIdx % bodyMats.length]);
    car.add(body);

    // Part 2: Tinted Cockpit Canopy
    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.position.set(0, 0.82, -0.15);
    car.add(canopy);

    // Part 3: Headlight Bar
    const frontLight = new THREE.Mesh(headlightGeo, headlightMat);
    frontLight.position.set(0, 0.42, 1.85);
    car.add(frontLight);

    // Part 4: Taillight Bar
    const rearLight = new THREE.Mesh(taillightGeo, taillightMat);
    rearLight.position.set(0, 0.48, -1.85);
    car.add(rearLight);

    // Part 5: Front & Rear Wheel Axles
    const frontWheels = new THREE.Mesh(wheelPodGeo, wheelMat);
    frontWheels.position.set(0, 0.28, 1.05);
    car.add(frontWheels);

    const rearWheels = new THREE.Mesh(wheelPodGeo, wheelMat);
    rearWheels.position.set(0, 0.28, -1.05);
    car.add(rearWheels);

    return car;
  };

  const groundVehicles: GroundVehicle[] = [];
  const avenueCoords = [-48, -16, 16, 48];
  const limit = 96;

  let carCounter = 0;
  avenueCoords.forEach((coord) => {
    // 2 opposite lanes per avenue, both Z and X roads
    ([-1, 1] as const).forEach((dir) => {
      const laneOffset = dir === 1 ? 2.1 : -2.1;
      for (let k = 0; k < 3; k++) {
        const car = buildGroundCar(carCounter++);
        const startPos = -limit + k * 64 + (dir > 0 ? 8 : 24);
        trafficGroup.add(car);
        groundVehicles.push({
          group: car,
          axis: 'z',
          laneCoord: coord + laneOffset,
          direction: dir,
          pos: startPos,
          speed: 14 + (carCounter % 4) * 3.2,
          limit,
        });
      }

      for (let k = 0; k < 3; k++) {
        const car = buildGroundCar(carCounter++);
        const startPos = -limit + k * 64 + (dir > 0 ? 18 : 4);
        trafficGroup.add(car);
        groundVehicles.push({
          group: car,
          axis: 'x',
          laneCoord: coord - laneOffset,
          direction: dir,
          pos: startPos,
          speed: 13.5 + (carCounter % 5) * 2.8,
          limit,
        });
      }
    });
  });

  // Composite 5-Part Aerial Hover-Spinners (Flying Cyber Vehicles)
  const hullGeo = trackGeo(new THREE.BoxGeometry(1.1, 0.42, 3.4));
  const nacelleGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.28, 2.2, 8));
  nacelleGeo.rotateX(Math.PI / 2);
  const spinnerCanopyGeo = trackGeo(new THREE.BoxGeometry(0.76, 0.34, 1.5));
  const thrusterGlowGeo = trackGeo(new THREE.BoxGeometry(0.86, 0.14, 0.16));

  const thrusterCyanMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x22d3ee,
      emissiveIntensity: 3.2,
      roughness: 0.1,
    })
  );
  const thrusterAmberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 3.0,
      roughness: 0.1,
    })
  );

  const buildHoverSpinner = (idx: number) => {
    const spinner = new THREE.Group();
    const hull = new THREE.Mesh(hullGeo, bodyMats[idx % bodyMats.length]);
    spinner.add(hull);

    const canopy = new THREE.Mesh(spinnerCanopyGeo, canopyMat);
    canopy.position.set(0, 0.3, 0.15);
    spinner.add(canopy);

    const nacelleMat = idx % 2 === 0 ? thrusterCyanMat : thrusterAmberMat;

    const leftPod = new THREE.Mesh(nacelleGeo, bodyMats[(idx + 1) % bodyMats.length]);
    leftPod.position.set(-0.82, 0, -0.1);
    spinner.add(leftPod);

    const rightPod = new THREE.Mesh(nacelleGeo, bodyMats[(idx + 1) % bodyMats.length]);
    rightPod.position.set(0.82, 0, -0.1);
    spinner.add(rightPod);

    const rearThruster = new THREE.Mesh(thrusterGlowGeo, nacelleMat);
    rearThruster.position.set(0, 0, -1.72);
    spinner.add(rearThruster);

    return spinner;
  };

  const flightPaths = [
    new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-76, 26, -42),
        new THREE.Vector3(-24, 30, -12),
        new THREE.Vector3(24, 34, -22),
        new THREE.Vector3(74, 28, 18),
        new THREE.Vector3(28, 25, 62),
        new THREE.Vector3(-42, 29, 44),
      ],
      true
    ),
    new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(62, 38, -56),
        new THREE.Vector3(12, 42, -52),
        new THREE.Vector3(-56, 36, -34),
        new THREE.Vector3(-58, 34, 24),
        new THREE.Vector3(-10, 40, 56),
        new THREE.Vector3(56, 36, 36),
      ],
      true
    ),
    new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-82, 18.2, -16),
        new THREE.Vector3(-48, 19.7, -48),
        new THREE.Vector3(-16, 21.2, -16),
        new THREE.Vector3(16, 19.2, -48),
        new THREE.Vector3(48, 18.2, -16),
        new THREE.Vector3(16, 20.2, 16),
        new THREE.Vector3(-48, 18.7, 16),
      ],
      true
    ),
  ];

  const flyingVehicles: FlyingVehicle[] = [];
  flightPaths.forEach((curve, pIdx) => {
    const countOnPath = 5;
    for (let i = 0; i < countOnPath; i++) {
      const spinner = buildHoverSpinner(pIdx * 5 + i);
      trafficGroup.add(spinner);
      flyingVehicles.push({
        group: spinner,
        curve,
        t: i / countOnPath,
        speed: 0.022 + (i % 3) * 0.005,
      });
    }
  });

  let enabled = true;
  let speedMultiplier = 1;
  let activeFraction = 1;

  const updateVisibility = () => {
    const groundCap = Math.max(8, Math.round(groundVehicles.length * activeFraction));
    const flyCap = Math.max(4, Math.round(flyingVehicles.length * activeFraction));

    groundVehicles.forEach((v, idx) => {
      v.group.visible = enabled && idx < groundCap;
    });
    flyingVehicles.forEach((v, idx) => {
      v.group.visible = enabled && idx < flyCap;
    });
  };

  // Position all vehicles cleanly on initial mount
  const syncPositions = (dt: number, elapsed: number) => {
    const step = enabled ? dt * speedMultiplier : 0;

    for (let i = 0; i < groundVehicles.length; i++) {
      const v = groundVehicles[i];
      if (!v.group.visible) continue;

      v.pos += v.direction * v.speed * step;
      if (v.pos > v.limit) v.pos = -v.limit;
      if (v.pos < -v.limit) v.pos = v.limit;

      if (v.axis === 'z') {
        v.group.position.set(v.laneCoord, 0.03, v.pos);
        v.group.rotation.y = v.direction === 1 ? 0 : Math.PI;
      } else {
        v.group.position.set(v.pos, 0.03, v.laneCoord);
        v.group.rotation.y = v.direction === 1 ? Math.PI / 2 : -Math.PI / 2;
      }
    }

    for (let i = 0; i < flyingVehicles.length; i++) {
      const f = flyingVehicles[i];
      if (!f.group.visible) continue;

      f.t = (f.t + f.speed * step) % 1;
      f.curve.getPointAt(f.t, _pos);
      f.curve.getTangentAt(f.t, _tangent);
      // Gentle hover bob
      _pos.y += Math.sin(elapsed * 2.4 + i) * 0.25;
      f.group.position.copy(_pos);

      _nextPos.copy(_pos).add(_tangent);
      _lookTarget.copy(_nextPos);
      f.group.lookAt(_lookTarget);
    }
  };

  updateVisibility();
  syncPositions(0, 0);

  return {
    update: (delta: number, elapsed: number) => {
      syncPositions(delta, elapsed);
    },
    setEnabled: (next: boolean) => {
      enabled = next;
      trafficGroup.visible = next;
      updateVisibility();
    },
    setSpeedMultiplier: (mult: number) => {
      speedMultiplier = mult;
    },
    setActiveFraction: (fraction: number) => {
      activeFraction = THREE.MathUtils.clamp(fraction, 0.25, 1);
      updateVisibility();
    },
    getActiveCount: () => {
      if (!enabled) return 0;
      const groundCap = Math.max(8, Math.round(groundVehicles.length * activeFraction));
      const flyCap = Math.max(4, Math.round(flyingVehicles.length * activeFraction));
      return groundCap + flyCap;
    },
    dispose: () => {
      scene.remove(trafficGroup);
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
