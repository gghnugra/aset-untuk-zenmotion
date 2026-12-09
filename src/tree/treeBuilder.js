import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createBarkTextures } from './barkTexture.js';
import { createLeafClusterTexture } from './leafTexture.js';

function createSeededRandom(seed = 1337) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Builds a tapered organic tube geometry along a 3D curve.
 */
function buildTaperedBranchGeometry(curve, radiusStart, radiusEnd, tubularSegments, radialSegments, barkTwist = 0.0) {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  const vertex = new THREE.Vector3();
  const normal = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const point = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];

    // Smooth taper with slight buttress flare near t=0 if radiusStart is large
    const rBase = THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(t, 0.85));

    for (let j = 0; j <= radialSegments; j++) {
      const v = j / radialSegments;
      const theta = v * Math.PI * 2 + t * barkTwist;
      const sin = Math.sin(theta);
      const cos = -Math.cos(theta);

      // Subtle organic fluting along the branch
      const flute = 1.0 + 0.06 * Math.sin(theta * 5.0 + t * 4.0) * (1.0 - t * 0.6);
      const radius = rBase * flute;

      normal.x = cos * N.x + sin * B.x;
      normal.y = cos * N.y + sin * B.y;
      normal.z = cos * N.z + sin * B.z;
      normal.normalize();

      vertex.x = point.x + radius * normal.x;
      vertex.y = point.y + radius * normal.y;
      vertex.z = point.z + radius * normal.z;

      positions.push(vertex.x, vertex.y, vertex.z);
      normals.push(normal.x, normal.y, normal.z);
      uvs.push(v, t * 2.5);
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = (radialSegments + 1) * i + j;
      const b = (radialSegments + 1) * (i + 1) + j;
      const c = (radialSegments + 1) * (i + 1) + (j + 1);
      const d = (radialSegments + 1) * i + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setIndex(indices);
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geom;
}

/**
 * Dome height profile matching the wide umbrella rain-tree silhouette.
 */
function domeHeightAtRadius(r, maxR = 17.5, maxH = 12.6, edgeH = 3.1) {
  const norm = Math.min(1.0, r / maxR);
  return edgeH + (maxH - edgeH) * Math.pow(1.0 - norm * norm, 0.72);
}

