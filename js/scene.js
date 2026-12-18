import {resolveBuild, estimateWatts} from "./scoring.js";
import {calculatePrice} from "./pricing.js";

/* three js imports */
import * as THREE from "three";
import {OrbitControls} from "three/addons/controls/OrbitControls.js";
import {CSS2DRenderer, CSS2DObject} from "three/addons/renderers/CSS2DRenderer.js";

/* constants */
const sceneEl = document.getElementById("scene");
const laptopEl = document.getElementById("laptop");
const explodeBut = document.getElementById("toggle-explode");
const spinBut = document.getElementById("toggle-spin");
const resetViewBut = document.getElementById("reset-view");
const lidInput = document.getElementById("lid");
