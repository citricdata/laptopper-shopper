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
const labelsBut = document.getElementById("toggle-labels");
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

// shared building blocks
// blocks are geometry and material, shape & look
// use box geometry: https://threejs.org/docs/?q=Box#BoxGeometry
const UNIT_BOX = new THREE.BoxGeometry(1,1,1); // initial value

// get ouline of box drawn as lines. also shared, all boxes with same outline
// https://threejs.org/docs/?q=edges#EdgesGeometry
const UNIT_EDGES = new THREE.EdgesGeometry(UNIT_BOX);
const LINES = new THREE.LineBasicMaterial({color: COLORS.line}); // the cyan type color
// deck outline needs its own material. fades when layers are pushed together
const DECK_LINES = new THREE.LineBasicMaterial({color: COLORS.line, transparent: true});

// draws the outline of mesh, adds a line segments object as the child
// children inherit everything, so outlien follows box
function addEdges(mesh, material = LINES) {
    const edges = new THREE.LineSegments(UNIT_EDGES, material);
    // raycasting would otherwise treat them clickable, steal clicks. replace with one doing nothing
    edges.raycast = () => {};
    mesh.add(edges);
}

// see through cyan surface. 
// https://threejs.org/docs/?q=meshb#MeshBasicMaterial
function blueprintMaterial(opacity) {
    return new THREE.MeshBasicMaterial({color: COLORS.line, transparent: true, depthWrite: false,});
    // ignores lights. good for plates and decorations
}

// convert box from css into three js numbers
// difference: css from corner, three js by center. top is the back edge, so -z. half the plate, move origin from corner to middle
// plate should be 560 & 380, so half of that is 280 and 190. origin is this middle
// center is (x, z), size is (w, d) in worlde units (hence mutliplying by K)
function css(left, top, w, d) {
    return {
        x: (left + w/2 - 280) * K,
        z: (top + d/2 - 190) * K,
        w: w * K,
        d: d * K,
    }
}

/* slot by slot 
    one slot = one category
    ram & storage are mor e complex, multiple things. 
    but highlight = recolr all materials at once
*/

const slots = {};
for (const name of ["cpu", "gpu", "ram", "storage", "display"]) {
    slots[name] = {
        // filled in as parts are added
        materials: [],
        meshes: [],
        // resting emissive. display is a tad bit brighter than the others
        baseEmissive: name === "display" ? 0x0f4a7a : 0x06263f, // #0f4a7a, #06263f
        hover: false,
        selected: false,
        severity: null, // null, warn or bad, null and bad have their colors
    };
}

// MeshStandardMaterial reacts to light and does emissives. use for highlighting.
// one simple property to change, kind of nice
// unlike ___basic____ standard reacts to lights. ___basic______ ignores all lights, it's more uniform
// https://threejs.org/docs/?q=meshsta#MeshStandardMaterial
function newPartMaterial(slot) {
    const material = new THREE.MeshStandardMaterial({
        color: COLORS.body,
        emissive: slots[slot].baseEmissive,
        emissiveIntensity: .5, // default is 1
        metalness: .25, // sort of closer to nonmetal
        transparent: true,
        opacity: .9,
    });
    slots[slot].materials.push(material); // register so we can apply it later
    return material;
}

// objects that need repositioning per frame
const boardParts = [];
// clickable objects
const pickables = [];

// next: create a box to sit on the component plate. use the unit box, slot
// THREE.Mesh function: https://threejs.org/docs/?q=mesh#Mesh
// mesh combines 3d shape with the material so we can actually render it...
function addBoardPart(slot, layout) {
    const mesh = new THREE.Mesh(UNIT_BOX, newPartMaterial(slot));
    mesh.userData = {slot, layout: {y0: 0, ...layout}, lift: 0};

    // start from size & place
    mesh.scale.set(layout.w, layout.h, layout.d);
    mesh.position.set(layout.x, 0, layout.z); // y = 0 as animating would compute height

    addEdges(mesh);
    scene.add(mesh);

        // add to all lists
    boardParts.push(mesh);
    pickables.push(mesh);
    slots[slot].meshes.push(mesh);
    return mesh;
}

// model ; built once, never again