export function createTreeOfLife() {
  const rand = createSeededRandom(202612);
  const group = new THREE.Group();
  const branchGeometries = [];
  const foliagePadCenters = [];

  // 1. Main Trunk (short, sturdy, slightly gnarled)
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.35, 0),
    new THREE.Vector3(0.12, 0.9, -0.06),
    new THREE.Vector3(-0.08, 2.0, 0.08),
    new THREE.Vector3(0.02, 3.05, 0.0),
  ]);
  branchGeometries.push(buildTaperedBranchGeometry(trunkCurve, 1.55, 0.92, 18, 16, 0.6));

  // 2. Buttress Roots gripping the earth
  const rootCount = 9;
  for (let i = 0; i < rootCount; i++) {
    const angle = (i / rootCount) * Math.PI * 2 + (rand() - 0.5) * 0.28;
    const len = 2.6 + rand() * 1.4;
    const dirX = Math.cos(angle);
    const dirZ = Math.sin(angle);
    const perpX = -dirZ;
    const perpZ = dirX;
    const bend = (rand() - 0.5) * 0.65;

    const rootCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(dirX * 0.65, 1.35 + rand() * 0.35, dirZ * 0.65),
      new THREE.Vector3(dirX * (len * 0.42) + perpX * bend * 0.5, 0.42, dirZ * (len * 0.42) + perpZ * bend * 0.5),
      new THREE.Vector3(dirX * (len * 0.8) + perpX * bend, 0.06, dirZ * (len * 0.8) + perpZ * bend),
      new THREE.Vector3(dirX * (len * 1.15) + perpX * bend * 1.1, -0.32, dirZ * (len * 1.15) + perpZ * bend * 1.1),
    ]);
    branchGeometries.push(buildTaperedBranchGeometry(rootCurve, 0.52 + rand() * 0.16, 0.07, 12, 9));
  }

  // 3. Primary, Secondary & Tertiary Branches forming the wide dome
  const primaryCount = 10;
  for (let i = 0; i < primaryCount; i++) {
    const baseAngle = (i / primaryCount) * Math.PI * 2 + (rand() - 0.5) * 0.18;
    // Alternate between lower wide-reaching limbs and higher crown-supporting limbs
    const isCrownLimb = i % 3 === 0;
    const startY = isCrownLimb ? 2.85 + rand() * 0.3 : 2.25 + rand() * 0.45;
    const reach = isCrownLimb ? 9.5 + rand() * 3.0 : 13.8 + rand() * 3.2;

    const dirX = Math.cos(baseAngle);
    const dirZ = Math.sin(baseAngle);
    const perpX = -dirZ;
    const perpZ = dirX;

    const midR = reach * 0.48;
    const endR = reach;
    const midY = isCrownLimb
      ? domeHeightAtRadius(midR) * 0.68
      : startY + 1.1 + rand() * 0.6;
    const endY = domeHeightAtRadius(endR) - (isCrownLimb ? 0.5 : 0.75);

    const sway = (rand() - 0.5) * 1.6;
    const p0 = new THREE.Vector3(dirX * 0.35, startY, dirZ * 0.35);
    const p1 = new THREE.Vector3(dirX * (reach * 0.25) + perpX * sway * 0.3, (startY + midY) * 0.52, dirZ * (reach * 0.25) + perpZ * sway * 0.3);
    const p2 = new THREE.Vector3(dirX * midR + perpX * sway * 0.7, midY, dirZ * midR + perpZ * sway * 0.7);
    const p3 = new THREE.Vector3(dirX * endR + perpX * sway, endY, dirZ * endR + perpZ * sway);

    const primaryCurve = new THREE.CatmullRomCurve3([p0, p1, p2, p3]);
    const pRadiusStart = isCrownLimb ? 0.52 : 0.58;
    branchGeometries.push(buildTaperedBranchGeometry(primaryCurve, pRadiusStart, 0.14, 16, 10));

    // Tip foliage pad
    foliagePadCenters.push({
      pos: p3.clone().add(new THREE.Vector3(0, 0.45, 0)),
      radius: 2.6 + rand() * 0.6,
    });
    // Mid-limb upper foliage pad to keep outer dome continuous
    foliagePadCenters.push({
      pos: primaryCurve.getPointAt(0.75).add(new THREE.Vector3(0, 0.85, 0)),
      radius: 2.3 + rand() * 0.5,
    });

    // Secondary branches along primary limb
    const secCount = 5;
    for (let s = 0; s < secCount; s++) {
      const t = 0.3 + (s / (secCount - 1)) * 0.62;
      const origin = primaryCurve.getPointAt(t);
      const sideSign = s % 2 === 0 ? 1 : -1;
      const secAngle = baseAngle + sideSign * (0.42 + rand() * 0.48);
      const secReach = 3.2 + (1.0 - t * 0.4) * 3.0 + rand() * 1.2;

      const sDirX = Math.cos(secAngle);
      const sDirZ = Math.sin(secAngle);
      const sEndX = origin.x + sDirX * secReach;
      const sEndZ = origin.z + sDirZ * secReach;
      const sEndR = Math.hypot(sEndX, sEndZ);
      const sEndY = Math.max(origin.y + 0.5, domeHeightAtRadius(sEndR) - 0.45);

      const sMid = new THREE.Vector3(
        (origin.x + sEndX) * 0.5,
        (origin.y + sEndY) * 0.5 - 0.15 + rand() * 0.3,
        (origin.z + sEndZ) * 0.5
      );
      const sEnd = new THREE.Vector3(sEndX, sEndY, sEndZ);

      const secCurve = new THREE.CatmullRomCurve3([origin, sMid, sEnd]);
      const secRadius = THREE.MathUtils.lerp(pRadiusStart * 0.65, 0.18, t);
      branchGeometries.push(buildTaperedBranchGeometry(secCurve, secRadius, 0.06, 10, 7));

      foliagePadCenters.push({
        pos: sEnd.clone().add(new THREE.Vector3(0, 0.45, 0)),
        radius: 2.1 + rand() * 0.7,
      });

      // Tertiary twigs fanning upward to fill the dome smoothly
      const tertCount = 3;
      for (let k = 0; k < tertCount; k++) {
        const kt = 0.45 + (k / (tertCount - 1)) * 0.5;
        const tOrig = secCurve.getPointAt(kt);
        const tAngle = secAngle + (k - 1) * 0.55 + (rand() - 0.5) * 0.3;
        const tReach = 1.6 + rand() * 1.5;
        const tEndX = tOrig.x + Math.cos(tAngle) * tReach;
        const tEndZ = tOrig.z + Math.sin(tAngle) * tReach;
        const tEndR = Math.hypot(tEndX, tEndZ);
        const tEndY = Math.max(tOrig.y + 0.6, domeHeightAtRadius(tEndR) - 0.15);

        const tEnd = new THREE.Vector3(tEndX, tEndY, tEndZ);
        const tMid = new THREE.Vector3(
          (tOrig.x + tEndX) * 0.5,
          (tOrig.y + tEndY) * 0.5 + 0.2,
          (tOrig.z + tEndZ) * 0.5
        );
        const tertCurve = new THREE.CatmullRomCurve3([tOrig, tMid, tEnd]);
        branchGeometries.push(buildTaperedBranchGeometry(tertCurve, secRadius * 0.45, 0.025, 6, 5));

        foliagePadCenters.push({
          pos: tEnd.clone().add(new THREE.Vector3(0, 0.35, 0)),
          radius: 1.85 + rand() * 0.65,
        });
      }
    }
  }

  // 4. Inner crown branches to ensure the top center of the dome is lush and full
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + 0.3;
    const rEnd = 2.6 + rand() * 2.5;
    const p0 = new THREE.Vector3(Math.cos(ang) * 0.2, 2.9, Math.sin(ang) * 0.2);
    const p1 = new THREE.Vector3(Math.cos(ang) * (rEnd * 0.55), 7.2 + rand() * 0.8, Math.sin(ang) * (rEnd * 0.55));
    const p2 = new THREE.Vector3(Math.cos(ang) * rEnd, domeHeightAtRadius(rEnd) - 0.4, Math.sin(ang) * rEnd);
    const crownCurve = new THREE.CatmullRomCurve3([p0, p1, p2]);
    branchGeometries.push(buildTaperedBranchGeometry(crownCurve, 0.36, 0.08, 12, 8));

    foliagePadCenters.push({ pos: p2.clone().add(new THREE.Vector3(0, 0.4, 0)), radius: 2.5 });
    foliagePadCenters.push({ pos: p1.clone().add(new THREE.Vector3(0, 1.2, 0)), radius: 2.2 });
  }

  // Merge all woody geometry into one efficient mesh
  const mergedWood = mergeGeometries(branchGeometries, false);
  const barkTextures = createBarkTextures(512);
  const barkMaterial = new THREE.MeshStandardMaterial({
    map: barkTextures.map,
    normalMap: barkTextures.normalMap,
    normalScale: new THREE.Vector2(1.3, 1.3),
    roughnessMap: barkTextures.roughnessMap,
    roughness: 0.92,
    metalness: 0.02,
  });

  const trunkMesh = new THREE.Mesh(mergedWood, barkMaterial);
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  group.add(trunkMesh);

  // 5. Build Instanced Foliage Pads with realistic crossed-card clusters & custom wind shader
  const leafTexture = createLeafClusterTexture(512);

  // A crossed-plane cluster geometry (2 intersecting angled planes) gives rich 3D volume from every angle
  const planeA = new THREE.PlaneGeometry(1.28, 1.28);
  const planeB = new THREE.PlaneGeometry(1.28, 1.28);
  planeB.rotateY(Math.PI * 0.48);
  planeB.rotateX(0.28);
  const leafUnitGeom = mergeGeometries([planeA, planeB], false);

  const cardsPerPad = 32;
  const totalInstances = foliagePadCenters.length * cardsPerPad;

  const windUniforms = {
    uTime: { value: 0 },
    uWindStrength: { value: 1.0 },
  };

  const leafMaterial = new THREE.MeshStandardMaterial({
    map: leafTexture,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    roughness: 0.68,
    metalness: 0.0,
  });

  // Inject organic multi-frequency wind sway + subtle sunlit translucency
  leafMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windUniforms.uTime;
    shader.uniforms.uWindStrength = windUniforms.uWindStrength;

    shader.vertexShader =
      `
      uniform float uTime;
      uniform float uWindStrength;
      varying float vSunHeight;
      ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vec4 worldBase = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vSunHeight = clamp((worldBase.y - 2.5) / 11.0, 0.0, 1.0);

        float phase = worldBase.x * 0.35 + worldBase.z * 0.28 + worldBase.y * 0.2;
        float gust = sin(uTime * 1.15 + phase) * 0.65 + sin(uTime * 2.4 + phase * 1.7) * 0.35;
        float flutter = sin(uTime * 4.5 + position.x * 3.0 + phase * 2.3) * 0.07;

        float tipWeight = clamp(position.y + 0.6, 0.0, 1.4);
        transformed.x += (gust * 0.16 + flutter) * uWindStrength * tipWeight;
        transformed.z += (cos(uTime * 1.05 + phase) * 0.12 + flutter * 0.7) * uWindStrength * tipWeight;
        transformed.y += sin(uTime * 1.8 + phase) * 0.04 * uWindStrength * tipWeight;
        `
      );

    shader.fragmentShader =
      `
      varying float vSunHeight;
      ` +
      shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `
        // Subtle anime backlit leaf translucency on upper/outer canopy
        gl_FragColor.rgb += vec3(0.06, 0.11, 0.02) * vSunHeight;
        #include <dithering_fragment>
        `
      );
  };

  const foliageMesh = new THREE.InstancedMesh(leafUnitGeom, leafMaterial, totalInstances);
  foliageMesh.castShadow = true;
  foliageMesh.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let instanceIdx = 0;

  for (const pad of foliagePadCenters) {
    for (let c = 0; c < cardsPerPad; c++) {
      // Distribute within a flattened dome pad
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(1 - rand() * 0.85); // upper hemisphere bias
      const dist = Math.pow(rand(), 0.55) * pad.radius;

      const ox = Math.sin(phi) * Math.cos(theta) * dist;
      const oy = Math.cos(phi) * dist * 0.52;
      const oz = Math.sin(phi) * Math.sin(theta) * dist;

      dummy.position.set(pad.pos.x + ox, pad.pos.y + oy, pad.pos.z + oz);
      dummy.rotation.set(
        (rand() - 0.5) * 1.1,
        rand() * Math.PI * 2,
        (rand() - 0.5) * 1.1
      );
      const scale = 0.82 + rand() * 0.68;
      dummy.scale.set(scale, scale * (0.85 + rand() * 0.25), scale);
      dummy.updateMatrix();
      foliageMesh.setMatrixAt(instanceIdx, dummy.matrix);

      // Rich natural gradient: sunlit chartreuse on top, deep forest green underneath
      const padHeightFactor = THREE.MathUtils.clamp((oy / (pad.radius * 0.52) + 0.2) / 1.2, 0, 1);
      const domeHeightFactor = THREE.MathUtils.clamp((dummy.position.y - 2.5) / 10.5, 0, 1);
      const sunMix = padHeightFactor * 0.68 + domeHeightFactor * 0.32;

      const hue = THREE.MathUtils.lerp(0.28, 0.22, sunMix) + (rand() - 0.5) * 0.025;
      const sat = THREE.MathUtils.lerp(0.55, 0.72, sunMix);
      const light = THREE.MathUtils.lerp(0.22, 0.52, sunMix) + (rand() - 0.5) * 0.05;
      color.setHSL(hue, sat, light);

      foliageMesh.setColorAt(instanceIdx, color);
      instanceIdx++;
    }
  }

  foliageMesh.instanceMatrix.needsUpdate = true;
  if (foliageMesh.instanceColor) foliageMesh.instanceColor.needsUpdate = true;
  group.add(foliageMesh);

  return {
    group,
    windUniforms,
    foliageCount: totalInstances,
  };
}
