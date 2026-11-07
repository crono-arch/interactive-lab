import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { ModelItem } from '../data/models';
import { sound } from '../utils/audio';

// Raised player camera eye height per user request (was 1.65, now 2.2 for elevated view)
const PLAYER_EYE_HEIGHT = 2.2;

export type LightingPreset = 'standard' | 'alert' | 'sterile' | 'amber';
export type MaterialFinish = 'default' | 'titanium' | 'gold' | 'stealth' | 'wireframe';
export type ViewMode = 'walk' | 'orbit';

export interface CameraPreset {
  name: string;
  position: [number, number, number];
  target: [number, number, number];
}

interface LabCanvasProps {
  currentModel: ModelItem;
  viewMode: ViewMode;
  onToggleViewMode: () => void;
  lightingPreset: LightingPreset;
  materialFinish: MaterialFinish;
  wireframe: boolean;
  explodedProgress: number; // 0 to 1
  autoRotate: boolean;
  rotateSpeed: number;
  doorOpen: boolean;
  onSetDoorOpen?: (open: boolean) => void;
  cameraPresetTarget: CameraPreset | null;
  onModelLoaded?: (stats: { polyCount: number; meshCount: number; vertexCount: number; dimensions: string }) => void;
  onObjectSelected?: (name: string, info: string) => void;
  onClearCameraPreset?: () => void;
  respawnTrigger?: number;
}