// function to make plates, can't bleieve i forgot this earlier
function makePlate(opacity, lineMaterial = LINES) {
    const plate = new THREE.mesh(UNIT_BOX, blueprintMaterial(opacity));
    plate.scale.set(W, PLATE, D);
    addEdges(plate, lineMaterial);
    return plate;
}

// layers 1 & 2
const casePlate = makePlate(.07);
const boardPlate = makePlate(.07);
scene.add(casePlate, boardPlate);

// layer 3 is the keyboard. we can do 104 keys as one mesh, one draw call. do a 4x26
const keyMaterial = new THREE.MeshStandardMaterial({color: 0x2a7fb5, transparent: true, opacity: .8}); //color: #2a7fb5, blue
const padMaterial = new THREE.MeshStandardMaterial({color: 0x2a7fb5, transparent: true, opacity: .8}); // same for keypad
const deckPlate = makePlate(.07, DECK_LINES);
const deckGroup = new THREE.Group(); // 3js version of a list, everything in the list can be updated together.

const KEY_COLS = 26;
const KEY_ROWS = 4;
const keyArea = css(30, 36, 500, 190);
const cellW = keyArea.w/KEY_COLS;
const cellD = keyArea.d/KEY_ROWS;

// InstancedMesh to help us render many similar objects with different transofmrations. improve performance
// https://threejs.org/docs/?q=instancedmesh#InstancedMesh
const keys = new THREE.InstancedMesh(UNIT_BOX, keyMaterial, KEY_COLS * KEY_ROWS); // geometry | material | count
// scratch object to build key matrix
// https://threejs.org/docs/?q=object#Object3D
const scratch = new THREE.Object3D();
// 2d array time! our draw call. we can move around dummy instead of just manually calculating matrixes
for (let row = 0; row < KEY_ROWS; row++) {
    for (let col = 0; col < KEY_COLS; col++) {
        dummy.position.set(
            // start in top left corner, step across to center each key inside grid cell
            keyArea.x - keyArea.w / 2 + (col + .5) * cellW,
            // plate is .2 thick, put key slightly on top
            PLATE/2 + .05,
            // similar to x
            keyArea.z - keyArea.d / 2 + (row + .5) * cellD
        );
        // scale it. leave a 10% gap, set height to .15
        dummy.scale.set(cellW * .9, .15, cellD * .9);
        // save them
        dummy.updateMatrix();
        // save to a flat index inside instancedMesh
        keys.setMatrixAt(row * KEY_COLS + col);
    }
}
// allows us to make changes in the future
keys.instanceMatrix.needsUpdate = true;

// next is the keypad, should be more simple as it's just 1 pad
const padBox = css(210, 250, 140, 90);
const pad = new THREE.Mesh(UNIT_BOX, padMaterial);
pad.scale.set(padBox.w, .06, padBox.d); // make it less y, thinner
pad.position.set(padBox.x, PLATE/2 + .05, padBox.z); // same y as the keys should work

// keep everything in the deck together
deckGroup.add(deckPlate, keys, pad);
scene.add(deckGroup);

// if layers are pushed together, the deck sits right over them nad would hide them. 
// fades: later multiply their opacity by a fade factor in the animating
const deckFades = [
    [deckPlate.material, .07],
    [DECK_LINES, 1], // this one stays full opacity
    [keyMaterial, .8],
    [padMaterial, .5], // a little less than the keys
];

/* CONFIGURABLE PARTS TIME!!! */
// size doesn't matter, updateScene() will overwrite layouts when ui.js calls it
const parts = {
    cpu: addBoardPart("cpu", {...css(40,40,78,78), h: .4}),
    gpu: addBoardPart("gpu", {...css(190,40,126,90), h: .4}),
    ssd: addBoardPart("storage", {...css(230,196,190,40), h:.2}),
};

// ram: two stick-shaped boxes. if build is one stick then the second is a faint slot
const ramSticks = [
    addBoardPart("ram", {...css(44,194,152,25), h:.22}),
    addBoardPart("ram", {...css(44,223,152,25), h:.22}),
];


// four memory chips to be on the ssd. ssd height is .2
// depending on capacity updateScene will show from 1 to four, hide the rest. 
// clicking on them leads to storage.
// separate meshes, ssd mesh has different scale, avoid distortion
const ssdChips = Array.from({length: 4}, (_, i) => 
    addBoardPart("storage", {...css(236+ i*18, 205, 12, 18), h: .24, y0: .2})
);

