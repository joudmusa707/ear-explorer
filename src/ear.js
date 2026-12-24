import {
  AssetManager,
  RayInteractable,
  createSystem,
  Group,
  Mesh,
  CylinderGeometry,
  TorusGeometry,
  MeshStandardMaterial,
  Box3,
  Vector3,
  Quaternion,
} from '@iwsdk/core';
import { EarPart } from './ear-components.js';
import { makeDraggable } from './drag.js';
import { PARTS, XRAY_MATERIALS } from './data/parts.js';
import { vertsIn, principalAxes, centroid } from './geom-utils.js';

// ---- size and place ----
export const EAR_SIZE = 0.42; // longest side of the ear, metres (real one is about 2 cm)
export const STAND_START = new Vector3(0, 1.25, -0.65); // centre of the stand top: puts the ear just below eye level
export const MIN_SCALE = 0.5;
export const MAX_SCALE = 6;
const STAND_RADIUS = 0.14;
const STAND_HEIGHT = 0.02;
const FLOAT_GAP = 0.06; // space between the stand and the bottom of the ear

/**
 * Builds the ear: the stand, the ear root that follows it, and one entity per part.
 * Returns everything other files need.
 *
 *   stand (point + hold trigger: move · both hands: resize and turn)
 *   earRoot  ── copies the stand's transform every frame (not a child of the stand,
 *     │          so dragging the stand never fights with selecting a part)
 *     └ tiltPivot (middle of the ear; free for a future tilt)
 *         └ earModel (makes the model the right size, centred on the pivot)
 *         ├ part "cochlea"        ← entity with EarPart + RayInteractable
 *         ├ part "canals"
 *         └ ...
 */
export function buildEar(world) {
  // ---- stand ----
  const stand = new Group();
  const base = new Mesh(
    new CylinderGeometry(STAND_RADIUS, STAND_RADIUS * 1.08, STAND_HEIGHT, 48),
    new MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.5 }),
  );
  base.position.y = -STAND_HEIGHT / 2; // top of the stand at the group's origin
  const ring = new Mesh(
    new TorusGeometry(STAND_RADIUS * 0.92, 0.004, 8, 64),
    new MeshStandardMaterial({ color: 0x4fd1e8, emissive: 0x1a6f80 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.001;
  stand.add(base, ring);
  stand.position.copy(STAND_START);
  const standEntity = world.createTransformEntity(stand);
  // point at the stand and hold the trigger to move it; both hands on it resize and turn it.
  // (Our own drag, not a grab component: a grab component hides the ray, so the user
  //  could not see that they are pointing at the stand.)
  standEntity.addComponent(RayInteractable);
  const standDrag = makeDraggable(stand, stand, {
    scale: true,
    minScale: MIN_SCALE,
    maxScale: MAX_SCALE,
    limit: keepInReach, // a fast hand movement can't throw the ear out of sight
  });

  // ---- ear root + normalised model ----
  const earRoot = new Group();
  const earRootEntity = world.createTransformEntity(earRoot);
  // tilt pivot sits at the middle of the ear, so tilting turns the ear round its centre
  const tiltPivot = new Group();
  earRoot.add(tiltPivot);
  const tiltEntity = world.createTransformEntity(tiltPivot, { parent: earRootEntity });
  const earModel = new Group();
  tiltPivot.add(earModel);
  const earModelEntity = world.createTransformEntity(earModel, { parent: tiltEntity });

  const gltfScene = AssetManager.getGLTF('inner-ear').scene;
  orientLikeInTheHead(gltfScene);
  gltfScene.updateMatrixWorld(true);
  const box = new Box3().setFromObject(gltfScene);
  const size = box.getSize(new Vector3());
  const s = EAR_SIZE / Math.max(size.x, size.y, size.z);
  const center = box.getCenter(new Vector3());
  // model space → ear space: centred in x/z, bottom at y = 0, then the float gap
  earModel.scale.setScalar(s);
  const halfHeight = (size.y * s) / 2;
  tiltPivot.position.set(0, FLOAT_GAP + halfHeight, 0);
  earModel.position.set(-center.x * s, -box.min.y * s - halfHeight, -center.z * s);

  // ---- one entity per part ----
  const parts = new Map(); // id -> { def, group, entity, meshes: [{ mesh, base }] }
  for (const def of PARTS) {
    const group = new Group();
    group.name = `part:${def.id}`;
    earModel.add(group);
    for (const nodeName of def.nodes) {
      const node = gltfScene.getObjectByName(nodeName);
      if (!node) {
        console.warn(`[ear] node "${nodeName}" not found in inner-ear.glb`);
        continue;
      }
      // keep the node where it was in the model: copy its full model-space transform
      node.matrixWorld.decompose(node.position, node.quaternion, node.scale);
      group.add(node);
    }
    const meshes = [];
    group.traverse((o) => {
      if (!o.isMesh) return;
      // own material per mesh, so highlighting one part never changes another
      o.material = o.material.clone();
      o.material.transparent = false;
      meshes.push({
        mesh: o,
        xray: XRAY_MATERIALS.some((m) => o.material.name.startsWith(m)),
        color: o.material.color.clone(),
      });
    });
    const entity = world.createTransformEntity(group, { parent: earModelEntity });
    entity.addComponent(EarPart, { id: def.id });
    entity.addComponent(RayInteractable); // point + trigger / pinch
    // (no PokeInteractable: touching a part with the hand or controller selected it again and
    //  again just by passing through it, restarting the voice each time)
    parts.set(def.id, { def, group, entity, meshes });
  }

  return { stand, standEntity, standDrag, earRoot, earRootEntity, tiltPivot, earModel, parts };
}

// The stand stays within 2.5 m of where it started, between knee and head height.
const REACH = 2.5;
function keepInReach(p) {
  p.x = Math.min(STAND_START.x + REACH, Math.max(STAND_START.x - REACH, p.x));
  p.z = Math.min(STAND_START.z + REACH, Math.max(STAND_START.z - REACH, p.z));
  p.y = Math.min(2.0, Math.max(0.5, p.y));
}

// Turn the model so the lateral (horizontal) canal is level and the nerves point down,
// roughly as the inner ear sits in an upright head.
function orientLikeInTheHead(scene) {
  scene.updateMatrixWorld(true);
  const lateral = scene.getObjectByName('lateral_canal');
  const nerve = scene.getObjectByName('cochlear_nerve');
  if (!lateral || !nerve) return;
  const normal = principalAxes(vertsIn(lateral, scene)).axes[2].clone();
  const all = centroid(vertsIn(scene, scene));
  const down = centroid(vertsIn(nerve, scene)).sub(all);
  if (down.dot(normal) > 0) normal.negate(); // nerves below
  scene.quaternion.premultiply(new Quaternion().setFromUnitVectors(normal, new Vector3(0, 1, 0)));
}

// Every frame: the ear copies the stand's position, rotation and size.
export class EarFollowSystem extends createSystem({}) {
  init() {
    this.ear = null; // set from index.js
  }
  update() {
    if (!this.ear) return;
    const { stand, earRoot } = this.ear;
    earRoot.position.copy(stand.position);
    earRoot.quaternion.copy(stand.quaternion);
    if (earRoot.scale.x !== stand.scale.x) this.ear.onScale?.(); // tell the control panel
    earRoot.scale.copy(stand.scale);
  }
}
