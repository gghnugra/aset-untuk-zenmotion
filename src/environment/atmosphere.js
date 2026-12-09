import * as THREE from 'three';

export const MOOD_PRESETS = {
  golden: {
    skyTop: new THREE.Color('#274c77'),
    skyMid: new THREE.Color('#7aa2c4'),
    skyHorizon: new THREE.Color('#f6b77b'),
    sunColor: new THREE.Color('#ffe0a3'),
    sunDir: new THREE.Vector3(0.58, 0.36, -0.73).normalize(),
    sunIntensity: 3.1,
    hemiSky: new THREE.Color('#ffd9a8'),
    hemiGround: new THREE.Color('#2c3e24'),
    hemiIntensity: 1.05,
    fogColor: new THREE.Color('#e2b38c'),
    fogDensity: 0.0068,
    particleColor: new THREE.Color('#ffe68a'),
    rayOpacity: 0.075,
  },
  daylight: {
    skyTop: new THREE.Color('#1d6fd6'),
    skyMid: new THREE.Color('#6db5f5'),
    skyHorizon: new THREE.Color('#dff2ff'),
    sunColor: new THREE.Color('#fff9e8'),
    sunDir: new THREE.Vector3(0.42, 0.72, -0.55).normalize(),
    sunIntensity: 3.4,
    hemiSky: new THREE.Color('#b8e2ff'),
    hemiGround: new THREE.Color('#324d26'),
    hemiIntensity: 1.25,
    fogColor: new THREE.Color('#cbe7fb'),
    fogDensity: 0.0052,
    particleColor: new THREE.Color('#e6ff9e'),
    rayOpacity: 0.05,
  },
  spirit: {
    skyTop: new THREE.Color('#070b1a'),
    skyMid: new THREE.Color('#132445'),
    skyHorizon: new THREE.Color('#2b4f6e'),
    sunColor: new THREE.Color('#9ad8ff'),
    sunDir: new THREE.Vector3(-0.45, 0.45, -0.77).normalize(),
    sunIntensity: 1.55,
    hemiSky: new THREE.Color('#5a8fc2'),
    hemiGround: new THREE.Color('#12241c'),
    hemiIntensity: 0.75,
    fogColor: new THREE.Color('#162b40'),
    fogDensity: 0.0085,
    particleColor: new THREE.Color('#8cffd4'),
    rayOpacity: 0.06,
  },
};

function terrainHeight(x, z) {
  const r = Math.hypot(x, z);
  const mound = Math.exp(-(r * r) / 140) * 0.55;
  const undulation = Math.sin(x * 0.14) * Math.cos(z * 0.14) * 0.28;
  return mound + undulation - 0.35;
}