/* DECORATIONS */
// battery: handled by same animation, but slot is null so it's not highlighted or clickable
const batteryLayout = {y0: 0, ...css(40, 280, 480, 70), h:.35};
const battery = new THREE.Mesh(UNIT_BOX, blueprintMaterial(.1));
battery.userData = {slot: null, layout: batteryLayout, lift: 0};
battery.scale.set(batteryLayout.w, batteryLayout.h, batteryLayout,d);
battery.position.set(batteryLayout.x, 0, batteryLayout.z); // zero y
addEdges(battery);
scene.add(battery);
boardParts.push(battery);

// the fan. ring & 8 blades. rotating group would spin everything on it
const fan = new THREE.Group();

// lets put everything in a bare block to avoid chaos
{
    // all the fan work
    const ring = new THREE.Mesh(
        // https://threejs.org/docs/?q=ringgeo#RingGeometry
        new THREE.RingGeometry(1.25, 1.5, 50), // innerRadius, outerRadius, segments
        new THREE.MeshBasicMaterial({color: COLORS.line, side: THREE.DoubleSide, transparent: true, opacity: .6})
    );

    ring.rotation.x = -Math.PI / 2; // rotate -90 degrees, clockwise, flat on floor
    fan.add(ring);

    const bladeMaterial = new THREE.MeshStandardMaterial({color: COLORS.body});
    for (let i = 0; i < 8; i++) {
        const angle = (i/8) * Math.PI / 2; // make it evenly spaced around the circle...
        const blade = new THREE.Mesh(UNIT_BOX, bladeMaterial);
        blade.scale.set(1.1, .05, .4); // long, flat, thin
        // put the blade's center .7 units from the hub, in angle direction
        blade.position.set(Math.cos(angle) * .7, 0, Math.sin(angle) * .7);
        // god i hate math
        // rotating around y by -angle will turn the blade's long axis to point outward
        blade.rotation.y = -angle;
        fan.add(blade);
    }
}

const fanSpot = css(400, 40, 120, 120);
fan.position.set(fanSpot.x, 0, fanSpot.z); // once again y is set in an animate function
scene.add(fan);



// TIME FOR THE LID!!!
// objects rotate around origin; empty group with origin that is the hinge line. 
// put the lid panel inside it, but offest upward. rotate the group
const lidPivot = new THREE.Group();
lidPivot.position.z = -D / 2; // back edge
scene.add(lidPivot);

// lid body. y position is LID_H / 2. stands on the hinge line instead of being centered on it
const lidPanel  = new THREE.Mesh(UNIT_BOX, blueprintMaterial(.08));
lidPanel.scale.set(W, LID_H, PLATE);
lidPanel.position.y = LID_H/2;
addEdges(lidPanel);
lidPivot.add(lidPanel);

// hinge is a cylinder along the hinge line... cylinders born standing up so we rootate 90 degrees along z
// https://threejs.org/docs/#CylinderGeometry
const hinge = new THREE.Mesh(
    new THREE.CylinderGeometry(.18, .18, W-2, 16), // top radius, bottom radius, heihgt, radial segments
    new THREE.MeshBasicMaterial({color: COLORS.line, transparent: true, opacity: .5})
);
hinge.rotation.z = Math.PI/2;
lidPivot.add(hinge);

// display's pixel grid. instead of hundreds of lines we can draw one square, use it as a texture, repeat it many times
// repeat it N times. bigger N means greater resolution, finer? updateScene changes it based on display
function makeGridTexture() {
    const canvas = document.createElement("canvas"); // off-screen 2D canvas
    // let's do 32x32 for now
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext("2d"); // CanvasRenderingContext2D https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D
    ctx.fillStyle = "#0f3f66"; // another strange blue returns
    ctx.fillRect(0, 0, 32 ,32);
    ctx.strokeStyle = "#6cc8ff"; // lighter blue for the border
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, 32, 32);

    // https://threejs.org/docs/?q=canvaste#CanvasTexture
    // allows us to create a texture from that canvas element
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping; // makes the tile infinite
    texture.wrapT = THREE.RepeatWrapping; // veritcally too
    // make brightness accurate, ordinary colors
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4; // keep lines crisp when veiwed
    return texture;
}