export const LabCanvas: React.FC<LabCanvasProps> = ({
  currentModel,
  viewMode,
  onToggleViewMode,
  lightingPreset,
  materialFinish,
  wireframe,
  explodedProgress,
  autoRotate,
  rotateSpeed,
  doorOpen,
  onSetDoorOpen,
  cameraPresetTarget,
  onModelLoaded,
  onObjectSelected,
  onClearCameraPreset,
  respawnTrigger = 0,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isPointerLocked, setIsPointerLocked] = useState<boolean>(false);
  const [activeZoneName, setActiveZoneName] = useState<string>('Arrival Corridor (player-spawn)');

  // Three.js core references
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const loadedModelGroupRef = useRef<THREE.Group | null>(null);
  const originalMeshTransformsRef = useRef<Map<THREE.Mesh, { pos: THREE.Vector3; origMat: THREE.Material | THREE.Material[] }>>(new Map());
  const doorPanelsRef = useRef<Map<string, { mesh: THREE.Object3D; closedPos: THREE.Vector3; openOffset: THREE.Vector3 }>>(new Map());
  const floorMeshesRef = useRef<THREE.Mesh[]>([]);
  const targetDummiesRef = useRef<THREE.Object3D[]>([]);

  // Player state and spawn reference
  // Default fallback is exact player-spawn from lab.glb
  const playerSpawnPosRef = useRef<THREE.Vector3>(new THREE.Vector3(0.86027, 3.7679, 39.47035));
  const playerPosRef = useRef<THREE.Vector3>(new THREE.Vector3(0.86027, 3.7679, 39.47035));
  const playerVelocityRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0, 0));
  const playerYawRef = useRef<number>(Math.PI); // Facing negative Z (down corridor)
  const playerPitchRef = useRef<number>(0);
  const keysDownRef = useRef<{ [k: string]: boolean }>({});
  const isGroundedRef = useRef<boolean>(true);
  const viewModeRef = useRef<ViewMode>(viewMode);
  viewModeRef.current = viewMode;

  // Proximity door trigger tracking
  const autoDoorStateRef = useRef<boolean>(false);

  // Lighting references
  const dirLightRef = useRef<THREE.DirectionalLight | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const alarmLightRef = useRef<THREE.PointLight | null>(null);
  const tubeLightRef = useRef<THREE.PointLight | null>(null);
  const playerFlashlightRef = useRef<THREE.SpotLight | null>(null);

  // Animation transition state
  const targetCamPosRef = useRef<THREE.Vector3 | null>(null);
  const targetLookAtRef = useRef<THREE.Vector3 | null>(null);
  const doorAnimStateRef = useRef<number>(0);

  // Particles
  const particlesRef = useRef<THREE.Points | null>(null);

  // Respawn player at player-spawn helper
  const respawnAtPlayerSpawn = useCallback(() => {
    const spawnPos = playerSpawnPosRef.current;
    playerPosRef.current.copy(spawnPos);
    playerVelocityRef.current.set(0, 0, 0);
    playerYawRef.current = Math.PI; // Facing towards negative Z
    playerPitchRef.current = 0;

    if (cameraRef.current) {
      if (viewModeRef.current === 'walk') {
        cameraRef.current.position.set(spawnPos.x, spawnPos.y + PLAYER_EYE_HEIGHT, spawnPos.z);
        const lookDir = new THREE.Vector3(0, 0, -1);
        cameraRef.current.lookAt(cameraRef.current.position.clone().add(lookDir));
      } else if (controlsRef.current) {
        controlsRef.current.target.set(spawnPos.x, spawnPos.y + 2.0, spawnPos.z);
        cameraRef.current.position.set(spawnPos.x, spawnPos.y + 5.0, spawnPos.z + 6.0);
        controlsRef.current.update();
      }
    }
    sound.playClick(1200);
  }, []);

  // Trigger respawn whenever prop changes
  useEffect(() => {
    if (respawnTrigger > 0) {
      respawnAtPlayerSpawn();
    }
  }, [respawnTrigger, respawnAtPlayerSpawn]);

  // Set up Three.js scene once
  useEffect(() => {
    if (!mountRef.current) return;
    const container = mountRef.current;
    let frameId = 0;
    let isDisposed = false;

    // Detect software WebGL
    const isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    // Setup Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x07090e);
    scene.fog = new THREE.FogExp2(0x07090e, 0.012);
    sceneRef.current = scene;

    // Setup Camera
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 250);
    // Initial position at player-spawn (elevated camera height)
    camera.position.set(0.86, 3.77 + PLAYER_EYE_HEIGHT, 39.47);
    camera.lookAt(0.86, 3.77 + PLAYER_EYE_HEIGHT, 29.47);
    cameraRef.current = camera;

    // Setup Renderer
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    rendererRef.current = renderer;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Setup RoomEnvironment for physical studio reflection
    try {
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      pmremGenerator.dispose();
    } catch (e) {
      console.warn('RoomEnvironment fallback:', e);
    }

    // Setup Controls (for orbit mode)
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.01;
    controls.minDistance = 0.5;
    controls.maxDistance = 120;
    controls.target.set(0.86, 2.0, 30.0);
    controlsRef.current = controls;

    controls.addEventListener('start', () => {
      targetCamPosRef.current = null;
      targetLookAtRef.current = null;
      if (onClearCameraPreset) onClearCameraPreset();
    });

    // Balanced 3-Point Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xdff0ff, 0x07090e, 0.7);
    scene.add(hemiLight);
    hemiLightRef.current = hemiLight;

    const dirKeyLight = new THREE.DirectionalLight(0xffffff, 1.5);
    dirKeyLight.position.set(12, 22, 15);
    dirKeyLight.castShadow = !isSoftwareGl;
    dirKeyLight.shadow.mapSize.width = 1024;
    dirKeyLight.shadow.mapSize.height = 1024;
    dirKeyLight.shadow.camera.near = 0.5;
    dirKeyLight.shadow.camera.far = 80;
    const d = 25;
    dirKeyLight.shadow.camera.left = -d;
    dirKeyLight.shadow.camera.right = d;
    dirKeyLight.shadow.camera.top = d;
    dirKeyLight.shadow.camera.bottom = -d;
    dirKeyLight.shadow.bias = -0.0005;
    dirKeyLight.shadow.normalBias = 0.02;
    scene.add(dirKeyLight);
    dirLightRef.current = dirKeyLight;

    const fillLight = new THREE.DirectionalLight(0x06b6d4, 0.5);
    fillLight.position.set(-15, 10, -15);
    scene.add(fillLight);

    const corridorFill = new THREE.DirectionalLight(0x38bdf8, 0.6);
    corridorFill.position.set(1, 10, 35);
    scene.add(corridorFill);

    // Accent Point Lights
    const alarmLight = new THREE.PointLight(0xff1e40, 0, 25);
    alarmLight.position.set(1.17, 5, 12);
    scene.add(alarmLight);
    alarmLightRef.current = alarmLight;

    const tubeLight = new THREE.PointLight(0x06b6d4, 1.4, 20);
    tubeLight.position.set(37, 5, 0);
    scene.add(tubeLight);
    tubeLightRef.current = tubeLight;

    // Player headlamp / flashlight
    const flashlight = new THREE.SpotLight(0xffffff, 2.0, 30, Math.PI / 5, 0.4, 1.2);
    scene.add(flashlight);
    scene.add(flashlight.target);
    playerFlashlightRef.current = flashlight;

    // Ground Grid
    const groundGeo = new THREE.PlaneGeometry(200, 200);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x05070a,
      roughness: 0.9,
      metalness: 0.1,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -1.02;
    ground.receiveShadow = !isSoftwareGl;
    scene.add(ground);

    const grid = new THREE.GridHelper(100, 100, 0x0e7490, 0x1e293b);
    grid.position.y = -1.01;
    scene.add(grid);

    // Lab Bio-Dust Particles
    const particleCount = 200;
    const pGeo = new THREE.BufferGeometry();
    const pPos = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 40 + 10;
      pPos[i * 3 + 1] = Math.random() * 8 + 0.5;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 80;
    }
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0x38bdf8,
      size: 0.06,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
    });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);
    particlesRef.current = particles;

    // Raycaster for click interaction
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    const handlePointerDown = (event: MouseEvent) => {
      if (!renderer.domElement) return;

      // In walk mode, click on canvas can request pointer lock
      if (viewModeRef.current === 'walk' && document.pointerLockElement !== renderer.domElement) {
        renderer.domElement.requestPointerLock?.();
      }

      if (event.button !== 0) return;
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, camera);
      if (loadedModelGroupRef.current) {
        const intersects = raycaster.intersectObjects(loadedModelGroupRef.current.children, true);
        if (intersects.length > 0) {
          const hitObj = intersects[0].object;
          const hitName = hitObj.name || hitObj.parent?.name || 'Modular Lab Component';

          // If clicking target dummies, animate wobble!
          if (hitName.toLowerCase().includes('target') || hitName.toLowerCase().includes('dummy')) {
            sound.playEnergySurge();
            const origX = hitObj.rotation.x;
            hitObj.rotation.x += 0.3;
            setTimeout(() => {
              hitObj.rotation.x = origX;
            }, 250);
          } else {
            sound.playScanTone();
          }

          // If clicking doors or buttons, toggle door
          if (hitName.toLowerCase().includes('door') || hitName.toLowerCase().includes('button')) {
            if (onSetDoorOpen) {
              sound.playDoorServo(!doorOpen);
              onSetDoorOpen(!doorOpen);
            }
          }

          if (onObjectSelected) {
            onObjectSelected(
              hitName,
              `Component [${hitName}] at position (${hitObj.position.x.toFixed(2)}, ${hitObj.position.y.toFixed(2)}, ${hitObj.position.z.toFixed(2)}).`
            );
          }
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);

    // Pointer Lock Handlers for First-Person Look
    const handlePointerLockChange = () => {
      const locked = document.pointerLockElement === renderer.domElement;
      setIsPointerLocked(locked);
    };
    document.addEventListener('pointerlockchange', handlePointerLockChange);

    let isMouseDown = false;
    let prevMouseX = 0;
    let prevMouseY = 0;

    const handleCanvasMouseDown = (e: MouseEvent) => {
      isMouseDown = true;
      prevMouseX = e.clientX;
      prevMouseY = e.clientY;
    };

    const handleCanvasMouseUp = () => {
      isMouseDown = false;
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (viewModeRef.current !== 'walk') return;

      if (document.pointerLockElement === renderer.domElement) {
        // Pointer Lock Active Look
        const sens = 0.0022;
        playerYawRef.current -= e.movementX * sens;
        playerPitchRef.current -= e.movementY * sens;
        playerPitchRef.current = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, playerPitchRef.current));
      } else if (isMouseDown) {
        // Drag to look when not locked
        const dx = e.clientX - prevMouseX;
        const dy = e.clientY - prevMouseY;
        prevMouseX = e.clientX;
        prevMouseY = e.clientY;
        const sens = 0.0035;
        playerYawRef.current -= dx * sens;
        playerPitchRef.current -= dy * sens;
        playerPitchRef.current = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, playerPitchRef.current));
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    renderer.domElement.addEventListener('mousedown', handleCanvasMouseDown);
    window.addEventListener('mouseup', handleCanvasMouseUp);

    // Keyboard controls for movement
    const handleKeyDown = (e: KeyboardEvent) => {
      keysDownRef.current[e.key.toLowerCase()] = true;
      keysDownRef.current[e.code.toLowerCase()] = true;

      // 'E' for interaction
      if (e.key === 'e' || e.key === 'E') {
        const playerZ = playerPosRef.current.z;
        if (Math.abs(playerZ - 13) < 8) {
          if (onSetDoorOpen) {
            sound.playDoorServo(!doorOpen);
            onSetDoorOpen(!doorOpen);
          }
        }
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      keysDownRef.current[e.key.toLowerCase()] = false;
      keysDownRef.current[e.code.toLowerCase()] = false;
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    // Resize Handler
    const handleResize = () => {
      if (!container || !camera || !renderer) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // Software WebGL pacing helper
    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (isDisposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    // Floor detection raycaster
    const floorRaycaster = new THREE.Raycaster();
    const downDir = new THREE.Vector3(0, -1, 0);

    const clock = new THREE.Clock();

    function tick() {
      if (isDisposed) return;
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsedTime = clock.getElapsedTime();

      // ===========================
      // WALK MODE: First Person Movement
      // ===========================
      if (viewModeRef.current === 'walk') {
        controls.enabled = false;

        const keys = keysDownRef.current;
        const isSprint = keys['shift'] || keys['shiftleft'] || keys['shiftright'];
        const moveSpeed = (isSprint ? 8.5 : 4.8) * delta;

        const forward = new THREE.Vector3(
          -Math.sin(playerYawRef.current),
          0,
          -Math.cos(playerYawRef.current)
        ).normalize();
        const right = new THREE.Vector3(
          Math.cos(playerYawRef.current),
          0,
          -Math.sin(playerYawRef.current)
        ).normalize();

        const moveDir = new THREE.Vector3(0, 0, 0);
        if (keys['w'] || keys['arrowup']) moveDir.add(forward);
        if (keys['s'] || keys['arrowdown']) moveDir.sub(forward);
        if (keys['d'] || keys['arrowright']) moveDir.add(right);
        if (keys['a'] || keys['arrowleft']) moveDir.sub(right);

        if (moveDir.lengthSq() > 0.001) {
          moveDir.normalize().multiplyScalar(moveSpeed);
          playerPosRef.current.add(moveDir);
        }

        // Jump / Gravity
        if ((keys[' '] || keys['space']) && isGroundedRef.current) {
          playerVelocityRef.current.y = 5.5;
          isGroundedRef.current = false;
          sound.playClick(800);
        }

        playerVelocityRef.current.y -= 14.0 * delta; // Gravity
        playerPosRef.current.y += playerVelocityRef.current.y * delta;

        // Downward raycast for floor height detection
        floorRaycaster.set(
          new THREE.Vector3(playerPosRef.current.x, playerPosRef.current.y + 2.0, playerPosRef.current.z),
          downDir
        );
        floorRaycaster.far = 10;

        let targetGroundY = playerSpawnPosRef.current.y;
        if (floorMeshesRef.current.length > 0) {
          const hits = floorRaycaster.intersectObjects(floorMeshesRef.current, false);
          if (hits.length > 0) {
            targetGroundY = hits[0].point.y;
          }
        }

        if (playerPosRef.current.y <= targetGroundY) {
          playerPosRef.current.y = targetGroundY;
          playerVelocityRef.current.y = 0;
          isGroundedRef.current = true;
        }

        // Camera positioning at player head (elevated eye level)
        camera.position.set(
          playerPosRef.current.x,
          playerPosRef.current.y + PLAYER_EYE_HEIGHT,
          playerPosRef.current.z
        );

        // Compute forward look direction with pitch and yaw
        const lookTarget = new THREE.Vector3(
          camera.position.x - Math.sin(playerYawRef.current) * Math.cos(playerPitchRef.current),
          camera.position.y + Math.sin(playerPitchRef.current),
          camera.position.z - Math.cos(playerYawRef.current) * Math.cos(playerPitchRef.current)
        );
        camera.lookAt(lookTarget);

        // Flashlight follows player view
        if (playerFlashlightRef.current) {
          playerFlashlightRef.current.position.copy(camera.position);
          playerFlashlightRef.current.target.position.copy(lookTarget);
        }

        // Proximity detection for Airlock gate
        const distToAirlock = Math.abs(playerPosRef.current.z - 12.0);
        if (distToAirlock < 6.0 && playerPosRef.current.x > -4 && playerPosRef.current.x < 6) {
          if (!autoDoorStateRef.current) {
            autoDoorStateRef.current = true;
            sound.playDoorServo(true);
            if (onSetDoorOpen) onSetDoorOpen(true);
          }
        } else if (distToAirlock > 8.0 && autoDoorStateRef.current) {
          autoDoorStateRef.current = false;
          sound.playDoorServo(false);
          if (onSetDoorOpen) onSetDoorOpen(false);
        }

        // Active zone naming based on player coordinates
        const pz = playerPosRef.current.z;
        let zone = 'Corridor Alpha';
        if (pz > 28) zone = 'Arrival Corridor (player-spawn)';
        else if (pz > 15) zone = 'Decontamination Gate Area';
        else if (pz > 8) zone = 'Class-A Airlock Bulkhead';
        else if (pz > -15) zone = 'Central Diagnostics Lab & Cryo Bay';
        else if (pz > -35) zone = 'Containment Vault & Reactor Sector';
        else zone = 'Ballistics Testing Range & Target Bay';
        setActiveZoneName(zone);

      } else {
        // ===========================
        // ORBIT / INSPECTION MODE
        // ===========================
        controls.enabled = true;

        if (targetCamPosRef.current && targetLookAtRef.current) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamPosRef.current.x, 4.5, delta);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamPosRef.current.y, 4.5, delta);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamPosRef.current.z, 4.5, delta);

          controls.target.x = THREE.MathUtils.damp(controls.target.x, targetLookAtRef.current.x, 4.5, delta);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, targetLookAtRef.current.y, 4.5, delta);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, targetLookAtRef.current.z, 4.5, delta);

          if (camera.position.distanceTo(targetCamPosRef.current) < 0.05) {
            targetCamPosRef.current = null;
            targetLookAtRef.current = null;
          }
        }
        controls.update();
      }

      // Atmospheric particles gentle drift
      if (particlesRef.current) {
        const positions = particlesRef.current.geometry.attributes.position.array as Float32Array;
        for (let i = 0; i < particleCount; i++) {
          positions[i * 3 + 1] += Math.sin(elapsedTime * 0.8 + i) * 0.002;
        }
        particlesRef.current.geometry.attributes.position.needsUpdate = true;
      }

      // Smooth Airlock Door Panel Sliding
      const targetDoorState = doorOpen ? 1 : 0;
      doorAnimStateRef.current = THREE.MathUtils.damp(doorAnimStateRef.current, targetDoorState, 4.0, delta);
      const doorT = doorAnimStateRef.current;
      doorPanelsRef.current.forEach(({ mesh, closedPos, openOffset }) => {
        mesh.position.set(
          closedPos.x + openOffset.x * doorT,
          closedPos.y + openOffset.y * doorT,
          closedPos.z + openOffset.z * doorT
        );
      });

      // Lighting pulses
      if (alarmLightRef.current && alarmLightRef.current.intensity > 0.01) {
        alarmLightRef.current.intensity = 1.8 + Math.sin(elapsedTime * 4.5) * 1.6;
      }
      if (tubeLightRef.current) {
        tubeLightRef.current.intensity = 1.2 + Math.sin(elapsedTime * 2.0) * 0.35;
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      isDisposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
      renderer.domElement.removeEventListener('mousedown', handleCanvasMouseDown);
      window.removeEventListener('mouseup', handleCanvasMouseUp);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('pointerlockchange', handlePointerLockChange);
      renderer.dispose();
      scene.clear();
    };
  }, []);

  // Handle Model Loading when currentModel changes
  useEffect(() => {
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!scene || !camera || !controls) return;

    setLoading(true);
    setLoadError(null);

    // Clean previous model
    if (loadedModelGroupRef.current) {
      scene.remove(loadedModelGroupRef.current);
      loadedModelGroupRef.current.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry?.dispose();
          if (Array.isArray(child.material)) {
            child.material.forEach((m) => m.dispose());
          } else {
            child.material?.dispose();
          }
        }
      });
      loadedModelGroupRef.current = null;
    }
    originalMeshTransformsRef.current.clear();
    doorPanelsRef.current.clear();
    floorMeshesRef.current = [];
    targetDummiesRef.current = [];

    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);

    const onLoadSuccess = (gltf: { scene: THREE.Group }) => {
      const root = gltf.scene;
      loadedModelGroupRef.current = root;

      let totalPolys = 0;
      let totalVertices = 0;
      let totalMeshes = 0;
      let foundPlayerSpawn: THREE.Object3D | null = null;

      root.traverse((child) => {
        const lowerName = child.name.toLowerCase();

        // Identify player-spawn node!
        if (lowerName === 'player-spawn' || lowerName.includes('player-spawn')) {
          foundPlayerSpawn = child;
        }

        // Identify player model - hide it in first person so camera isn't obstructed
        if (lowerName.includes('player model')) {
          child.visible = false;
        }

        // Collect target dummies
        if (lowerName.includes('target') || lowerName.includes('dummy')) {
          targetDummiesRef.current.push(child);
        }

        if (child instanceof THREE.Mesh) {
          totalMeshes++;
          const geom = child.geometry;
          if (geom) {
            if (geom.index) {
              totalPolys += geom.index.count / 3;
            } else if (geom.attributes.position) {
              totalPolys += geom.attributes.position.count / 3;
            }
            if (geom.attributes.position) {
              totalVertices += geom.attributes.position.count;
            }
          }
          child.castShadow = true;
          child.receiveShadow = true;

          // Collect floor meshes for downward raycast stepping
          if (lowerName.includes('floor') || lowerName.includes('ground') || lowerName.includes('plane')) {
            floorMeshesRef.current.push(child);
          }

          // Material improvements
          if (child.material) {
            const mats = Array.isArray(child.material) ? child.material : [child.material];
            mats.forEach((mat) => {
              if ('envMapIntensity' in mat) {
                mat.envMapIntensity = 1.3;
              }
              if (lowerName.includes('tube') || lowerName.includes('window') || lowerName.includes('glass')) {
                mat.transparent = true;
                mat.depthWrite = false;
                if ('roughness' in mat) mat.roughness = 0.08;
              }
            });
          }

          originalMeshTransformsRef.current.set(child, {
            pos: child.position.clone(),
            origMat: child.material,
          });
        }

        // Detect airlock sliding blast door panels
        if (
          lowerName.includes('door') &&
          (lowerName.includes('top') || lowerName.includes('bottom') || lowerName.includes('left') || lowerName.includes('right') || lowerName.includes('panel'))
        ) {
          let offset = new THREE.Vector3(0, 0, 0);
          if (lowerName.includes('top-door')) offset.set(0, 1.8, 0);
          else if (lowerName.includes('top-l') || lowerName.includes('top_l')) offset.set(-1.2, 1.2, 0);
          else if (lowerName.includes('top-r') || lowerName.includes('top_r')) offset.set(1.2, 1.2, 0);
          else if (lowerName.includes('bottom-l') || lowerName.includes('bottom_l')) offset.set(-1.2, -1.2, 0);
          else if (lowerName.includes('bottom-r') || lowerName.includes('bottom_r')) offset.set(1.2, -1.2, 0);
          else offset.set(0, 1.5, 0);

          doorPanelsRef.current.set(child.name, {
            mesh: child,
            closedPos: child.position.clone(),
            openOffset: offset,
          });
        }
      });

      // Keep level coordinates 1:1 for the main lab level
      const isMainLevel = currentModel.fileName.includes('lab') || currentModel.id === 'lab-main';

      if (isMainLevel) {
        root.position.set(0, 0, 0);
        root.scale.set(1, 1, 1);
      } else if (currentModel.isEnvironment) {
        root.position.set(0, 0, 0);
      } else {
        const bbox = new THREE.Box3().setFromObject(root);
        const center = new THREE.Vector3();
        bbox.getCenter(center);
        root.position.x = -center.x;
        root.position.z = -center.z;
        root.position.y = -bbox.min.y;
        if (currentModel.scaleModifier && currentModel.scaleModifier !== 1.0) {
          root.scale.setScalar(currentModel.scaleModifier);
        }
      }

      scene.add(root);

      // Calculate and set spawning position
      if (foundPlayerSpawn) {
        const spawnWorldPos = new THREE.Vector3();
        (foundPlayerSpawn as THREE.Object3D).getWorldPosition(spawnWorldPos);
        playerSpawnPosRef.current.copy(spawnWorldPos);
      } else if (isMainLevel) {
        playerSpawnPosRef.current.set(0.86027, 3.7679, 39.47035);
      } else {
        playerSpawnPosRef.current.set(0, 0, 0);
      }

      // Initialize player position to exact player-spawn
      playerPosRef.current.copy(playerSpawnPosRef.current);
      playerYawRef.current = Math.PI; // Facing down corridor toward doors (negative Z)
      playerPitchRef.current = 0;

      // Position camera based on mode with elevated camera height
      const spawn = playerSpawnPosRef.current;
      if (viewModeRef.current === 'walk') {
        camera.position.set(spawn.x, spawn.y + PLAYER_EYE_HEIGHT, spawn.z);
        camera.lookAt(spawn.x, spawn.y + PLAYER_EYE_HEIGHT, spawn.z - 10);
      } else {
        camera.position.set(spawn.x + 4.5, spawn.y + 5.0, spawn.z + 6.0);
        controls.target.set(spawn.x, spawn.y + 2.0, spawn.z);
        controls.update();
      }

      // Send stats to parent
      const bbox = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      bbox.getSize(size);

      if (onModelLoaded) {
        onModelLoaded({
          polyCount: Math.round(totalPolys),
          vertexCount: totalVertices,
          meshCount: totalMeshes,
          dimensions: `${size.x.toFixed(1)}m × ${size.y.toFixed(1)}m × ${size.z.toFixed(1)}m`,
        });
      }

      setLoading(false);
    };

    // Load with fallback paths
    const tryUrls = [
      currentModel.path,
      '/models/lab-compressed.glb',
      '/lab-compressed.glb',
      '/models/lab.glb',
      '/lab.glb',
    ];

    let urlIndex = 0;
    const attemptLoad = () => {
      const url = tryUrls[urlIndex];
      loader.load(
        url,
        onLoadSuccess,
        undefined,
        (err) => {
          console.warn(`Could not load GLB from ${url}:`, err);
          urlIndex++;
          if (urlIndex < tryUrls.length) {
            attemptLoad();
          } else {
            console.error('All model fallback paths failed.');
            setLoadError(`Unable to load ${currentModel.fileName}.`);
            setLoading(false);
          }
        }
      );
    };

    attemptLoad();
  }, [currentModel]);

  // Update controls auto-rotate
  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate && viewMode === 'orbit';
      controlsRef.current.autoRotateSpeed = rotateSpeed;
    }
  }, [autoRotate, rotateSpeed, viewMode]);

  // Exploded view
  useEffect(() => {
    if (!loadedModelGroupRef.current) return;
    const progress = explodedProgress;

    originalMeshTransformsRef.current.forEach(({ pos }, mesh) => {
      if (progress <= 0.001) {
        mesh.position.copy(pos);
      } else {
        const outward = pos.clone().normalize();
        if (outward.lengthSq() < 0.01) outward.set(0, 1, 0);
        mesh.position.set(
          pos.x + outward.x * progress * 2.5,
          pos.y + outward.y * progress * 2.5,
          pos.z + outward.z * progress * 2.5
        );
      }
    });
  }, [explodedProgress]);

  // Material finish and wireframe
  useEffect(() => {
    if (!loadedModelGroupRef.current) return;

    originalMeshTransformsRef.current.forEach(({ origMat }, mesh) => {
      if (materialFinish === 'default') {
        mesh.material = origMat;
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => {
            if ('wireframe' in m) m.wireframe = wireframe;
          });
        } else if ('wireframe' in mesh.material) {
          mesh.material.wireframe = wireframe;
        }
      } else if (materialFinish === 'titanium') {
        mesh.material = new THREE.MeshPhysicalMaterial({
          color: 0x8ea2be,
          metalness: 0.95,
          roughness: 0.18,
          clearcoat: 0.5,
          wireframe,
        });
      } else if (materialFinish === 'gold') {
        mesh.material = new THREE.MeshPhysicalMaterial({
          color: 0xd4af37,
          metalness: 0.9,
          roughness: 0.15,
          clearcoat: 0.7,
          wireframe,
        });
      } else if (materialFinish === 'stealth') {
        mesh.material = new THREE.MeshStandardMaterial({
          color: 0x181a20,
          metalness: 0.3,
          roughness: 0.7,
          wireframe,
        });
      } else if (materialFinish === 'wireframe') {
        mesh.material = new THREE.MeshBasicMaterial({
          color: 0x06b6d4,
          wireframe: true,
        });
      }
    });
  }, [materialFinish, wireframe]);

  // Lighting preset
  useEffect(() => {
    const scene = sceneRef.current;
    const dir = dirLightRef.current;
    const hemi = hemiLightRef.current;
    const alarm = alarmLightRef.current;
    const tube = tubeLightRef.current;
    if (!scene || !dir || !hemi) return;

    if (lightingPreset === 'standard') {
      scene.background = new THREE.Color(0x07090e);
      scene.fog = new THREE.FogExp2(0x07090e, 0.012);
      dir.color.setHex(0xffffff);
      dir.intensity = 1.5;
      hemi.color.setHex(0xdff0ff);
      hemi.groundColor.setHex(0x07090e);
      hemi.intensity = 0.7;
      if (alarm) alarm.intensity = 0;
      if (tube) {
        tube.color.setHex(0x06b6d4);
        tube.intensity = 1.4;
      }
    } else if (lightingPreset === 'alert') {
      scene.background = new THREE.Color(0x180508);
      scene.fog = new THREE.FogExp2(0x180508, 0.022);
      dir.color.setHex(0xff3344);
      dir.intensity = 0.8;
      hemi.color.setHex(0xff2233);
      hemi.groundColor.setHex(0x100003);
      hemi.intensity = 0.4;
      if (alarm) alarm.intensity = 2.5;
      if (tube) {
        tube.color.setHex(0xff0033);
        tube.intensity = 2.0;
      }
    } else if (lightingPreset === 'sterile') {
      scene.background = new THREE.Color(0x05131a);
      scene.fog = new THREE.FogExp2(0x05131a, 0.016);
      dir.color.setHex(0x67e8f9);
      dir.intensity = 1.6;
      hemi.color.setHex(0xa5f3fc);
      hemi.groundColor.setHex(0x021d28);
      hemi.intensity = 0.8;
      if (alarm) alarm.intensity = 0;
      if (tube) {
        tube.color.setHex(0x22d3ee);
        tube.intensity = 1.8;
      }
    } else if (lightingPreset === 'amber') {
      scene.background = new THREE.Color(0x130b05);
      scene.fog = new THREE.FogExp2(0x130b05, 0.018);
      dir.color.setHex(0xfbbf24);
      dir.intensity = 1.3;
      hemi.color.setHex(0xfde68a);
      hemi.groundColor.setHex(0x1c1004);
      hemi.intensity = 0.6;
      if (alarm) alarm.intensity = 0;
      if (tube) {
        tube.color.setHex(0xf59e0b);
        tube.intensity = 1.5;
      }
    }
  }, [lightingPreset]);

  // Camera presets
  useEffect(() => {
    if (cameraPresetTarget) {
      targetCamPosRef.current = new THREE.Vector3(...cameraPresetTarget.position);
      targetLookAtRef.current = new THREE.Vector3(...cameraPresetTarget.target);
    }
  }, [cameraPresetTarget]);

  return (
    <div className="relative w-full h-full select-none overflow-hidden">
      {/* 3D Canvas Mount Point */}
      <div ref={mountRef} className="w-full h-full cursor-crosshair" />

      {/* Reticle / Crosshair in First Person Walk Mode */}
      {viewMode === 'walk' && (
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
          <div className="relative flex items-center justify-center">
            <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
            <div className="absolute w-6 h-6 rounded-full border border-cyan-400/30" />
            <div className="absolute w-8 h-[1px] bg-cyan-400/20" />
            <div className="absolute h-8 w-[1px] bg-cyan-400/20" />
          </div>
        </div>
      )}

      {/* Sector HUD Badge (Top Center in First Person) */}
      <div className="absolute top-14 left-1/2 -translate-x-1/2 pointer-events-none z-10 flex flex-col items-center">
        <div className="px-3.5 py-1 rounded-full bg-neutral-950/80 border border-cyan-500/30 backdrop-blur-md shadow-lg flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-cyan-400" />
          <span className="text-[11px] font-mono-code font-bold tracking-wider text-cyan-300 uppercase">
            SECTOR: {activeZoneName}
          </span>
          <span className="text-[10px] font-mono-code text-neutral-400">
            [X:{playerPosRef.current.x.toFixed(1)} Y:{playerPosRef.current.y.toFixed(1)} Z:{playerPosRef.current.z.toFixed(1)}]
          </span>
        </div>
      </div>

      {/* Walk Mode Navigation Hints (Bottom Left) */}
      {viewMode === 'walk' && (
        <div className="absolute bottom-24 left-4 z-10 pointer-events-auto bg-neutral-950/80 border border-neutral-800/90 rounded-xl p-2.5 backdrop-blur-md text-[11px] font-mono-code text-neutral-300 shadow-xl max-w-xs hidden sm:block">
          <div className="text-[10px] uppercase font-bold text-cyan-400 tracking-wider mb-1 flex items-center justify-between">
            <span>Exploration Controls</span>
            <span className="text-neutral-500">
              {isPointerLocked ? 'POINTER LOCKED' : 'CLICK TO LOCK'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10px] text-neutral-400">
            <div><kbd className="px-1 py-0.5 rounded bg-neutral-800 text-cyan-300 font-bold">W A S D</kbd> Walk</div>
            <div><kbd className="px-1 py-0.5 rounded bg-neutral-800 text-cyan-300 font-bold">SHIFT</kbd> Sprint</div>
            <div><kbd className="px-1 py-0.5 rounded bg-neutral-800 text-cyan-300 font-bold">SPACE</kbd> Jump</div>
            <div><kbd className="px-1 py-0.5 rounded bg-neutral-800 text-cyan-300 font-bold">E</kbd> Airlock Gate</div>
            <div><kbd className="px-1 py-0.5 rounded bg-neutral-800 text-cyan-300 font-bold">P / R</kbd> Respawn</div>
            <div><kbd className="px-1 py-0.5 rounded bg-neutral-800 text-cyan-300 font-bold">V</kbd> Camera Mode</div>
          </div>
        </div>
      )}

      {/* Loading HUD overlay */}
      {loading && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-neutral-950/85 backdrop-blur-sm z-20 pointer-events-none">
          <div className="w-16 h-16 rounded-full border-2 border-cyan-500/20 border-t-cyan-400 animate-spin mb-4" />
          <div className="font-orbitron text-sm tracking-widest text-cyan-400 font-semibold uppercase">
            MATERIALIZING LAB PROTOCOLS
          </div>
          <div className="text-xs text-neutral-400 mt-1 font-mono-code">
            Aligning spawn at [player-spawn]...
          </div>
        </div>
      )}

      {/* Load error message if any */}
      {loadError && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 bg-red-950/80 border border-red-500/40 text-red-200 px-4 py-2 rounded text-xs font-mono-code z-30">
          {loadError}
        </div>
      )}
    </div>
  );
};
