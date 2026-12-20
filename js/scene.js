import {resolveBuild, estimateWatts} from "./scoring.js";
import {calculatePrice} from "./pricing.js";

/* three js imports */
/* resolved by the script type import */
import * as THREE from "three";
import {OrbitControls} from "three/addons/controls/OrbitControls.js";
import {CSS2DRenderer, CSS2DObject} from "three/addons/renderers/CSS2DRenderer.js";
import { getConstNodeType } from "three/src/nodes/tsl/TSLCore.js";

/* notes 
everyhting is built once
update scene shouldn't move stuff. it should rewrite positions into each object. 
animate runs 60fps ish, nudging & drawing ot make it more smooth

y up, x right, z viewer
    unlike css which has y pointing down
*/

/* constants */
const sceneEl = document.getElementById("scene");
const laptopEl = document.getElementById("laptop");
const explodeBut = document.getElementById("toggle-explode");
const spinBut = document.getElementById("toggle-spin");
const resetViewBut = document.getElementById("reset-view");
const lidInput = document.getElementById("lid");

// 1 css pixel = .025 world units
const K = .025;
const W = 560*K; //laptop width 14
const D = 280*K; //laptop depth 9.5
const LID_H = 30*K; //lid height 9
const PLATE = .2; // plate thickness
const EXPLODED = 1.4; // gap between layers in the exploded mode
const ASSEMBLED = .4; //when they r pushed together
const LIFT = .3; // how far the hover floats up

// reduced motion, read once at load.
// turns off easing, spinning fan
const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// do three js colors in one list, all hex for standard convention with the 0x thing at the start
// colors in the comments so you can see them in vscode
const COLORS = {
    // sorta cyan, #6cc9ff
    line: 0x6cc9ff,
    // for when its selected, baby yellow #fffa6c
    accent: 0xfffa6c,
    //occupied ram, #2aa874, sort of a sea green
    good: 0x2aa874,
    // orange, #fa7f2d, still a lighter ish shade to go against background
    warn: 0xfa7f2d,
    // red, #fa4946
    bad: 0xfa4946,
    // normal color, dark blue for now. wanna switch to black later
    // #1b5f8f
    body: 0x1b5f8f,
    // cool glow thing for emissive property
    // #2a7fb5, different blue
    hover_emissive: 0x2a7fb5,
};

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// render, camera, controls
/* scene = container holding everything
    camera = viewpoint
    renderer = draws it all into a <canvas>
*/

// webglrenderer turns our 3d scene into a 2d image. projector.
// antialias to smooth out edges, alpha to make background transparent
const renderer = new THREE.WebGLRenderer({antialias: true, alpha: true});
// make it look better on higher render screens, but not hurt performance in the process. maximum should be 2 pix.
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); // doing more than 2 pix would be a waste of gpu
// put 3d scene onto canvas
sceneEl.append(renderer.domElement);

// we need a second renderer to display html in 3d space. since webgl is on canvas and natively cant do html
// use css2drenderer. both renderers get the same scene and camera so they remain aligned
const labelRenderer = new CSS2DRenderer();
Object.assign(labelRenderer.domElement.style, {
    position: "absolute",
    inset: "0", // stretch over canvas
    pointerEvents: "none", // clicks pass through to canvas under
})
sceneEl.append(labelRenderer.domElement);

// make the scene, the actual 3d space. the "stage" of sorts
const scene = new THREE.Scene();

// perspective camera (fov, aspect, near, far)
const camera = new THREE.PerspectiveCamera(
    // field of view, vertical fov in degrees
    35,
    // aspect ratio. for now it's square enough
    1,
    // nearest from camera things get rendered
    .1,
    // furthest from camera that things get rendered
    500
);
// set camera position
camera.position.set(20, 15, 25); //up, left, in front

// orbit controls: drag, wheel, right-drag to pan, pinch on touch
// far better than what we had previously with css
// move camera around the target, keep pointed at it
// https://threejs.org/docs/#OrbitControls
const controls = new OrbitControls(camera, renderer.domElement);
// how fast it rotates if autoRotate is true. for the auto spin feature
controls.autoRotateSpeed = 2; // default 30sec per orbit @ 60fps
// damping is that it keeps sort of going after let go. inertia
controls.enableDamping = true;
controls.dampingFactor = .08; // a little more than default of .05
controls.minDistance = 12; // dont wanna zoom inside the laptop
controls.maxDistance = 70; // don't wanna go too far out
// max angle for orbiting vertically, range is [0, Math.PI] radians
controls.maxPolarAngle = Math.PI * .5; // ninety degrees open

// method
controls.listenToKeyEvents(sceneEl); // get inputs like arrow keys from scene el

// save & update
controls.update();
controls.saveState();

/* lights: MeshStandardMaterial needs lights
   ambient light lights it all equaly
   directional light is like the sun: rays from one direction, make top faces bright compared to sides */
// https://threejs.org/docs/?q=light#AmbientLight
scene.add(new THREE.AmbientLight(0xffffff, 1.2)); // pure white
// https://threejs.org/docs/?q=light#DirectionalLight
const directionalLight = new THREE.DirectionalLight(0xffffff, 2.5); // pure white, but more intense
directionalLight.position.set(20, 15, 25); //would it work from the camera's POV?
scene.add(directionalLight);

// grid floor to orient, bring that blueprint look: https://threejs.org/docs/?q=grid#GridHelper
const floor = new THREE.GridHelper(60, 60, 0xffffff, 0xffffff); //size, divisions, color of center line, color of lines of grid. pure white for now
floor.position.y = -1.5; // below the chassis
floor.material.transparent = true;
floor.material.opacity = .5;
scene.add(floor);