const displayTexture = makeGridTexture();
const displayMaterial = new THREE.MeshStandardMaterial({ // better real rendering vs basic
    // map is the color texture
    map: displayTexture,
    roughness: .4,
    transparent: true,
    opacity: .9,
    emissive: slots.display.baseEmissive,
    emissiveIntensity: .6,
});
slots.display.materials.push(displayMaterial); // higlighitng shall reach it

// glass: thin box on the lid's front face. facing viewer, +z. child of lidPivot so it swings with the lid.
const displayMesh = new THREE.Mesh(UNIT_BOX, displayMaterial);
displayMesh.scale.set( W - .6, LID_H - .6, .06);
displayMesh.position.set(0, LID_H/2, PLATE/2+.05);
displayMesh.userData = { slot: "display" }; // confirm that it is interactive, keep that metadata
addEdges(displayMesh);
lidPivot.add(displayMesh); // swings with the lid, child as mentioned above
pickables.push(displayMesh); // clickable :)
slots.display.meshes.push(displayMesh); // higlightable.... and still moves with the lid


/* LABELS: HTML IN A 3D SCENE */
// use CSS2DObject. wraps a normal div. child of 3d object, label Renderer to keep it like that. text stays crisp, styled with css (.label)
// connctes to 3d vecotr: https://threejs.org/docs/?q=vector3#Vector3
const labels = {};

// function to add labels
// offset is the parents local space. 
function addLabel(key, parent, offset) {
    const element = document.createElement("div");
    element.className = "label";
    element.innerHTML = "<b></b><span></span><i></i>"; //tag, name, optional small detail

    // https://threejs.org/docs/#CSS2DObject
    const object = new CSS2DObject(element);
    object.position.copy(offset); // copy coords
    parent.add(object);

    const [tag, name, meta] = element.children;
    labels[key] = {tag, name, meta};
}

function setLabel(key, tag, name, meta = "") {
    labels[key].tag.textContent = tag; // safer than innetr html
    labels[key].name.textContent = name;
    labels[key].meta.textContent = meta; // the empty <i> hide themselves via css
}

addLabel("cpu", parts.cpu, new THREE.Vector3(0, .5, 0));
addLabel("gpu", parts.gpu, new THREE.Vector3(0, .5, 0));
addLabel("ram", ramSticks[0], new THREE.Vector3(0, .5, 0));
addLabel("storage", parts.ssd, new THREE.Vector3(0, .5, 0));
addLabel("display", displayMesh, new THREE.Vector3(0, 0, .6)); // .6, just in front of the glass
addLabel("battery", battery, new THREE.Vector3(0, .5, 0));
setLabel("battery", "BATTERY", "Not configurable"); // static; never updated again


// highlight state
// each slot has: hover, selected, severity

// tuyrn flags into color && lift. if several are true priority is: selected bad warn hover rest
function applyState(name) {
    const slot = slots[name];

    let emissive = slot.baseEmissive; // from line 199: baseEmissive: name === "display" ? 0x0f4a7a : 0x06263f, // #0f4a7a, #06263f
    if (slot.hover) emissive = hover_emissive;
    if (slot.severity === "warn") emissive = COLORS.warn;
    if (slot.severity === "bad") emissive = COLORS.bad;
    if (slot.selected) emissive = COLORS.accent;
    // in reverse order to override

    for (const material of slot.materials) material.emissive.setHex(emissive);

    // hovered/seleced => float up
    // use animate function for support later
    // display doesn't lift tho, as its attached
    const lifted = name !== "display" && (slot.hover || slot.selected);
    for (const mesh of slot.meshes) mesh.userData.lift = lifted ? LIFT:0;
}

let hoveredSlot = null;
function setHover(name) {
    // function to call applyState throughotu
    if (name === hoveredSlot) return; // nothing changed, skip

    if (hoveredSlot) {
        slots[hoveredSlot].hover = false;
        applyState(hoveredSlot);
    }
    hoveredSlot = name;
    if (name) {
        slots[name].hover = true;
        applyState(name);
    }
    renderer.domElement.style.cursor = name ? "pointer" : ""; // if name has a truthy value then cursor becomes pointer
}

