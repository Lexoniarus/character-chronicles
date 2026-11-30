import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { AIKO_WORLD_HEIGHT } from './worldScale.js';
export async function loadAiko(url) {
    const gltf = await new GLTFLoader().loadAsync(url);
    const group = new THREE.Group();
    group.name = 'Aiko · original Blender rig';
    const model = gltf.scene;
    group.add(model);
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    if (size.y < 0.1 || size.y > 20) throw new Error('Aiko-Export hat ungültige Maße.');
    const height = AIKO_WORLD_HEIGHT;
    const scale = height / size.y;
    model.scale.multiplyScalar(scale);
    model.position.y -= bounds.min.y * scale;
    model.traverse((object)=>{
        if (!(object instanceof THREE.Mesh)) return;
        object.castShadow = true;
        object.receiveShadow = true;
        const materials = Array.isArray(object.material) ? object.material : [
            object.material
        ];
        for (const material of materials){
            if (material instanceof THREE.MeshStandardMaterial) {
                material.roughness = 0.94;
                material.metalness = 0;
                material.side = THREE.DoubleSide;
            }
        }
    });
    const walkClip = gltf.animations.find((clip)=>/walk/i.test(clip.name));
    const idleClip = gltf.animations.find((clip)=>/idle.*stand/i.test(clip.name)) ?? gltf.animations.find((clip)=>/idle/i.test(clip.name));
    if (!idleClip || !walkClip) {
        throw new Error('Das Modell muss Idle- und Walk-Animationsclips enthalten.');
    }
    const mixer = new THREE.AnimationMixer(model);
    const idle = mixer.clipAction(idleClip);
    const walk = mixer.clipAction(walkClip);
    idle.setLoop(THREE.LoopRepeat, Infinity);
    walk.setLoop(THREE.LoopRepeat, Infinity);
    walk.setEffectiveTimeScale(1.35);
    idle.play();
    let current = idle;
    let targetHeading = 0;
    return {
        group,
        height,
        update (elapsedSeconds) {
            mixer.update(Math.min(elapsedSeconds, 0.1));
            const angle = (targetHeading - group.rotation.y + Math.PI * 3) % (Math.PI * 2) - Math.PI;
            group.rotation.y += angle * Math.min(1, elapsedSeconds * 13);
        },
        setWalking (moving) {
            const next = moving ? walk : idle;
            if (next === current) return;
            next.reset().play();
            current.crossFadeTo(next, 0.18, false);
            current = next;
        },
        face (dx, dz) {
            if (Math.hypot(dx, dz) > 0.0001) targetHeading = Math.atan2(dx, dz);
        }
    };
}
