import * as THREE from 'three';
import { ProceduralTextureSet } from './textures';
import { LandmarkInfo } from './types';

export interface CityDynamicHandles {
  holoRings: THREE.Mesh[];
  emissiveMaterials: Array<{
    material: THREE.MeshStandardMaterial;
    nightIntensity: number;
    dayIntensity: number;
  }>;
  billboardMaterials: THREE.MeshStandardMaterial[];
  beaconMaterials: THREE.MeshStandardMaterial[];
  windowMaterials: THREE.MeshStandardMaterial[];
  streetLampMaterial: THREE.MeshStandardMaterial;
  landmarkHitTargets: THREE.Object3D[];
  landmarks: Record<string, LandmarkInfo>;
  disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
  };
}

function createSeededRandom(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildCyberCity(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean
): CityDynamicHandles {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const holoRings: THREE.Mesh[] = [];
  const emissiveMaterials: CityDynamicHandles['emissiveMaterials'] = [];
  const billboardMaterials: THREE.MeshStandardMaterial[] = [];
  const beaconMaterials: THREE.MeshStandardMaterial[] = [];
  const windowMaterials: THREE.MeshStandardMaterial[] = [];
  const landmarkHitTargets: THREE.Object3D[] = [];
  const landmarks: Record<string, LandmarkInfo> = {};

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const cityRoot = new THREE.Group();
  cityRoot.name = 'CyberCityRoot';
  scene.add(cityRoot);

  // 1. Coastal Cyber Bay Water & City Foundation Island (zero boxed void)
  const waterGeo = trackGeo(new THREE.PlaneGeometry(1400, 1400));
  const waterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x06101e,
      roughness: 0.14,
      metalness: 0.78,
      envMapIntensity: 1.3,
    })
  );
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.y = -0.8;
  waterMesh.receiveShadow = !isSoftwareGl;
  cityRoot.add(waterMesh);

  // Island platform
  const islandGeo = trackGeo(new THREE.BoxGeometry(212, 1.0, 212));
  const islandMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x111726,
      roughness: 0.82,
      metalness: 0.18,
    })
  );
  const islandMesh = new THREE.Mesh(islandGeo, islandMat);
  islandMesh.position.y = -0.5;
  islandMesh.receiveShadow = !isSoftwareGl;
  cityRoot.add(islandMesh);

  // Glowing coastal seawall rim
  const seawallEdgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 1.4,
      roughness: 0.25,
      metalness: 0.7,
    })
  );
  emissiveMaterials.push({
    material: seawallEdgeMat,
    nightIntensity: 1.4,
    dayIntensity: 0.2,
  });

  const rimGeoNS = trackGeo(new THREE.BoxGeometry(212.4, 0.28, 0.4));
  const rimGeoEW = trackGeo(new THREE.BoxGeometry(0.4, 0.28, 212.4));
  [
    [0, -0.02, -106.1, rimGeoNS],
    [0, -0.02, 106.1, rimGeoNS],
    [-106.1, -0.02, 0, rimGeoEW],
    [106.1, -0.02, 0, rimGeoEW],
  ].forEach(([x, y, z, geo]) => {
    const rim = new THREE.Mesh(geo as THREE.BufferGeometry, seawallEdgeMat);
    rim.position.set(x as number, y as number, z as number);
    cityRoot.add(rim);
  });

  // 2. Road Grid (y = 0.025) and Elevated Sidewalk Blocks (y = 0.06)
  const roadMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.roadMap,
      roughnessMap: textures.roadRoughnessMap,
      roughness: 0.65,
      metalness: 0.25,
      envMapIntensity: 1.15,
    })
  );

  // Roads at -48, -16, +16, +48 in both X and Z
  const avenueCoords = [-48, -16, 16, 48];
  const roadWidth = 9.5;
  const roadLen = 204;

  const roadStripZGeo = trackGeo(new THREE.PlaneGeometry(roadWidth, roadLen));
  const roadMatZ = roadMat.clone();
  trackMat(roadMatZ);
  roadMatZ.map = textures.roadMap.clone();
  roadMatZ.map.needsUpdate = true;
  roadMatZ.map.repeat.set(1, 18);
  roadMatZ.roughnessMap = textures.roadRoughnessMap.clone();
  roadMatZ.roughnessMap.needsUpdate = true;
  roadMatZ.roughnessMap.repeat.set(1, 18);

  avenueCoords.forEach((coord) => {
    const rz = new THREE.Mesh(roadStripZGeo, roadMatZ);
    rz.rotation.x = -Math.PI / 2;
    rz.position.set(coord, 0.025, 0);
    rz.receiveShadow = !isSoftwareGl;
    cityRoot.add(rz);

    const rx = new THREE.Mesh(roadStripZGeo, roadMatZ);
    rx.rotation.x = -Math.PI / 2;
    rx.rotation.z = Math.PI / 2;
    rx.position.set(0, 0.03, coord);
    rx.receiveShadow = !isSoftwareGl;
    cityRoot.add(rx);
  });

  // City blocks (sidewalk pads offset cleanly above road)
  const blockCenters = [-68, -32, 0, 32, 68];
  const sidewalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x192234,
      roughness: 0.78,
      metalness: 0.14,
    })
  );

  blockCenters.forEach((bx) => {
    blockCenters.forEach((bz) => {
      const spanX = Math.abs(bx) === 68 ? 28 : 21;
      const spanZ = Math.abs(bz) === 68 ? 28 : 21;
      const padGeo = trackGeo(new THREE.BoxGeometry(spanX, 0.12, spanZ));
      const pad = new THREE.Mesh(padGeo, sidewalkMat);
      pad.position.set(bx, 0.06, bz);
      pad.receiveShadow = !isSoftwareGl;
      cityRoot.add(pad);
    });
  });

  // 3. Shared Architectural Materials (varied roughness & metalness)
  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1a2438,
      roughness: 0.34,
      metalness: 0.82,
    })
  );
  const brushedTitaniumMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.26,
      metalness: 0.88,
    })
  );
  const concreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x263147,
      roughness: 0.86,
      metalness: 0.08,
    })
  );
  const glassFacadeMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0f2542,
      roughness: 0.1,
      metalness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.5,
    })
  );

  // Facade window materials (clonable per building for varied emissive)
  const facadeMats = textures.facadeMaps.map((fset, idx) => {
    const m = trackMat(
      new THREE.MeshStandardMaterial({
        map: fset.map,
        emissiveMap: fset.emissiveMap,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 1.65,
        roughnessMap: fset.roughnessMap,
        roughness: 0.55,
        metalness: 0.45,
        envMapIntensity: 1.25,
      })
    );
    windowMaterials.push(m);
    emissiveMaterials.push({
      material: m,
      nightIntensity: idx === 0 ? 1.85 : 1.55,
      dayIntensity: 0.14,
    });
    return m;
  });

  const makeNeonMat = (hex: number, nightPower = 2.6, dayPower = 0.35) => {
    const m = trackMat(
      new THREE.MeshStandardMaterial({
        color: hex,
        emissive: new THREE.Color(hex),
        emissiveIntensity: nightPower,
        roughness: 0.2,
        metalness: 0.3,
      })
    );
    emissiveMaterials.push({
      material: m,
      nightIntensity: nightPower,
      dayIntensity: dayPower,
    });
    return m;
  };

  const cyanNeonMat = makeNeonMat(0x22d3ee, 2.7, 0.35);
  const magentaNeonMat = makeNeonMat(0xf43f5e, 2.5, 0.35);
  const amberNeonMat = makeNeonMat(0xf59e0b, 2.4, 0.3);
  const violetNeonMat = makeNeonMat(0xa855f7, 2.4, 0.3);
  const beaconMat = makeNeonMat(0xef4444, 3.2, 0.5);
  beaconMaterials.push(beaconMat);

  const registerLandmark = (
    group: THREE.Object3D,
    info: LandmarkInfo
  ) => {
    landmarks[info.id] = info;
    group.userData.landmarkId = info.id;
    group.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.userData.landmarkId = info.id;
        landmarkHitTargets.push(child);
      }
    });
  };

  // 4. HERO LANDMARK 1: Nexus Bosh Minorasi (Markaziy Tuman at 0, 0) - 9-Part Composite
  {
    const nexus = new THREE.Group();
    nexus.position.set(0, 0.12, 0);

    // Part 1: Octagonal Podium Plaza
    const podiumGeo = trackGeo(new THREE.CylinderGeometry(8.8, 9.8, 3.6, 8));
    const podium = new THREE.Mesh(podiumGeo, concreteMat);
    podium.position.y = 1.8;
    podium.castShadow = !isSoftwareGl;
    podium.receiveShadow = !isSoftwareGl;
    nexus.add(podium);

    // Part 2: Glowing Podium Collar
    const collarGeo = trackGeo(new THREE.CylinderGeometry(8.9, 8.9, 0.45, 8));
    const collar = new THREE.Mesh(collarGeo, cyanNeonMat);
    collar.position.y = 3.7;
    nexus.add(collar);

    // Part 3: Main Glass & Window Shaft
    const lowerShaftGeo = trackGeo(new THREE.BoxGeometry(10.4, 28, 10.4));
    const lowerShaft = new THREE.Mesh(lowerShaftGeo, facadeMats[0]);
    lowerShaft.position.y = 17.6;
    lowerShaft.castShadow = !isSoftwareGl;
    lowerShaft.receiveShadow = !isSoftwareGl;
    nexus.add(lowerShaft);

    // Part 4: Upper Setback Tapered Core
    const upperShaftGeo = trackGeo(new THREE.CylinderGeometry(4.4, 6.2, 22, 8));
    const upperShaft = new THREE.Mesh(upperShaftGeo, glassFacadeMat);
    upperShaft.position.y = 42.5;
    upperShaft.castShadow = !isSoftwareGl;
    nexus.add(upperShaft);

    // Part 5: 4 Vertical Neon Structural Ribs
    const ribGeo = trackGeo(new THREE.BoxGeometry(0.55, 36, 0.55));
    [
      [5.3, 21.6, 5.3],
      [-5.3, 21.6, 5.3],
      [5.3, 21.6, -5.3],
      [-5.3, 21.6, -5.3],
    ].forEach(([rx, ry, rz]) => {
      const rib = new THREE.Mesh(ribGeo, cyanNeonMat);
      rib.position.set(rx, ry, rz);
      nexus.add(rib);
    });

    // Part 6: Observation Crown Deck
    const crownGeo = trackGeo(new THREE.CylinderGeometry(6.4, 4.8, 2.4, 8));
    const crown = new THREE.Mesh(crownGeo, brushedTitaniumMat);
    crown.position.y = 54.4;
    nexus.add(crown);

    // Part 7 & 8: Twin Orbital Holographic Energy Rings
    const ringGeo1 = trackGeo(new THREE.TorusGeometry(8.4, 0.24, 12, 48));
    const ring1 = new THREE.Mesh(ringGeo1, cyanNeonMat);
    ring1.position.y = 46;
    ring1.rotation.x = Math.PI * 0.42;
    nexus.add(ring1);
    holoRings.push(ring1);

    const ringGeo2 = trackGeo(new THREE.TorusGeometry(6.8, 0.18, 12, 48));
    const ring2 = new THREE.Mesh(ringGeo2, magentaNeonMat);
    ring2.position.y = 50;
    ring2.rotation.x = -Math.PI * 0.36;
    nexus.add(ring2);
    holoRings.push(ring2);

    // Part 9: Twin Spires + Aviation Beacon
    const spireGeo = trackGeo(new THREE.CylinderGeometry(0.12, 0.55, 14, 8));
    const spire1 = new THREE.Mesh(spireGeo, brushedTitaniumMat);
    spire1.position.set(1.6, 62, 0);
    nexus.add(spire1);

    const spire2 = new THREE.Mesh(spireGeo, brushedTitaniumMat);
    spire2.position.set(-1.6, 60.5, 0);
    nexus.add(spire2);

    const beaconGeo = trackGeo(new THREE.SphereGeometry(0.45, 12, 12));
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.set(1.6, 69.2, 0);
    nexus.add(beacon);

    cityRoot.add(nexus);
    registerLandmark(nexus, {
      id: 'nexus-spire',
      name: 'Nexus Bosh Minorasi',
      district: 'center',
      heightMeters: 420,
      category: 'Kvant Energiya va Moliya Markazi',
      description: 'Shaharning asosiy baland minorasi: qo‘sh gologramma halqalar va yuqori kuzatuv maydonchasi.',
      focusPos: [26, 36, 34],
      focusTarget: [0, 26, 0],
    });
  }

  // 5. Composite Skyscraper Generator (4-7 parts per tower)
  const helipadMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.helipadMap,
      roughness: 0.65,
      metalness: 0.2,
    })
  );

  const neonPalette = [cyanNeonMat, magentaNeonMat, amberNeonMat, violetNeonMat];

  const createSkyscraper = (
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    facadeIdx: number,
    neonIdx: number,
    hasHelipad: boolean,
    hasBillboard: boolean,
    billboardIdx: number
  ) => {
    const g = new THREE.Group();
    g.position.set(x, 0.12, z);

    const neonMat = neonPalette[neonIdx % neonPalette.length];
    const facadeMat = facadeMats[facadeIdx % facadeMats.length];

    // Part 1: Podium Lobby
    const baseH = Math.min(4.2, h * 0.16);
    const baseMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w * 1.08, baseH, d * 1.08)),
      darkMetalMat
    );
    baseMesh.position.y = baseH / 2;
    baseMesh.castShadow = !isSoftwareGl;
    baseMesh.receiveShadow = !isSoftwareGl;
    g.add(baseMesh);

    // Part 2: Main Window Tower
    const mainH = h * 0.68;
    const mainMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w, mainH, d)),
      facadeMat
    );
    mainMesh.position.y = baseH + mainH / 2;
    mainMesh.castShadow = !isSoftwareGl;
    mainMesh.receiveShadow = !isSoftwareGl;
    g.add(mainMesh);

    // Part 3: Setback Upper Penthouse Tier
    const topH = h * 0.18;
    const topW = w * 0.72;
    const topD = d * 0.72;
    const topMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(topW, topH, topD)),
      glassFacadeMat
    );
    topMesh.position.y = baseH + mainH + topH / 2;
    topMesh.castShadow = !isSoftwareGl;
    g.add(topMesh);

    // Part 4: Illuminated Roof Crown Frame
    const crownBand = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w * 1.02, 0.45, d * 1.02)),
      neonMat
    );
    crownBand.position.y = baseH + mainH + 0.15;
    g.add(crownBand);

    // Part 5: Vertical Neon Light Blade on Front Edge
    const blade = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.28, mainH * 0.9, 0.28)),
      neonMat
    );
    blade.position.set(w * 0.5 + 0.08, baseH + mainH * 0.5, d * 0.5 + 0.08);
    g.add(blade);

    // Part 6: Rooftop Helipad or Antenna Spire
    const roofY = baseH + mainH + topH;
    if (hasHelipad) {
      const pad = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(Math.min(topW, topD) * 0.44, Math.min(topW, topD) * 0.44, 0.25, 24)),
        helipadMat
      );
      pad.position.y = roofY + 0.125;
      g.add(pad);
    } else {
      const mast = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.08, 0.24, 5.2, 8)),
        brushedTitaniumMat
      );
      mast.position.set(topW * 0.22, roofY + 2.6, 0);
      g.add(mast);

      const tip = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.24, 8, 8)),
        beaconMat
      );
      tip.position.set(topW * 0.22, roofY + 5.3, 0);
      g.add(tip);
    }

    // Optional Part 7: Holographic Facade Billboard
    if (hasBillboard) {
      const bMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: textures.billboardMaps[billboardIdx % textures.billboardMaps.length],
          emissiveMap: textures.billboardMaps[billboardIdx % textures.billboardMaps.length],
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 1.5,
          roughness: 0.25,
          metalness: 0.1,
        })
      );
      billboardMaterials.push(bMat);
      emissiveMaterials.push({
        material: bMat,
        nightIntensity: 1.5,
        dayIntensity: 0.35,
      });

      const boardW = Math.min(w * 0.95, 7.6);
      const boardH = boardW * 0.5;
      const board = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(boardW, boardH, 0.25)),
        bMat
      );
      board.position.set(0, baseH + mainH * 0.42, d * 0.5 + 0.25);
      g.add(board);
    }

    cityRoot.add(g);
    return g;
  };

  // Populate city blocks systematically around the 5 districts
  const rand = createSeededRandom(2099);

  // District 1: Markaziy Tuman surrounding towers (center blocks near 0,0)
  const centerOffsets: Array<[number, number, number, number, number]> = [
    [32, 0, 12, 12, 42],
    [-32, 0, 11, 11, 38],
    [0, 32, 12, 11, 44],
    [0, -32, 11, 12, 36],
    [32, 32, 10, 10, 34],
    [32, -32, 11, 10, 31],
  ];
  centerOffsets.forEach(([bx, bz, w, d, h], i) => {
    const tower = createSkyscraper(
      bx,
      bz,
      w,
      d,
      h,
      i % 4,
      i % 4,
      i % 2 === 0,
      i % 2 === 1,
      i
    );
    if (i === 0) {
      // Add elevated skybridge connecting (32,0) towards central plaza edge
      registerLandmark(tower, {
        id: 'quantum-tower',
        name: 'Kvant Moliya Minorasi',
        district: 'center',
        heightMeters: 280,
        category: 'Markaziy Tuman · Biznes',
        description: 'Gelioport va yuqori qavatli gologramma fasad bilan jihozlangan biznes minorasi.',
        focusPos: [52, 28, 24],
        focusTarget: [32, 18, 0],
      });
    }
  });

  // District 2: Neon Ko‘cha (West / South-West blocks around x = -32, z = 32 & -32, -16..+68)
  const neonPositions: Array<[number, number, number, number, number]> = [
    [-32, 32, 12, 12, 26],
    [-68, 32, 14, 12, 30],
    [-68, 0, 13, 13, 35],
    [-32, 68, 12, 14, 24],
    [-68, 68, 14, 14, 29],
    [0, 68, 12, 12, 27],
    [32, 68, 13, 12, 33],
    [68, 68, 15, 14, 28],
    [68, 32, 14, 13, 31],
    [68, 0, 14, 12, 26],
  ];
  neonPositions.forEach(([bx, bz, w, d, h], i) => {
    const tower = createSkyscraper(
      bx,
      bz,
      w,
      d,
      h,
      (i + 1) % 4,
      (i + 1) % 4,
      false,
      true,
      i + 1
    );
    if (i === 0) {
      registerLandmark(tower, {
        id: 'neon-arcade',
        name: 'Neon Savdo Galereyasi',
        district: 'neon',
        heightMeters: 185,
        category: 'Neon Ko‘cha · Savdo va Media',
        description: '24/7 raqamli gologramma ekranlar va neon ko‘priklar bilan bezatilgan savdo markazi.',
        focusPos: [-12, 16, 52],
        focusTarget: [-32, 12, 32],
      });
    }
  });

  // Neon Street Overhead Arches along x = -16 and z = 16 (Neon Ko‘cha corridor)
  const archGeo = trackGeo(new THREE.TorusGeometry(5.6, 0.22, 10, 28, Math.PI));
  [-8, 10, 28, 46].forEach((zPos, i) => {
    const arch = new THREE.Mesh(archGeo, i % 2 === 0 ? cyanNeonMat : magentaNeonMat);
    arch.position.set(-16, 0.1, zPos);
    arch.rotation.y = Math.PI / 2;
    cityRoot.add(arch);
  });

  // District 3: Sanoat Sektor (North-East around x = 68, z = -32 & -68, and x = 32, z = -68)
  {
    const industrialGroup = new THREE.Group();
    industrialGroup.position.set(68, 0.12, -32);

    // Part 1: Foundation Platform
    const pad = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(24, 1.2, 24)),
      concreteMat
    );
    pad.position.y = 0.6;
    pad.receiveShadow = !isSoftwareGl;
    industrialGroup.add(pad);

    // Part 2 & 3: Twin Hyperbolic Cooling Towers via LatheGeometry
    const lathePts = [
      new THREE.Vector2(4.2, 0),
      new THREE.Vector2(3.6, 4.5),
      new THREE.Vector2(2.6, 10.5),
      new THREE.Vector2(2.8, 15.0),
      new THREE.Vector2(3.3, 19.0),
    ];
    const coolingGeo = trackGeo(new THREE.LatheGeometry(lathePts, 24));
    [
      [-5.5, 1.2, -4.5],
      [5.5, 1.2, 4.5],
    ].forEach(([cx, cy, cz]) => {
      const tower = new THREE.Mesh(coolingGeo, brushedTitaniumMat);
      tower.position.set(cx, cy, cz);
      tower.castShadow = !isSoftwareGl;
      industrialGroup.add(tower);

      const glowRing = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(3.35, 0.22, 10, 28)),
        cyanNeonMat
      );
      glowRing.rotation.x = Math.PI / 2;
      glowRing.position.set(cx, cy + 18.8, cz);
      industrialGroup.add(glowRing);
    });

    // Part 4 & 5: Hexagonal Fusion Core Dome + Energy Column
    const dome = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(5.2, 6, 8, 0, Math.PI * 2, 0, Math.PI * 0.55)),
      darkMetalMat
    );
    dome.position.set(5.2, 1.2, -5.2);
    industrialGroup.add(dome);

    const coreBeam = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.1, 1.1, 22, 12)),
      amberNeonMat
    );
    coreBeam.position.set(-5.2, 12.2, 5.2);
    industrialGroup.add(coreBeam);

    // Part 6: Overhead Gantry Bridge
    const gantry = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(18, 1.1, 1.6)),
      darkMetalMat
    );
    gantry.position.set(0, 11.5, 0);
    gantry.rotation.y = Math.PI / 4;
    industrialGroup.add(gantry);

    cityRoot.add(industrialGroup);
    registerLandmark(industrialGroup, {
      id: 'fusion-plant',
      name: 'Termoyadro Energiya Markazi',
      district: 'industrial',
      heightMeters: 145,
      category: 'Sanoat Sektor · Energiya',
      description: 'Shaharni toza kvant energiyasi bilan ta’minlovchi ikki minorali termoyadro stansiyasi.',
      focusPos: [92, 26, -12],
      focusTarget: [68, 10, -32],
    });
  }

  // Additional industrial/peripheral towers in NE & NW
  createSkyscraper(68, -68, 14, 14, 24, 1, 2, true, false, 0);
  createSkyscraper(32, -68, 12, 13, 28, 2, 0, false, true, 1);
  createSkyscraper(0, -68, 14, 12, 32, 0, 3, true, true, 3);
  createSkyscraper(-32, -68, 12, 12, 26, 3, 1, false, false, 0);
  createSkyscraper(-68, -68, 14, 14, 30, 1, 0, true, true, 2);
  createSkyscraper(-68, -32, 13, 13, 27, 2, 2, false, true, 0);
  createSkyscraper(-32, -32, 11, 11, 31, 0, 1, false, false, 0);

  // 6. District 4: Osmon Yo‘li (Elevated Curved Skyway Viaduct using TubeGeometry)
  {
    const skywayGroup = new THREE.Group();
    const skyCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-82, 13.5, -16),
        new THREE.Vector3(-48, 15.0, -48),
        new THREE.Vector3(-16, 16.5, -16),
        new THREE.Vector3(16, 14.5, -48),
        new THREE.Vector3(48, 13.5, -16),
        new THREE.Vector3(16, 15.5, 16),
        new THREE.Vector3(-48, 14.0, 16),
      ],
      true
    );

    const viaductGeo = trackGeo(new THREE.TubeGeometry(skyCurve, 120, 1.35, 8, true));
    const viaduct = new THREE.Mesh(viaductGeo, darkMetalMat);
    viaduct.scale.set(1, 0.42, 1);
    viaduct.position.y = 8.4; // keep centered around curve height
    // Note: scaling Y shifts curve Y, so let's not scale mesh; build flat ribbon or unscaled tube + neon rail!
    viaduct.scale.set(1, 1, 1);
    viaduct.position.y = 0;
    skywayGroup.add(viaduct);

    // Glowing guide rail along the viaduct
    const railGeo = trackGeo(new THREE.TubeGeometry(skyCurve, 120, 0.22, 6, true));
    const rail = new THREE.Mesh(railGeo, cyanNeonMat);
    rail.position.y = 1.42;
    skywayGroup.add(rail);

    // Grounded support pylons along curve samples
    for (let i = 0; i < 14; i++) {
      const pt = skyCurve.getPointAt(i / 14);
      const pylonGeo = trackGeo(new THREE.CylinderGeometry(0.6, 0.9, pt.y, 8));
      const pylon = new THREE.Mesh(pylonGeo, concreteMat);
      pylon.position.set(pt.x, pt.y / 2, pt.z);
      skywayGroup.add(pylon);
    }

    // Transit Hub Dome at (-16, 0, -16) intersection plaza edge -> (-32, 0, -32) side pad
    const hub = new THREE.Group();
    hub.position.set(-16, 15.5, -16);
    const hubRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(4.5, 0.45, 10, 28)),
      violetNeonMat
    );
    hubRing.rotation.x = Math.PI / 2;
    hub.add(hubRing);

    const hubCap = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(3.8, 4.2, 1.4, 16)),
      glassFacadeMat
    );
    hub.add(hubCap);
    skywayGroup.add(hub);

    cityRoot.add(skywayGroup);
    registerLandmark(hub, {
      id: 'skyway-hub',
      name: 'Osmon Yo‘li Terminali',
      district: 'skyway',
      heightMeters: 95,
      category: 'Osmon Yo‘li · Havo Transporti',
      description: 'Shaharning barcha tumanlarini bog‘lovchi ko‘p qavatli estakada va avtonom havo tuguni.',
      focusPos: [-42, 28, -42],
      focusTarget: [-16, 15, -16],
    });
  }

  // 7. Instanced Streetlamps along Avenues (> 20 identical objects -> InstancedMesh!)
  const poleCount = 64;
  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.1, 0.14, 5.2, 6));
  const lampHeadGeo = trackGeo(new THREE.BoxGeometry(0.7, 0.18, 0.35));
  const streetLampMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 2.5,
      roughness: 0.2,
    })
  );
  emissiveMaterials.push({
    material: streetLampMaterial,
    nightIntensity: 2.5,
    dayIntensity: 0.15,
  });

  const poleInst = new THREE.InstancedMesh(poleGeo, darkMetalMat, poleCount);
  const headInst = new THREE.InstancedMesh(lampHeadGeo, streetLampMaterial, poleCount);
  const dummy = new THREE.Object3D();
  let pIdx = 0;

  [-42.5, -21.5, 21.5, 42.5].forEach((x) => {
    for (let z = -78; z <= 78; z += 22) {
      if (pIdx >= poleCount) break;
      dummy.position.set(x, 2.6, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(pIdx, dummy.matrix);

      dummy.position.set(x + (x < 0 ? 0.35 : -0.35), 5.15, z);
      dummy.updateMatrix();
      headInst.setMatrixAt(pIdx, dummy.matrix);
      pIdx++;
    }
  });
  poleInst.count = pIdx;
  headInst.count = pIdx;
  poleInst.instanceMatrix.needsUpdate = true;
  headInst.instanceMatrix.needsUpdate = true;
  poleInst.computeBoundingSphere();
  headInst.computeBoundingSphere();
  cityRoot.add(poleInst);
  cityRoot.add(headInst);

  // 8. Distant Horizon Silhouette Skyline (InstancedMesh ring outside island)
  const horizonCount = 72;
  const horizonGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const horizonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0d1526,
      roughness: 0.7,
      metalness: 0.3,
    })
  );
  const horizonInst = new THREE.InstancedMesh(horizonGeo, horizonMat, horizonCount);
  for (let i = 0; i < horizonCount; i++) {
    const angle = (i / horizonCount) * Math.PI * 2 + (rand() - 0.5) * 0.04;
    const radius = 155 + rand() * 55;
    const bw = 10 + rand() * 14;
    const bd = 10 + rand() * 14;
    const bh = 22 + rand() * 52;
    dummy.position.set(Math.cos(angle) * radius, bh / 2 - 0.8, Math.sin(angle) * radius);
    dummy.rotation.set(0, angle, 0);
    dummy.scale.set(bw, bh, bd);
    dummy.updateMatrix();
    horizonInst.setMatrixAt(i, dummy.matrix);
  }
  horizonInst.instanceMatrix.needsUpdate = true;
  horizonInst.computeBoundingSphere();
  cityRoot.add(horizonInst);

  return {
    holoRings,
    emissiveMaterials,
    billboardMaterials,
    beaconMaterials,
    windowMaterials,
    streetLampMaterial,
    landmarkHitTargets,
    landmarks,
    disposables: {
      geometries,
      materials,
    },
  };
}