// selected, dropdown has keyboard focus. only one at a time
function setSelected(name) {
    for (const [key, slot] of Object.entries(slots)) {
        const selected = key === name;
        if (slot.selected !== selected) { //only update slots wiht actually flipped states
            slot.selected = selected;
            applyState(key);
        }
    }
}

const SEVERITY_RANK = {warn: 1, bad: 2}; // info not needed as it doesnt highlight

// look at all the findings and give the worst problem that involves it.
// see scoring.js
function markProblems(findings) {
    const worst = {}; // slot name => warn or bad

    for (const finding of findings) {
        // only those that cost points, only warn/bad severities
        if (finding.penalty === 0 || !(finding.severity in SEVERITY_RANK)) continue;

        for (const slot of finding.involves ?? []) {
            const current = SEVERITY_RANK[worst[slot]] ?? 0; // 0 if the slot has nothing yet
            if (current < SEVERITY_RANK[finding.severity]) worst[slot] = finding.severity;
        }
    }

    // write the result into every slot
    // including clearing those with no longer problems
    for (const name of Object.keys(slots)) {
        slots[name].severity = worst[name] ?? null;
        applyState(name);
    }
}



// MOTION STATTETETTETETETE
// For each animated value there is a current value and a target. buttons and sliders change target; animate moves current toward target a little each frame
// replaces css transitions
const motion = {
    explode: EXPLODED,      // gap between layers
    explodeTarget: EXPLODED,
    lid: 15,    // current lid angle in degrees
    lidTarget: 15,
    fanSeconds: 2, // seconds per rev
}



// updateScene: called by uijs after every change
// changes targets & flags
/* paramters:
    build: IDs of cpu, gpu, etc. in a {} list
    result = object from scoreBuild() with {score, label, findings}
*/
function updateScene(build, result) {
    // turn IDs into full part objects
    const {cpu, gpu, ram, storage, display} = resolveBuild(build);
    const watts = estimateWatts(build); // from scoring.js

    // make cpu bigger and thicker with every tier
    const cpuSize = 70 + cpu.tier * 8;
    // .assign(a,b,c) copies properties of b and c into a object in place, same one render loop reads
    Object.assign(parts.cpu.userData.layout, css(40, 40, cpuSize, cpuSize), {h: .3 + cpu.tier * .06}); // final part to make it thicker
    setLabel("cpu", "CPU", cpu.name);

    // gpu is the same idea. keep top left corner put
    Object.assign(parts.gpu.userData.layout,
        css(190, 40, 110 + gpu.tier*16, 80 + gpu.tier*10),
        {h: .35 + gpu.tier * .07}
    );
    setLabel("gpu", "GPU", gpu.name);

    // ram: 8gb is one stick, otherwise it's two matched sticks
    const stickCount = ram.gb === 8 ? 1 : 2;
    ramSticks.forEach((stick, index) => {
        const filled = index < stickCount;
        stick.material.opacity = filled ? .9  : .15; // empty slot is more faded
        stick.material.color.setHex(filled ? COLORS.good : COLORS.body); // occupied = green :)
    });
    setLabel("ram", "MEMORY", ram.name, `${stickCount} x ${ram.gb / stickCount}GB`);

    // storage: 1 chip for doubling of capacity. use log2
    const chipCount = Math.round(Math.log2(storage.gb/256)) + 1;
    ssdChips.forEach((chip, index) => {chip.visible = index < chipCount;}); // unlike ram just don't show the extra possible chips
    setLabel("storage", "STORAGE", storage.name);

    // display: high res = finer grid
    // columns = how many times it repeats; rows = columns scaled by aspect ratio so it's squares
    const columns = 10 + display.gpuDemand * 5; // use gpu demand as we don't have a numeric way for this
    displayTexture.repeat.set(columns, columns * (displayMesh.scale.y / displayMesh.scale.x));
    setLabel("display", "DISPLAY", display.name, `${display.hz}Hz needs GPU tier ${display.gpuDemand}+`); // providing adtl. detail

    // color problems from score.js info
    markProblems(result.findings);

    // fan idea; hotter build = faster spin
    motion.fanSeconds = Math.max(0.35, 2.6 - watts / 130); // make sure it can't go over .35 seconds

    // accessibility
    sceneEl.setAttribute("aria-label", `3D diagram: ${cpu.name}, ${gpu.name}, ${ram.name}, ${storage.name}, ${display.name}.`);

    // title block, plain HTML in the bottom right corner
    document.getElementById("tb-watts").textContent = `${watts} W`;
    document.getElementById("tb-price").textContent = `$${calculatePrice(build)}`;
    document.getElementById("tb-score").textContent = `${result.score}/100`;
}

