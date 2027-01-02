// The graphics card draws the scene. Without WebGL 2 the processor does, as before.
import {renderer as processor} from './render.js';
import {renderer as card} from './render-gpu.js';
export const renderer=canvas=>card(canvas)??processor(canvas);