export function createAtmosphere(scene) {
  const group = new THREE.Group();
  const initial = MOOD_PRESETS.golden;

  // 1. Anime Sky Dome
  const skyUniforms = {
    uTopColor: { value: initial.skyTop.clone() },
    uMidColor: { value: initial.skyMid.clone() },
    uHorizonColor: { value: initial.skyHorizon.clone() },
    uSunDir: { value: initial.sunDir.clone() },
    uSunColor: { value: initial.sunColor.clone() },
    uTime: { value: 0 },
  };

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uTime;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.03;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);

        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        col = mix(col, uTopColor, smoothstep(0.24, 0.88, h));

        // Soft anime clouds
        if (dir.y > 0.02) {
          vec2 cloudUV = dir.xz / (dir.y + 0.18) * 1.15 + vec2(uTime * 0.008, uTime * 0.003);
          float c = fbm(cloudUV);
          float cloudMask = smoothstep(0.52, 0.78, c) * smoothstep(0.02, 0.22, dir.y);
          vec3 cloudCol = mix(uHorizonColor, vec3(1.0), 0.55);
          col = mix(col, cloudCol, cloudMask * 0.45);
        }

        // Sun / Moon glow
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunDot, 10.0) * 0.38;
        col += uSunColor * pow(sunDot, 160.0) * 1.4;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(220, 32, 24), skyMat);
  group.add(skyDome);

  // 2. Undulating Grassy Hillock
  const groundGeom = new THREE.PlaneGeometry(180, 180, 96, 96);
  groundGeom.rotateX(-Math.PI / 2);
  const posAttr = groundGeom.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const cTmp = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = terrainHeight(x, z);
    posAttr.setY(i, y);

    const dist = Math.hypot(x, z);
    const mossMix = Math.exp(-(dist * dist) / 220);
    cTmp.setRGB(
      THREE.MathUtils.lerp(0.16, 0.12, mossMix),
      THREE.MathUtils.lerp(0.32, 0.28, mossMix),
      THREE.MathUtils.lerp(0.11, 0.10, mossMix)
    );
    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }
  groundGeom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  groundGeom.computeVertexNormals();

  const groundMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
  });
  const groundMesh = new THREE.Mesh(groundGeom, groundMat);
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  // 3. Instanced Swaying Grass Blades around the Tree
  const grassCount = 2600;
  const bladeGeom = new THREE.PlaneGeometry(0.12, 0.55, 1, 3);
  bladeGeom.translate(0, 0.275, 0);
  // Taper blade tip
  const gPos = bladeGeom.attributes.position;
  for (let i = 0; i < gPos.count; i++) {
    const y = gPos.getY(i);
    const t = y / 0.55;
    gPos.setX(i, gPos.getX(i) * (1.0 - t * 0.88));
  }
  bladeGeom.computeVertexNormals();

  const grassUniforms = {
    uTime: { value: 0 },
    uWindStrength: { value: 1.0 },
  };
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0x5aa632,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  grassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = grassUniforms.uTime;
    shader.uniforms.uWindStrength = grassUniforms.uWindStrength;
    shader.vertexShader =
      `
      uniform float uTime;
      uniform float uWindStrength;
      ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vec4 wp = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float tip = clamp(position.y / 0.55, 0.0, 1.0);
        float wave = sin(uTime * 1.9 + wp.x * 0.35 + wp.z * 0.25) * 0.18;
        transformed.x += wave * tip * tip * uWindStrength;
        `
      );
  };

  const grassMesh = new THREE.InstancedMesh(bladeGeom, grassMat, grassCount);
  grassMesh.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const gCol = new THREE.Color();

  for (let i = 0; i < grassCount; i++) {
    const r = 1.6 + Math.pow(Math.random(), 0.7) * 26.0;
    const theta = Math.random() * Math.PI * 2;
    const gx = Math.cos(theta) * r;
    const gz = Math.sin(theta) * r;
    const gy = terrainHeight(gx, gz);

    dummy.position.set(gx, gy - 0.04, gz);
    dummy.rotation.set(
      (Math.random() - 0.5) * 0.25,
      Math.random() * Math.PI * 2,
      (Math.random() - 0.5) * 0.25
    );
    const s = 0.7 + Math.random() * 1.1;
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(i, dummy.matrix);

    gCol.setHSL(0.24 + (Math.random() - 0.5) * 0.05, 0.58, 0.28 + Math.random() * 0.18);
    grassMesh.setColorAt(i, gCol);
  }
  grassMesh.instanceMatrix.needsUpdate = true;
  if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
  group.add(grassMesh);

  // 4. Volumetric-style God-Ray Light Shafts (soft-edged shader)
  const rayGroup = new THREE.Group();
  const rayUniforms = {
    uColor: { value: initial.sunColor.clone() },
    uOpacity: { value: initial.rayOpacity },
  };
  const rayMat = new THREE.ShaderMaterial({
    uniforms: rayUniforms,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        float verticalFade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
        float edgeFade = pow(abs(dot(normalize(vNormalView), normalize(vViewPos))), 1.8);
        gl_FragColor = vec4(uColor, uOpacity * verticalFade * edgeFade * 1.4);
      }
    `,
  });

  const rayPositions = [
    [-7, 9, -2, 3.2],
    [0, 10, 2, 4.0],
    [7.5, 8.5, -1, 3.0],
    [-3.5, 9.5, 5, 2.8],
    [5, 9.2, 4.5, 2.6],
  ];
  const rays = rayPositions.map(([x, y, z, rad]) => {
    const cone = new THREE.CylinderGeometry(rad * 0.35, rad * 1.35, 24, 16, 1, true);
    const mesh = new THREE.Mesh(cone, rayMat);
    mesh.position.set(x, y, z);
    mesh.rotation.z = -0.38;
    mesh.rotation.x = 0.22;
    rayGroup.add(mesh);
    return mesh;
  });
  group.add(rayGroup);

  // 5. Floating Anime Spirit Motes / Fireflies
  const spiritCount = 420;
  const spiritPositions = new Float32Array(spiritCount * 3);
  const spiritSeeds = new Float32Array(spiritCount);
  for (let i = 0; i < spiritCount; i++) {
    const r = 1.5 + Math.random() * 19.0;
    const ang = Math.random() * Math.PI * 2;
    spiritPositions[i * 3] = Math.cos(ang) * r;
    spiritPositions[i * 3 + 1] = 0.4 + Math.random() * 13.0;
    spiritPositions[i * 3 + 2] = Math.sin(ang) * r;
    spiritSeeds[i] = Math.random() * Math.PI * 2;
  }

  const spiritGeom = new THREE.BufferGeometry();
  spiritGeom.setAttribute('position', new THREE.BufferAttribute(spiritPositions, 3));
  spiritGeom.setAttribute('aSeed', new THREE.BufferAttribute(spiritSeeds, 1));

  const spiritUniforms = {
    uTime: { value: 0 },
    uColor: { value: initial.particleColor.clone() },
  };
  const spiritMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: spiritUniforms,
    vertexShader: `
      attribute float aSeed;
      uniform float uTime;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.y += mod(uTime * 0.32 + aSeed * 2.0, 11.0) - 2.0;
        p.x += sin(uTime * 0.6 + aSeed * 5.0) * 0.6;
        p.z += cos(uTime * 0.5 + aSeed * 4.0) * 0.6;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (28.0 + 18.0 * sin(uTime * 2.0 + aSeed * 7.0)) / -mv.z;
        vAlpha = 0.35 + 0.55 * abs(sin(uTime * 1.4 + aSeed * 6.0));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float glow = pow(1.0 - d * 2.0, 2.2);
        gl_FragColor = vec4(uColor, glow * vAlpha);
      }
    `,
  });
  const spiritPoints = new THREE.Points(spiritGeom, spiritMat);
  group.add(spiritPoints);

  // 6. Gently Falling Leaves
  const fallingCount = 110;
  const fallingGeom = new THREE.PlaneGeometry(0.18, 0.1);
  const fallingMat = new THREE.MeshStandardMaterial({
    color: 0x89d143,
    roughness: 0.6,
    side: THREE.DoubleSide,
  });
  const fallingLeaves = new THREE.InstancedMesh(fallingGeom, fallingMat, fallingCount);
  const leafData = [];
  for (let i = 0; i < fallingCount; i++) {
    const r = 2 + Math.random() * 15;
    const ang = Math.random() * Math.PI * 2;
    leafData.push({
      x: Math.cos(ang) * r,
      y: 1 + Math.random() * 10,
      z: Math.sin(ang) * r,
      speed: 0.45 + Math.random() * 0.55,
      phase: Math.random() * Math.PI * 2,
    });
  }
  group.add(fallingLeaves);

  scene.add(group);

  function update(elapsed, windStrength) {
    skyUniforms.uTime.value = elapsed;
    grassUniforms.uTime.value = elapsed;
    grassUniforms.uWindStrength.value = windStrength;
    spiritUniforms.uTime.value = elapsed;

    // Gentle god-ray shimmer
    rays.forEach((ray, idx) => {
      ray.rotation.y = Math.sin(elapsed * 0.15 + idx) * 0.08;
    });

    // Animate falling leaves
    for (let i = 0; i < fallingCount; i++) {
      const d = leafData[i];
      d.y -= d.speed * 0.016;
      if (d.y < 0.0) {
        d.y = 6.5 + Math.random() * 4.5;
      }
      const swayX = Math.sin(elapsed * 1.4 + d.phase) * 0.6 * windStrength;
      const swayZ = Math.cos(elapsed * 1.1 + d.phase) * 0.5 * windStrength;

      dummy.position.set(d.x + swayX, d.y, d.z + swayZ);
      dummy.rotation.set(elapsed * 1.6 + d.phase, elapsed * 1.1 + d.phase, d.phase);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      fallingLeaves.setMatrixAt(i, dummy.matrix);
    }
    fallingLeaves.instanceMatrix.needsUpdate = true;
  }

  function applyMood(preset) {
    skyUniforms.uTopColor.value.copy(preset.skyTop);
    skyUniforms.uMidColor.value.copy(preset.skyMid);
    skyUniforms.uHorizonColor.value.copy(preset.skyHorizon);
    skyUniforms.uSunDir.value.copy(preset.sunDir);
    skyUniforms.uSunColor.value.copy(preset.sunColor);

    rayUniforms.uColor.value.copy(preset.sunColor);
    rayUniforms.uOpacity.value = preset.rayOpacity;
    spiritUniforms.uColor.value.copy(preset.particleColor);
  }

  return {
    update,
    applyMood,
  };
}