// picking, parts under the mouse
// raycasting: shooting invisible ray from the camera through mouse, into the scene to see what it hits
// https://threejs.org/docs/?q=rayca#Raycaster for THREE.Raycaster
// on the other hand the mouse is 2d so we have use Vector2 https://threejs.org/docs/?q=vector2#Vector2

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2(); // reuse every call

// returning the slot name, or null (if the mouse isn't over a part)
function pickSlot(event) {
    const rect = renderer.domElement.getBoundingClientRect(); // get the exact size & on-screen position of canvas el

    // ray needs normalized coordinates. x and y from -1 to +1, y points up
    pointer.set( ((event.clientX - rect.left) / rect.width) * 2 - 1  ,  -((event.clientY - rect.top) / rect.height) * 2 + 1); 
    // normalize between 0 and 1, and then double so it's between 0 and 2, then -1 for x and +1 for y

    raycaster.setFromCamera(pointer, camera);

    // only test objects in pickables. not children.
    // results are nearest first, the one you're visually clicking on
    const [nearest] = raycaster.intersectObjects(pickables, false); // false as it's not recursive, it's one time. only searching for pickables
    // doing [] around nearest returns the first item in the array the function would return

    return nearest ? nearest.object.userData.slot : null; // if nearest isn't truthy it returns null
}

// CLICK vs DRAG
// orbit controls uses same mouse gesture for orbiting.
// we remember where press started, only count as click if the pointer didn't move a lot
let pressedAt = null;
function handlePointerDown(event) {
    pressedAt = {x: event.clientX, y: event.clientY};
}

function handlePointerUp(event) {
    if (!pressedAt) return;
    
    // find the distance between start and end
    const moved = Math.hypot(event.clientX - pressedAt.x, event.clientY - pressedAt.y);
    
    pressedAt = null;

    if (moved > 5) return; // it was an orbit drag if > 5 pixels, not a click

    // real click: send keyboard focus to matching dropdown in the sidebar
    // focus event lights the part up (set up in InitScene)
    const slot = pickSlot(event);
    if (slot) document.querySelector(`select[data-type="${slot}"]`)?.focus();
}

function handlePointerMove(event) {
    if (event.buttons !== 0) return; // button is held = user is dragging; leave
    setHover(pickSlot(event));
}

//RENDER LOOP TIME
// animate before next screen repaint. 60fps possible?
// everything changing over time is here
// https://threejs.org/docs/?q=Vector3#Vector3

const target = new THREE.Vector3(); // scratch object, reuse every frame
const targetScale = new THREE.Vector3(); // making a new one every 1/60th of a sec would be wasting
let lastTime = 0;

function animate(time) {
    requestAnimationFrame(animate); // schedules the function to run right before next repaint, sync updates with refresh rate

    // time is a timestamp in milliseconds. dt = seconds since last frame
    const dt = Math.min((time - lastTime) / 1000, .1); // .1 so if it's in the background, first frame back doesn't leap
    lastTime = time;

    // easing factor: each frame moves it fraction of remaining distance
    // fast at first, slow as it arrives.
    // use exp instead of fixed number, make speed independent of frame rate
    const k = REDUCED_MOTION ? 1 : 1 - Math.exp(-dt * 10); // reduced motion means k = 1, just go to the target straight

    // current += (target - current) * k
    motion.explode += (motion.explodeTarget - motion.explode) * k;
    motion.lid += (motion.lidTarget - motion.lid) * k;

    // make layers rise with the explode gap `e` (see layer stack)
    const e = motion.explode;
    boardPlate.position.y = e;
    deckGroup.position.y = e * 2;
    lidPivot.position.y = e * 3;

    // rotation uses radians. positive lid angle is leaning back (toward -z)
    // in 3js right handed system, that is a negative rotation, so we have to reverse
    lidPivot.rotation.x = -THREE.MathUtils.degToRad(motion.lid);

    // every board part: ease position and size toward its layout
    const boardTop = e + PLATE/2; // y of the top surface of the component plate
    for (const mesh of boardParts) {
        const {layout, lift} = mesh.userData;

        // height of part's center. plate surace + any extra elevation used by ssd chps + half own height + hover/select lift
        target.set(layout.x, boardTop + layout.y0 + layout.h / 2 + lift, layout.z);
        // move mesh toward target by closing fraction k. use lerp
        mesh.position.lerp(target, k);

        targetScale.set(layout.w, layout.h, layout.d);
        mesh.scale.lerp(targetScale, k);
    }

    // fan sits on the plate and spins
    fan.position.y = boardTop + .15;
    if (!REDUCED_MOTION) {
        // 2pi radians per turn / seconds per turn = radians per second, times the frequency
        fan.rotation.y += ((Math.PI * 2) / motion.fanSeconds) * dt;
    }

    // fade the deck as the layers come together
    // fade: 1 when full exploded, .2 when assembled so the parts under still stay visible
    const fade = .2 + .8 * clamp((e - ASSEMBLED) / (EXPLODED - ASSEMBLED), 0, 1);
    for (const [material, base] of deckFades) material.opacity = base * fade;

    controls.update(); // needed every frame for damping  and auto-rotate

    // finally it's time to render!
    // render 3d scene onto the canvas
    renderer.render(scene, camera);
    // position labels
    labelRenderer.render(scene, camera);
}  

// keep everything in step with the size of the stage, resize
function resize() {
    const width = sceneEl.clientWidth;
    const height = sceneEl.clientHeight;
    if (width === 0 || height === 0) return; // hidden/collapsed. nothing to size

    renderer.setSize(width, height);
    labelRenderer.setSize(width, height);

    // get aspect ratio
    camera.aspect = width/height;

    // on narrow screens like phones, a normal fov would crop the sides of laptop. widen fov until it fits.
    //https://threejs.org/docs/?q=perspectivecamera#PerspectiveCamera 
    camera.fov = camera.aspect >= 1.2 ? 35 : clamp(35 * (1.2/camera.aspect), 35, 70);
    camera.updateProjectionMatrix(); // req after changing aspect or fov
}


// wiring and starting, called once by ui.js

export function initScene() {
    const canvas = renderer.domElement;

    // mouse: hover highlighting and click-to-select
    canvas.addEventListener("pointerdown", handlePointerDown);
    canvas.addEventListener("pointerup", handlePointerUp);
    canvas.addEventListener("pointermove", handlePointerMove);
    canvas.addEventListener("pointerleave", () => setHover(null));

    // keyboard focus: when a dropdown in the sidebar gets focus, light up its part
    // `event.target.dataset?.tpe` reads data-type attribute ui.js puts on <selec>
    // elements without it are undefined, turns into nothing selected
    document.addEventListener("focusin", (event) => setSelected(event.target.dataset?.type ?? null));
    document.addEventListener("focusout", () => setSelected(null));

    // everything in the toolbar. aria-pressed stores on/off state. also what css styles and readers announce
    explodeBut.addEventListener("click", () => {
        const exploded = explodeBut.getAttribute("aria-pressed") !== "true"; // flip
        explodeBtn.setAttribute("aria-pressed", String(exploded));
        motion.explodeTarget = exploded ? EXPLODED : ASSEMBLED; // set target, loop eases
    });

    spinBut.addEventListener("click", () => {
        controls.autoRotate = !controls.autoRotate; // Orbit Controls does the spinning itself, no need to do anything
        // 
        spinBut.setAttribute("aria-pressed", String(controls.autoRotate));
    });

    labelsBut.addEventListener("click", () => {
        const show = labelsBut.getAttribute("aria-pressed") !== "true"; // get the reverse
        labelsBut.setAttribute("aria-pressed", String(show));
        labelRenderer.domElement.hidden = !show; // either show or hide
    });

    resetViewBut.addEventListener("click", () => {
        controls.reset(); // back to the saved view from the start
    });

    lidInput.addEventListener("input", () => {
        motion.lidTarget = Number(lidInput.value); // input values are strings, convert
    });

    // size all now, again whenever stage changes size
    resize();
    // https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserver
    new ResizeObserver(resize).observe(sceneEl);

    requestAnimationFrame(animate); // start the loop
}
