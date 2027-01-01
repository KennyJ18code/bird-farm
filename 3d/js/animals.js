/*
  ================================================================
   animals.js — FOUR LEGS AND A TAIL
  ================================================================
  Cows, horses, goats, sheep, bison, dogs, cats, foxes: under the coat
  they're all built the same way. SHAPES holds the measurements (in
  meters) and makeAnimal() builds one: a smooth skin stretched over
  bones, then a coat painted by tiny math: patches, belts, socks, spots.

  Each body "ring" is  [z, y, half width, up, down, neck]
     z = how far forward,  y = how high the middle is,
     neck = 0 on the body, 1 at the bottom of the neck, 2 at the top
  Each leg ring is     [y, z, half width, half depth]
*/
import * as THREE from "../lib/three.module.js";
import { shared } from "./land.js";
import { TAU, clamp, lerp, damp, smooth, seeded } from "./world.js";
import { V3 } from "./kit.js";

export const SHAPES = {
  horse: {
    body: [[-0.8, 1.2, 0.05, 0.06, 0.06, 0], [-0.77, 1.2, 0.15, 0.16, 0.18, 0], [-0.66, 1.19, 0.235, 0.26, 0.27, 0], [-0.48, 1.18, 0.275, 0.3, 0.29, 0], [-0.22, 1.15, 0.265, 0.27, 0.29, 0], [0.05, 1.12, 0.275, 0.265, 0.32, 0], [0.28, 1.13, 0.265, 0.32, 0.35, 0], [0.44, 1.17, 0.225, 0.32, 0.34, 0.1], [0.56, 1.25, 0.172, 0.295, 0.31, 0.45], [0.68, 1.39, 0.132, 0.262, 0.24, 0.85], [0.78, 1.53, 0.11, 0.222, 0.19, 1.2], [0.86, 1.67, 0.096, 0.176, 0.155, 1.6], [0.92, 1.78, 0.085, 0.122, 0.125, 2], [0.945, 1.83, 0.05, 0.06, 0.06, 2]],
    head: [[0.875, 1.84, 0.045, 0.045, 0.06], [0.92, 1.8, 0.084, 0.072, 0.135], [1.0, 1.715, 0.094, 0.077, 0.16], [1.08, 1.625, 0.075, 0.067, 0.112], [1.16, 1.535, 0.054, 0.056, 0.07], [1.225, 1.46, 0.053, 0.054, 0.06], [1.265, 1.415, 0.049, 0.048, 0.054], [1.285, 1.395, 0.02, 0.02, 0.025]],
    front: { x: 0.14, up: [0.98, 0.37], low: [0.52, 0.4], hoof: [0.15, 0.39], r: [[1.12, 0.36, 0.1, 0.16], [0.95, 0.38, 0.085, 0.125], [0.8, 0.39, 0.062, 0.08], [0.6, 0.395, 0.048, 0.055], [0.52, 0.4, 0.052, 0.055], [0.44, 0.395, 0.04, 0.044], [0.3, 0.39, 0.034, 0.04], [0.17, 0.39, 0.044, 0.048], [0.1, 0.41, 0.037, 0.04], [0.07, 0.425, 0.05, 0.055], [0, 0.44, 0.064, 0.072]] },
    hind: { x: 0.15, up: [1.05, -0.55], low: [0.5, -0.705], hoof: [0.15, -0.67], r: [[1.2, -0.56, 0.12, 0.2], [1.0, -0.56, 0.11, 0.19], [0.85, -0.57, 0.08, 0.13], [0.7, -0.63, 0.058, 0.08], [0.58, -0.695, 0.045, 0.065], [0.5, -0.71, 0.046, 0.06], [0.42, -0.7, 0.038, 0.05], [0.28, -0.68, 0.035, 0.043], [0.17, -0.67, 0.045, 0.05], [0.1, -0.65, 0.038, 0.042], [0.07, -0.635, 0.05, 0.055], [0, -0.62, 0.062, 0.068]] },
    eye: [0.082, 1.752, 1.0, 0.021], ear: [0.045, 1.885, 0.905, 0.035, 0.15, 0.12, -0.15], neck: [[0.46, 1.16], [0.74, 1.47], [0.91, 1.8]], tail: [-0.78, 1.33], graze: [1.12, 0.62, -0.55], stride: 1.5, back: 1.47, muzzle: 0.02,
  },
  cow: {
    body: [[-0.88, 1.18, 0.06, 0.08, 0.08, 0], [-0.855, 1.18, 0.18, 0.19, 0.2, 0], [-0.74, 1.16, 0.262, 0.255, 0.27, 0], [-0.5, 1.12, 0.3, 0.27, 0.33, 0], [-0.15, 1.06, 0.345, 0.31, 0.4, 0], [0.2, 1.04, 0.33, 0.33, 0.42, 0], [0.45, 1.06, 0.27, 0.33, 0.4, 0], [0.62, 1.11, 0.2, 0.27, 0.34, 0.3], [0.78, 1.2, 0.15, 0.2, 0.26, 0.8], [0.92, 1.28, 0.122, 0.155, 0.19, 1.3], [1.04, 1.35, 0.105, 0.12, 0.14, 1.9], [1.1, 1.38, 0.06, 0.06, 0.07, 2]],
    head: [[1.0, 1.46, 0.05, 0.04, 0.07], [1.05, 1.42, 0.105, 0.07, 0.12], [1.14, 1.34, 0.115, 0.08, 0.13], [1.24, 1.24, 0.092, 0.073, 0.1], [1.31, 1.16, 0.08, 0.068, 0.078], [1.37, 1.1, 0.084, 0.072, 0.074], [1.405, 1.065, 0.078, 0.066, 0.066], [1.418, 1.052, 0.035, 0.03, 0.03]],
    front: { x: 0.17, up: [0.88, 0.42], low: [0.44, 0.445], hoof: [0.13, 0.44], r: [[1.0, 0.42, 0.1, 0.17], [0.85, 0.43, 0.09, 0.13], [0.7, 0.435, 0.068, 0.085], [0.5, 0.44, 0.055, 0.06], [0.44, 0.445, 0.06, 0.062], [0.37, 0.44, 0.046, 0.05], [0.25, 0.44, 0.04, 0.046], [0.15, 0.44, 0.05, 0.055], [0.09, 0.455, 0.045, 0.05], [0.07, 0.465, 0.06, 0.065], [0, 0.475, 0.07, 0.08]] },
    hind: { x: 0.175, up: [0.98, -0.6], low: [0.44, -0.735], hoof: [0.13, -0.71], r: [[1.1, -0.62, 0.13, 0.22], [0.9, -0.62, 0.12, 0.2], [0.75, -0.63, 0.085, 0.14], [0.62, -0.68, 0.062, 0.09], [0.5, -0.735, 0.05, 0.07], [0.44, -0.74, 0.052, 0.066], [0.36, -0.73, 0.043, 0.054], [0.24, -0.715, 0.04, 0.048], [0.15, -0.71, 0.05, 0.055], [0.09, -0.695, 0.045, 0.05], [0.07, -0.68, 0.06, 0.063], [0, -0.67, 0.068, 0.075]] },
    eye: [0.106, 1.39, 1.13, 0.022], ear: [0.1, 1.44, 1.03, 0.05, 0.17, 1.45, 0], neck: [[0.56, 1.1], [0.84, 1.22], [1.03, 1.38]], tail: [-0.87, 1.34], graze: [0.72, 0.42, -0.25], stride: 1.35, back: 1.38, muzzle: 0.05,
  },
  bison: {
    body: [[-0.95, 1.07, 0.05, 0.07, 0.07, 0], [-0.91, 1.07, 0.16, 0.17, 0.2, 0], [-0.75, 1.05, 0.24, 0.26, 0.3, 0], [-0.45, 1.05, 0.28, 0.33, 0.36, 0], [-0.1, 1.08, 0.33, 0.45, 0.42, 0], [0.2, 1.12, 0.36, 0.59, 0.48, 0], [0.42, 1.1, 0.34, 0.6, 0.5, 0], [0.6, 1.06, 0.29, 0.49, 0.46, 0.3], [0.76, 1.04, 0.24, 0.35, 0.38, 0.8], [0.9, 1.02, 0.2, 0.25, 0.3, 1.4], [1.0, 1.0, 0.14, 0.16, 0.2, 2], [1.04, 0.99, 0.06, 0.07, 0.08, 2]],
    head: [[0.92, 1.15, 0.08, 0.06, 0.1], [0.98, 1.08, 0.165, 0.12, 0.17], [1.07, 0.98, 0.175, 0.12, 0.18], [1.17, 0.85, 0.135, 0.1, 0.14], [1.23, 0.76, 0.112, 0.09, 0.11], [1.28, 0.7, 0.108, 0.088, 0.1], [1.31, 0.665, 0.098, 0.078, 0.088], [1.322, 0.65, 0.045, 0.035, 0.04]],
    front: { x: 0.17, up: [0.82, 0.42], low: [0.42, 0.44], hoof: [0.13, 0.43], r: [[0.95, 0.42, 0.13, 0.2], [0.78, 0.43, 0.12, 0.16], [0.62, 0.435, 0.09, 0.11], [0.48, 0.44, 0.068, 0.07], [0.42, 0.44, 0.06, 0.062], [0.34, 0.435, 0.046, 0.05], [0.24, 0.43, 0.042, 0.047], [0.15, 0.43, 0.052, 0.056], [0.09, 0.445, 0.047, 0.052], [0.07, 0.455, 0.062, 0.067], [0, 0.465, 0.072, 0.082]] },
    hind: { x: 0.16, up: [0.9, -0.62], low: [0.43, -0.745], hoof: [0.13, -0.72], r: [[1.05, -0.62, 0.12, 0.22], [0.85, -0.63, 0.11, 0.18], [0.7, -0.65, 0.08, 0.125], [0.58, -0.7, 0.06, 0.085], [0.48, -0.745, 0.048, 0.066], [0.43, -0.75, 0.05, 0.062], [0.35, -0.74, 0.042, 0.052], [0.24, -0.725, 0.04, 0.047], [0.15, -0.72, 0.049, 0.054], [0.09, -0.705, 0.045, 0.05], [0.07, -0.69, 0.058, 0.062], [0, -0.68, 0.066, 0.074]] },
    eye: [0.16, 1.0, 1.1, 0.021], ear: [0.15, 1.1, 0.99, 0.04, 0.12, 1.5, 0], neck: [[0.58, 1.05], [0.8, 1.03], [0.98, 1.03]], tail: [-0.93, 1.2], graze: [0.34, 0.2, 0.06], stride: 1.35, back: 1.66, muzzle: 0.05,
  },
  goat: {
    body: [[-0.42, 0.61, 0.03, 0.04, 0.04, 0], [-0.405, 0.61, 0.085, 0.095, 0.1, 0], [-0.32, 0.6, 0.122, 0.125, 0.14, 0], [-0.15, 0.58, 0.15, 0.13, 0.18, 0], [0.05, 0.57, 0.155, 0.135, 0.19, 0], [0.2, 0.58, 0.128, 0.145, 0.18, 0], [0.29, 0.61, 0.093, 0.125, 0.15, 0.3], [0.36, 0.68, 0.068, 0.095, 0.11, 0.8], [0.42, 0.77, 0.054, 0.072, 0.078, 1.4], [0.465, 0.85, 0.047, 0.052, 0.058, 1.9], [0.48, 0.88, 0.025, 0.03, 0.03, 2]],
    head: [[0.445, 0.905, 0.025, 0.02, 0.035], [0.475, 0.89, 0.05, 0.04, 0.06], [0.53, 0.85, 0.053, 0.044, 0.064], [0.585, 0.8, 0.04, 0.035, 0.046], [0.63, 0.76, 0.033, 0.029, 0.034], [0.655, 0.735, 0.029, 0.025, 0.029], [0.665, 0.725, 0.01, 0.01, 0.01]],
    front: { x: 0.08, up: [0.48, 0.2], low: [0.235, 0.212], hoof: [0.07, 0.21], r: [[0.56, 0.2, 0.05, 0.08], [0.45, 0.2, 0.04, 0.06], [0.36, 0.205, 0.028, 0.036], [0.27, 0.21, 0.022, 0.025], [0.235, 0.212, 0.025, 0.027], [0.2, 0.21, 0.019, 0.021], [0.13, 0.21, 0.016, 0.019], [0.08, 0.21, 0.021, 0.023], [0.05, 0.215, 0.018, 0.02], [0.035, 0.22, 0.024, 0.027], [0, 0.225, 0.028, 0.032]] },
    hind: { x: 0.085, up: [0.54, -0.28], low: [0.25, -0.36], hoof: [0.07, -0.345], r: [[0.62, -0.28, 0.06, 0.11], [0.5, -0.285, 0.055, 0.095], [0.42, -0.29, 0.04, 0.065], [0.34, -0.32, 0.028, 0.04], [0.28, -0.355, 0.021, 0.03], [0.25, -0.36, 0.022, 0.028], [0.2, -0.355, 0.018, 0.023], [0.13, -0.35, 0.016, 0.02], [0.08, -0.345, 0.021, 0.023], [0.05, -0.335, 0.018, 0.02], [0.035, -0.328, 0.024, 0.027], [0, -0.32, 0.027, 0.03]] },
    eye: [0.05, 0.868, 0.523, 0.0125], ear: [0.045, 0.9, 0.47, 0.024, 0.1, 1.3, 0.1], neck: [[0.25, 0.6], [0.39, 0.72], [0.465, 0.88]], tail: [-0.4, 0.69], graze: [1.05, 0.62, -0.45], stride: 0.75, back: 0.71, muzzle: 0.015,
  },
  sheep: {
    body: [[-0.44, 0.56, 0.05, 0.06, 0.06, 0], [-0.42, 0.56, 0.14, 0.14, 0.14, 0], [-0.3, 0.56, 0.195, 0.18, 0.18, 0], [-0.05, 0.55, 0.22, 0.19, 0.2, 0], [0.15, 0.56, 0.2, 0.19, 0.19, 0], [0.28, 0.59, 0.15, 0.17, 0.17, 0.3], [0.36, 0.66, 0.105, 0.13, 0.13, 0.9], [0.415, 0.74, 0.08, 0.1, 0.1, 1.6], [0.445, 0.79, 0.045, 0.05, 0.05, 2]],
    head: [[0.415, 0.85, 0.03, 0.022, 0.035], [0.445, 0.835, 0.055, 0.044, 0.06], [0.5, 0.795, 0.057, 0.048, 0.064], [0.555, 0.745, 0.044, 0.038, 0.048], [0.6, 0.7, 0.037, 0.032, 0.036], [0.625, 0.675, 0.031, 0.026, 0.03], [0.635, 0.665, 0.01, 0.01, 0.01]],
    front: { x: 0.085, up: [0.44, 0.17], low: [0.21, 0.182], hoof: [0.065, 0.18], r: [[0.52, 0.17, 0.05, 0.08], [0.41, 0.17, 0.042, 0.06], [0.32, 0.175, 0.03, 0.037], [0.245, 0.18, 0.024, 0.027], [0.21, 0.182, 0.026, 0.028], [0.18, 0.18, 0.02, 0.022], [0.12, 0.18, 0.018, 0.02], [0.075, 0.18, 0.022, 0.024], [0.05, 0.185, 0.019, 0.021], [0.035, 0.19, 0.025, 0.028], [0, 0.195, 0.029, 0.033]] },
    hind: { x: 0.095, up: [0.5, -0.28], low: [0.23, -0.35], hoof: [0.065, -0.335], r: [[0.58, -0.28, 0.065, 0.11], [0.46, -0.285, 0.055, 0.09], [0.38, -0.29, 0.04, 0.063], [0.31, -0.315, 0.029, 0.04], [0.26, -0.345, 0.022, 0.03], [0.23, -0.35, 0.023, 0.028], [0.18, -0.345, 0.019, 0.023], [0.12, -0.34, 0.017, 0.02], [0.075, -0.335, 0.022, 0.024], [0.05, -0.325, 0.019, 0.021], [0.035, -0.318, 0.025, 0.027], [0, -0.31, 0.028, 0.031]] },
    eye: [0.053, 0.815, 0.495, 0.0125], ear: [0.052, 0.845, 0.44, 0.022, 0.085, 1.45, 0], neck: [[0.24, 0.58], [0.35, 0.67], [0.435, 0.83]], tail: [-0.43, 0.66], graze: [1.0, 0.5, -0.4], stride: 0.7, back: 0.74, muzzle: 0.012,
  },
  dog: {
    body: [[-0.33, 0.43, 0.03, 0.04, 0.04, 0], [-0.315, 0.43, 0.07, 0.075, 0.08, 0], [-0.22, 0.42, 0.095, 0.1, 0.1, 0], [-0.05, 0.42, 0.09, 0.095, 0.095, 0], [0.1, 0.42, 0.105, 0.11, 0.14, 0], [0.2, 0.44, 0.095, 0.12, 0.13, 0.1], [0.27, 0.49, 0.072, 0.095, 0.1, 0.7], [0.32, 0.555, 0.062, 0.073, 0.08, 1.4], [0.345, 0.6, 0.045, 0.045, 0.05, 2]],
    head: [[0.3, 0.655, 0.03, 0.025, 0.035], [0.34, 0.648, 0.068, 0.052, 0.062], [0.395, 0.632, 0.07, 0.054, 0.064], [0.445, 0.607, 0.045, 0.035, 0.045], [0.485, 0.594, 0.038, 0.029, 0.037], [0.515, 0.588, 0.034, 0.026, 0.032], [0.527, 0.585, 0.015, 0.013, 0.015]],
    front: { x: 0.065, up: [0.36, 0.14], low: [0.2, 0.145], hoof: [0.045, 0.148], r: [[0.42, 0.14, 0.04, 0.065], [0.33, 0.145, 0.034, 0.048], [0.25, 0.145, 0.025, 0.03], [0.2, 0.145, 0.021, 0.024], [0.12, 0.145, 0.018, 0.021], [0.06, 0.15, 0.02, 0.023], [0.035, 0.162, 0.025, 0.034], [0, 0.17, 0.026, 0.038]] },
    hind: { x: 0.065, up: [0.38, -0.21], low: [0.15, -0.295], hoof: [0.045, -0.28], r: [[0.44, -0.21, 0.045, 0.085], [0.34, -0.215, 0.042, 0.072], [0.26, -0.225, 0.03, 0.045], [0.2, -0.265, 0.02, 0.028], [0.15, -0.295, 0.018, 0.024], [0.1, -0.29, 0.017, 0.02], [0.05, -0.28, 0.019, 0.022], [0.03, -0.265, 0.024, 0.033], [0, -0.258, 0.025, 0.037]] },
    eye: [0.042, 0.652, 0.437, 0.0105], ear: [0.055, 0.69, 0.33, 0.032, 0.1, 1.9, 0.35], neck: [[0.18, 0.46], [0.29, 0.53], [0.335, 0.62]], tail: [-0.325, 0.48], graze: [0.95, 0.5, -0.5], stride: 0.6, back: 0.53, muzzle: 0, paws: true,
  },
  cat: {
    body: [[-0.42, 0.4, 0.03, 0.03, 0.03, 0], [-0.4, 0.4, 0.07, 0.075, 0.075, 0], [-0.28, 0.395, 0.1, 0.1, 0.105, 0], [-0.08, 0.385, 0.094, 0.09, 0.105, 0], [0.1, 0.39, 0.092, 0.098, 0.11, 0], [0.2, 0.41, 0.088, 0.11, 0.11, 0.1], [0.28, 0.47, 0.078, 0.09, 0.09, 0.8], [0.33, 0.535, 0.072, 0.075, 0.075, 1.5], [0.36, 0.575, 0.05, 0.05, 0.05, 2]],
    head: [[0.315, 0.605, 0.035, 0.03, 0.035], [0.35, 0.608, 0.085, 0.074, 0.075], [0.41, 0.606, 0.102, 0.085, 0.084], [0.465, 0.598, 0.086, 0.07, 0.072], [0.5, 0.585, 0.055, 0.042, 0.05], [0.525, 0.579, 0.04, 0.027, 0.034], [0.54, 0.577, 0.018, 0.014, 0.018]],
    front: { x: 0.055, up: [0.33, 0.15], low: [0.18, 0.155], hoof: [0.04, 0.158], r: [[0.4, 0.15, 0.04, 0.062], [0.3, 0.155, 0.034, 0.046], [0.22, 0.155, 0.026, 0.031], [0.17, 0.155, 0.023, 0.026], [0.1, 0.155, 0.021, 0.024], [0.05, 0.16, 0.023, 0.027], [0.03, 0.172, 0.028, 0.038], [0, 0.178, 0.029, 0.042]] },
    hind: { x: 0.06, up: [0.35, -0.28], low: [0.13, -0.355], hoof: [0.04, -0.34], r: [[0.42, -0.28, 0.045, 0.085], [0.32, -0.28, 0.046, 0.078], [0.24, -0.29, 0.034, 0.052], [0.18, -0.325, 0.024, 0.033], [0.13, -0.355, 0.021, 0.027], [0.085, -0.35, 0.02, 0.024], [0.045, -0.34, 0.022, 0.026], [0.028, -0.322, 0.027, 0.038], [0, -0.315, 0.028, 0.042]] },
    eye: [0.047, 0.613, 0.494, 0.017], ear: [0.058, 0.668, 0.405, 0.05, 0.1, 0.34, 0.06], pointy: true, tinyNose: true, neck: [[0.19, 0.43], [0.29, 0.5], [0.345, 0.56]], tail: [-0.41, 0.44], graze: [0.95, 0.5, -0.5], stride: 0.55, back: 0.5, muzzle: 0, paws: true, sit: [0.72, 0.19],
  },
  bunny: {
    body: [[-0.51, 0.3, 0.06, 0.09, 0.09, 0], [-0.48, 0.3, 0.18, 0.18, 0.18, 0], [-0.3, 0.33, 0.255, 0.264, 0.255, 0], [-0.06, 0.33, 0.246, 0.246, 0.234, 0], [0.15, 0.33, 0.198, 0.198, 0.198, 0.1], [0.27, 0.39, 0.15, 0.168, 0.168, 0.7], [0.36, 0.465, 0.126, 0.138, 0.138, 1.5], [0.405, 0.525, 0.075, 0.09, 0.09, 2]],
    head: [[0.3, 0.615, 0.06, 0.06, 0.075], [0.36, 0.615, 0.126, 0.114, 0.12], [0.465, 0.594, 0.132, 0.111, 0.123], [0.555, 0.564, 0.105, 0.087, 0.099], [0.621, 0.54, 0.075, 0.063, 0.075], [0.651, 0.531, 0.03, 0.03, 0.03]],
    front: { x: 0.105, up: [0.27, 0.18], low: [0.15, 0.195], hoof: [0.054, 0.198], r: [[0.33, 0.18, 0.06, 0.09], [0.24, 0.18, 0.054, 0.066], [0.15, 0.195, 0.036, 0.042], [0.06, 0.204, 0.033, 0.039], [0.036, 0.222, 0.042, 0.06], [0, 0.234, 0.042, 0.066]] },
    hind: { x: 0.165, up: [0.3, -0.24], low: [0.15, -0.33], hoof: [0.054, -0.27], r: [[0.39, -0.24, 0.105, 0.18], [0.27, -0.225, 0.108, 0.18], [0.18, -0.255, 0.078, 0.12], [0.105, -0.3, 0.048, 0.066], [0.054, -0.24, 0.045, 0.105], [0.03, -0.18, 0.054, 0.165], [0, -0.165, 0.054, 0.174]] },
    eye: [0.123, 0.621, 0.45, 0.026], ear: [0.054, 0.696, 0.366, 0.051, 0.3, 0.14, -0.3], neck: [[0.18, 0.33], [0.3, 0.42], [0.375, 0.57]], tail: [-0.495, 0.39], tinyNose: true, graze: [0.7, 0.3, 0], stride: 0.8, back: 0.6, muzzle: 0, paws: true,
  },
};
const SUB = 3;       // extra rings squeezed in between, so everything's smooth
const B = { root: 0, n1: 1, n2: 2, head: 3, earL: 4, earR: 5, t1: 6, t2: 7, leg: 8 };
const cat = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
function refine(R, sub = SUB) { const out = []; for (let i = 0; i < R.length - 1; i++) for (let s = 0; s < sub; s++) { const t = s / sub, a = R[Math.max(0, i - 1)], b = R[i], c = R[i + 1], d = R[Math.min(R.length - 1, i + 2)]; out.push(b.map((_, k) => (k > 1 && k < 5 ? Math.max(0.004, cat(a[k], b[k], c[k], d[k], t)) : cat(a[k], b[k], c[k], d[k], t)))); } out.push(R[R.length - 1]); return out; }

// ---------- Bodies sculpted in Blender ----------
// Same bones, same measurements, but with real muscles, hooves and wool. (If they can't load, the simple bodies below still work.)
const sculpts = {};
export async function loadBeasts() {
  try {
    const [list, buf] = await Promise.all([fetch("tex/beasts.json").then((r) => r.json()), fetch("tex/beasts.bin").then((r) => r.arrayBuffer())]);
    for (const k in list) { const S = (sculpts[k] = {}); for (const q in list[k]) { const [t, at, n] = list[k][q]; S[q] = new { h: Int16Array, b: Int8Array, B: Uint8Array, H: Uint16Array }[t](buf, at, n); } }
  } catch (e) { console.warn("no sculpted animals, so using the simple ones", e); }
}
// ---------- The skin: lots of rings, sewn together ----------
class Skin {
  constructor() { this.p = []; this.n = []; this.t = []; this.bi = []; this.bw = []; this.ix = []; }
  get size() { return this.p.length / 3; }
  v(x, y, z, tag, b) { this.p.push(x, y, z); this.t.push(...tag); const [a, c, w] = b; this.bi.push(a, c, 0, 0); this.bw.push(1 - w, w, 0, 0); }
  // rings: [center, half width, up, down]; they face along the line through the centers
  loft(rings, sides, tag, bone, o = {}) {
    const start = this.size, n = rings.length, pts = rings.map((r) => r.c), tan = V3(), up = V3(), sq = o.square || 1;
    rings.forEach((r, i) => {
      tan.copy(pts[Math.min(n - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize(); up.set(0, tan.z, -tan.y); if (o.up) up.copy(o.up).addScaledVector(tan, -o.up.dot(tan)); up.normalize();
      for (let s = 0; s <= sides; s++) { const a = (s / sides) * TAU, sn = Math.sin(a), cs = Math.cos(a), X = Math.sign(sn) * Math.pow(Math.abs(sn), sq) * r.w, Y = Math.sign(cs) * Math.pow(Math.abs(cs), sq) * (cs > 0 ? r.u : r.d), k = o.bump ? 1 + o.bump(r, a, i / (n - 1)) : 1; const side = o.side || null; let x = r.c.x, y = r.c.y, z = r.c.z; if (side) { x += side.x * X * k + up.x * Y * k; y += side.y * X * k + up.y * Y * k; z += side.z * X * k + up.z * Y * k; } else { x += X * k; y += up.y * Y * k; z += up.z * Y * k; } this.v(x, y, z, tag(r, a, i / (n - 1)), bone(r)); }
    });
    for (let i = 0; i < n - 1; i++) for (let s = 0; s < sides; s++) { const a = start + i * (sides + 1) + s, b = a + sides + 1; this.ix.push(a, b, a + 1, a + 1, b, b + 1); } (this.seams = this.seams || []).push([start, n, sides]);
    { const q = rings[n - 1]; if (q.w > 0.0025) { const e = start + (n - 1) * (sides + 1), t = pts[n - 1].clone().sub(pts[n - 2]).normalize().multiplyScalar(Math.min(q.w, q.u) * 0.45).add(pts[n - 1]), m = this.size; this.v(t.x, t.y, t.z, tag(q, 0, 1), bone(q)); for (let i = 0; i < sides; i++) this.ix.push(e + i, m, e + i + 1); } }      // close the tip
  }
  // A lock of hair, a horn or an ear: a thin shape following some points
  strand(pts, w, d, tag, bone, sides = 5, side = null) { const c = new THREE.CatmullRomCurve3(pts), N = Math.max(3, (pts.length - 1) * 3), R = []; for (let i = 0; i <= N; i++) { const t = i / N, q = t * (w.length - 1), a = Math.floor(q), f = q - a, W = lerp(w[a], w[Math.min(w.length - 1, a + 1)], f), D = lerp(d[a], d[Math.min(d.length - 1, a + 1)], f); R.push({ c: c.getPoint(t), w: W, u: D, d: D, t }); } const T = pts[pts.length - 1].clone().sub(pts[0]).normalize(), S = side || V3(1, 0, 0).addScaledVector(T, -T.x).normalize(), U = V3().crossVectors(T, S).normalize(); this.loft(R, sides, tag, typeof bone === "function" ? bone : () => bone, { side: S, up: U }); }
  // Join the sculpted body to the ears, horns, mane and tail
  glue(g) {
    const A = this.art, m = this.size, n = A.p.length / 3, G = (name, src, size, scale) => { const a = new Float32Array((m + n) * size); if (g.attributes[name]) a.set(g.attributes[name].array); for (let i = 0; i < n * size; i++) a[m * size + i] = src[i] * scale; g.setAttribute(name, new THREE.BufferAttribute(a, size)); return a; };
    const p = G("position", A.p, 3, 1 / 8000); for (let i = 0; i < n; i++) p[(m + i) * 3] *= lerp(this.bulk, 1, A.hd[i] / 255); G("normal", A.n, 3, 1 / 127); G("aTag", A.tag, 4, 2 / 255); G("skinWeight", A.bw, 4, 1 / 255); const b = G("skinIndex", A.bi, 4, 1); g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(b, 4));
    const soot = new Float32Array(m + n); for (let i = 0; i < n; i++) soot[m + i] = 1 - A.ao[i] / 255; g.setAttribute("aSoot", new THREE.BufferAttribute(soot, 1)); const I = this.ix.slice(); for (const i of A.ix) I.push(i + m); g.setIndex(I); return g;
  }
  geometry() {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("aTag", new THREE.Float32BufferAttribute(this.t, 4)); g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(this.bi, 4)); g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(this.bw, 4)); g.setIndex(this.ix); g.computeVertexNormals();
    const N = g.attributes.normal; for (const [st, n, sides] of this.seams) for (let i = 0; i < n; i++) { const a = st + i * (sides + 1), b = a + sides, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); }
    return this.art ? this.glue(g) : g;
  }
}
// What each bit of skin is, for the coat painter: [lower leg, head, hair, hard]   hard: 1 horn, 0.6 hoof, 0.3 bare pink skin
const shapeCache = new Map();
function buildShape(kind, L) {
  const key = [kind, L.horns || "", L.ears || "", L.hair || "", L.wool || 0, L.udder ? 1 : 0, L.tail || "", L.beard ? 1 : 0, L.feather ? 1 : 0, L.bulk || 1, L.snout || 1].join(); if (shapeCache.has(key)) return shapeCache.get(key);
  const S = SHAPES[kind], k = new Skin(), bulk = L.bulk || 1, R = seeded(kind.length * 77 + 5), nb = (r) => { const q = clamp(r.n || 0, 0, 2); return q <= 1 ? [B.root, B.n1, q] : [B.n1, B.n2, q - 1]; }, none = [0, 0, 0, 0], wool = L.wool || 0, art = sculpts[kind === "cow" && L.hair === "shaggy" ? "cowshag" : kind === "sheep" && wool < 0.5 ? "sheepshorn" : kind]; k.art = art; k.bulk = bulk;
  const bodyR = refine(S.body, wool ? 6 : SUB).map((q) => ({ c: V3(0, q[1], q[0]), w: q[2] * bulk * (1 + wool * 0.12), u: q[3] * (1 + wool * 0.1), d: q[4] * (1 + wool * 0.1), n: q[5] }));
  const curl = (r, a, t) => { const x = Math.sin(a) * r.w, y = Math.cos(a) * r.u, z = r.c.z + r.c.y * 0.6, f = 46; return (Math.sin(x * f + Math.sin(z * 31) * 1.3) * Math.sin(y * f + Math.sin(x * 27) * 1.3) * Math.sin(z * f * 1.05 + Math.sin(y * 33))) * 0.055 + Math.sin(z * 13 + x * 9) * 0.02 + (t < 0.02 ? 0 : 0.01); };
  if (!art) k.loft(bodyR, wool ? 48 : 26, () => [0, 0, wool ? 0.5 : 0, 0], nb, { square: kind === "cow" ? 0.86 : 0.95, bump: wool ? curl : null });
  const nz0 = S.eye[2] - 0.01, H = refine(S.head).map((q, i, A) => ({ c: V3(0, q[1], q[0] > nz0 ? nz0 + (q[0] - nz0) * (L.snout || 1) : q[0]), w: q[2] * (L.wide || 1), u: q[3], d: q[4], t: i / (A.length - 1) })), nose = S.tinyNose ? 0.96 : S.paws ? 0.93 : 0.86;
  if (!art) k.loft(H, 20, (r, a, t) => [0, 0.5 + t * 0.5, 0, t > nose ? (S.tinyNose ? 0.45 : S.paws ? 0.6 : L.noseHard || 0.45) : 0], () => [B.head, B.head, 0]);
  // legs
  [[S.front, 1, 0], [S.front, -1, 1], [S.hind, 1, 2], [S.hind, -1, 3]].forEach(([G, g, i]) => {
    const b = B.leg + i * 3, kn = G.low[0], hf = G.hoof[0], bl = (G.up[0] - G.low[0]) * 0.14, rr = refine([[G.r[0][0] + G.r[0][3] * 0.35, G.r[0][1], G.r[0][2] * 0.25, G.r[0][3] * 0.25], ...G.r].map((q) => [q[0], q[1], q[2], q[3], q[3]])).map((q) => ({ c: V3(g * G.x * bulk * lerp(1, 0.86, clamp((G.up[0] - q[0]) / G.up[0])), q[0], q[1]), w: q[2], u: q[3], d: q[3], y: q[0] }));
    if (!art) k.loft(rr, 12, (r) => [smooth(G.up[0] * 0.72, kn * 0.95, r.y), 0, 0, !S.paws && r.y < hf * 0.5 ? 0.6 : 0], (r) => (r.y > kn + bl ? [B.root, b, smooth(G.up[0] + bl * 1.5, G.up[0] - bl, r.y)] : r.y > hf + bl * 0.6 ? [b, b + 1, smooth(kn + bl, kn - bl, r.y)] : [b + 1, b + 2, smooth(hf + bl * 0.5, hf - bl * 0.4, r.y)]), { up: V3(0, 0, 1), side: V3(1, 0, 0) });
    if (L.feather) for (let q = 0; q < 22; q++) { const a = R(TAU), y = R(0.1, 0.26) * (S.back / 1.47), rad = 0.045; k.strand([V3(g * G.x * 0.88 + Math.sin(a) * rad, y, G.hoof[1] + Math.cos(a) * rad), V3(g * G.x * 0.88 + Math.sin(a) * rad * 2, y * 0.45, G.hoof[1] + Math.cos(a) * rad * 2), V3(g * G.x * 0.88 + Math.sin(a) * rad * 2.3, 0.01, G.hoof[1] + Math.cos(a) * rad * 2.2)], [0.014, 0.02, 0.003], [0.008, 0.01, 0.002], () => [1, 0, 0, 0], [b + 1, b + 2, 0.5], 4); }
  });
  // ears: x y z, width, length, how far out they stick, how far they droop forward
  { const [x, y, z, w, l, out, fwd] = L.earShape || S.ear; for (const g of [1, -1]) { const o = L.ears === "drop" ? 2.5 : L.ears === "lop" ? 2.1 : out, len = l * (L.ears === "drop" ? 1.75 : L.ears === "tiny" ? 0.28 : 1), d = V3(g * Math.sin(o), Math.cos(o), fwd), p = V3(g * x, y, z); k.strand([p.clone().addScaledVector(d, -0.01), p.clone().addScaledVector(d, len * 0.35), p.clone().addScaledVector(d, len * 0.75).add(V3(0, o > 1 ? -len * 0.05 : 0, 0)), p.clone().addScaledVector(d, len).add(V3(0, o > 1 ? -len * 0.12 : 0, 0))], S.pointy ? [w * 1.05, w * 0.84, w * 0.42, 0.002] : [w * 0.55, w, w * 0.75, 0.002], [w * 0.4, w * 0.26, w * 0.18, 0.002], () => [0.55, 0.6, 0, 0], [g > 0 ? B.earL : B.earR, B.head, 0], 8, V3(g * Math.cos(o), -Math.sin(o), 0.55).normalize()); } }
  // horns
  const E = S.ear, hx = E[0] * 0.8, hy = E[1] + 0.02, hz = E[2] - 0.005, horn = (g, pts, r) => k.strand(pts.map((q) => V3(g * q[0], q[1], q[2])), r, r, (q) => [0, 0, 0, q.t > 0.8 ? 0.95 : 1], [B.head, B.head, 0], 9); const hb = S.back;
  if (L.horns) for (const g of [1, -1]) {
    if (L.horns === "short") horn(g, [[hx, hy, hz], [hx + 0.1 * hb, hy + 0.03 * hb, hz + 0.02], [hx + 0.14 * hb, hy + 0.11 * hb, hz + 0.05]], [0.03 * hb / 1.4, 0.024 * hb / 1.4, 0.004]);
    if (L.horns === "long") horn(g, [[hx, hy, hz], [hx + 0.2, hy + 0.02, hz + 0.05], [hx + 0.36, hy + 0.1, hz + 0.1], [hx + 0.44, hy + 0.3, hz + 0.08]], [0.036, 0.032, 0.022, 0.004]);
    if (L.horns === "back") horn(g, [[0.022, hy + 0.01, hz + 0.01], [0.03, hy + 0.09, hz - 0.03], [0.045, hy + 0.13, hz - 0.1], [0.06, hy + 0.12, hz - 0.17]], [0.017, 0.015, 0.011, 0.002]);
    if (L.horns === "curl") horn(g, [[0.03, hy, hz + 0.01], [0.07, hy + 0.055, hz - 0.05], [0.115, hy + 0.01, hz - 0.1], [0.125, hy - 0.08, hz - 0.07], [0.12, hy - 0.11, hz + 0.01], [0.14, hy - 0.07, hz + 0.055]], [0.026, 0.026, 0.022, 0.018, 0.013, 0.003]);
  }
  // manes, tails and beards
  const hairT = () => [0, 0, 1, 0], top = (t) => { const i = t * (bodyR.length - 1), a = bodyR[Math.floor(i)], b = bodyR[Math.min(bodyR.length - 1, Math.floor(i) + 1)], f = i - Math.floor(i), n = bodyR[Math.max(0, Math.floor(i) - 1)], tan = b.c.clone().sub(n.c).normalize(), up = V3(0, tan.z, -tan.y); return { c: a.c.clone().lerp(b.c, f), up, u: lerp(a.u, b.u, f), d: lerp(a.d, b.d, f), w: lerp(a.w, b.w, f), n: lerp(a.n, b.n, f) }; };
  if (L.hair === "mane" || L.hair === "roach") { const first = bodyR.findIndex((r) => r.n > 0.25) / (bodyR.length - 1), N = 34; for (let i = 0; i < N; i++) { const t = lerp(first, 0.985, i / (N - 1)), q = top(t), p = q.c.clone().addScaledVector(q.up, q.u * 0.97), sd = L.hair === "roach" ? 0 : 1, len = R(0.2, 0.3) * lerp(0.75, 1, Math.sin((i / N) * 3)); const W = q.w + 0.012; p.addScaledVector(q.up, 0.012); if (sd) for (const g of i % 3 ? [1, -1, 1] : [1, 1]) { const l2 = len * (g > 0 ? 1 : 0.72) * R(0.8, 1.15), dz = R(-0.02, 0.02); k.strand([p.clone().add(V3(-g * 0.014, 0.004, dz)), p.clone().add(V3(g * W * 0.5, 0.02, dz + R(-0.01, 0.01))), p.clone().add(V3(g * (W * 1.16 + 0.012), -l2 * 0.45, dz + R(-0.05, 0.0))), p.clone().add(V3(g * W * 1.2, -l2, dz + R(-0.1, 0.0)))], [0.026, 0.032, 0.027, 0.004], [0.014, 0.016, 0.012, 0.002], hairT, nb(q), 5, V3(0, 0.35, 1).normalize()); } else k.strand([p.clone().addScaledVector(q.up, -0.02), p.clone().addScaledVector(q.up, 0.05), p.clone().addScaledVector(q.up, 0.085)], [0.012, 0.01, 0.002], [0.028, 0.026, 0.006], hairT, nb(q), 5); }
    const [ex, ey, ez] = S.ear; for (let i = 0; i < 9; i++) { const x = (i / 8 - 0.5) * ex * 1.1; k.strand([V3(x * 0.6, ey - 0.01, ez), V3(x, ey - 0.012, ez + 0.085), V3(x * 1.25, ey - 0.17 - R(0.06), ez + 0.185)], [0.018, 0.023, 0.003], [0.012, 0.014, 0.002], hairT, [B.head, B.head, 0], 5); } }
  const [tz, ty] = S.tail, tb = (len) => (r) => (r.t < 0.3 ? [B.root, B.t1, smooth(0, 0.18, r.t)] : [B.t1, B.t2, smooth(0.3, 0.65, r.t)]), style = L.tail || (kind === "horse" ? "horse" : kind === "goat" ? "up" : kind === "dog" ? "plume" : kind === "cat" ? "slim" : kind === "sheep" ? "nub" : "rope");
  if (style === "horse") for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU, q = Math.sqrt(R()) * 0.035, x = Math.sin(a) * q, z = Math.cos(a) * q, l = R(0.72, 0.92); k.strand([V3(x * 0.5, ty - 0.02, tz + 0.05), V3(x, ty + 0.01, tz - 0.05 + z * 0.5), V3(x * 2, ty - 0.22, tz - 0.12 + z), V3(x * 2.9, ty - l * 0.65, tz - 0.12 + z * 1.6), V3(x * 2, ty - l, tz - 0.08 + z)], [0.014, 0.02, 0.026, 0.024, 0.003], [0.014, 0.02, 0.024, 0.02, 0.003], hairT, tb(1), 5); }
  if (style === "rope") { const l = ty * 0.62; k.strand([V3(0, ty - 0.03, tz + 0.06), V3(0, ty - 0.02, tz - 0.03), V3(0, ty - l * 0.5, tz - 0.07), V3(0, ty - l, tz - 0.06)], [0.034, 0.028, 0.017, 0.013], [0.034, 0.026, 0.016, 0.012], () => none, tb(1), 7); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU, x = Math.sin(a) * 0.022, z = Math.cos(a) * 0.022; k.strand([V3(x * 0.3, ty - l + 0.05, tz - 0.06 + z * 0.3), V3(x * 1.3, ty - l - 0.1, tz - 0.06 + z * 1.3), V3(x * 0.6, ty - l - 0.21, tz - 0.05 + z * 0.6)], [0.012, 0.017, 0.002], [0.012, 0.015, 0.002], hairT, [B.t2, B.t2, 0], 5); } }
  if (style === "up") k.strand([V3(0, ty - 0.02, tz + 0.03), V3(0, ty + 0.03, tz - 0.03), V3(0, ty + 0.09, tz - 0.045)], [0.022, 0.03, 0.004], [0.014, 0.017, 0.003], () => none, [B.root, B.t1, 0.8], 7);
  if (style === "nub") k.strand([V3(0, ty - 0.03, tz + 0.04), V3(0, ty - 0.06, tz - 0.05), V3(0, ty - 0.17, tz - 0.05)], [0.05, 0.05, 0.015], [0.04, 0.045, 0.012], () => [0, 0, 0.5, 0], [B.root, B.t1, 0.8], 8);
  if (style === "plume" || style === "brush" || style === "slim") { const f = style === "brush" ? 1.35 : style === "slim" ? 0.5 : 1, l = style === "slim" ? 0.34 : 0.3; k.strand([V3(0, ty - 0.01, tz + 0.04), V3(0, ty + 0.02, tz - 0.06), V3(0, ty + (style === "brush" ? -0.04 : 0.04), tz - l * 0.6), V3(0, ty + (style === "brush" ? -0.06 : 0.12), tz - l), V3(0, ty + (style === "brush" ? -0.05 : 0.17), tz - l * 1.2)], [0.024, 0.026 * f, 0.042 * f, 0.036 * f, 0.004], [0.024, 0.026 * f, 0.046 * f, 0.036 * f, 0.004], (r) => [0, 0, 0, 0].map((v, i) => (i === 0 && r.t > 0.78 ? 1 : v)), tb(1), 9); }
  const shag = (n, z0, z1, len, lo = -1, tagF = hairT, hi = 0.96) => { for (let i = 0; i < n; i++) { const t0 = R(z0, z1), q = top(t0), a = R(TAU), sn = Math.sin(a), cs = Math.cos(a); if (cs < lo || cs > hi) continue; const p = q.c.clone().add(V3(sn * q.w * 0.97, 0, 0)).addScaledVector(q.up, cs * (cs > 0 ? q.u : q.d) * 0.97), o = V3(sn, 0, 0).addScaledVector(q.up, cs).multiplyScalar(0.035), l = len * R(0.7, 1.2); k.strand([p.clone().addScaledVector(o, -0.3), p.clone().add(o).add(V3(0, -l * 0.35, -0.02)), p.clone().addScaledVector(o, 0.8).add(V3(0, -l, -0.04))], [0.02, 0.026, 0.004], [0.012, 0.014, 0.003], tagF, nb(q), 4, V3(-cs, sn * 0.1, 0.6).normalize()); } };
  if (L.hair === "shaggy") { if (!art) shag(620, 0.05, 0.93, 0.15, -1, () => [0, 0, 0.35, 0], 1); const [ex, ey, ez] = S.ear; for (let i = 0; i < 22; i++) { const x = R(-1, 1) * ex; k.strand([V3(x * 0.6, ey + 0.01, ez - 0.01), V3(x * 0.9, ey - 0.02, ez + 0.09), V3(x * 1.05, ey - 0.16 - R(0.05), ez + 0.2)], [0.013, 0.02, 0.003], [0.01, 0.013, 0.002], () => [0, 0, 0.35, 0], [B.head, B.head, 0], 4); } }
  if (kind === "bison" && !art) { shag(520, 0.5, 0.97, 0.15, -1, hairT, 1); const [ex, ey, ez] = S.ear; for (let i = 0; i < 46; i++) { const a = R(TAU), q = Math.sqrt(R()), x = Math.sin(a) * q * ex * 0.95, y = Math.cos(a) * q * 0.1; k.strand([V3(x * 0.9, ey + 0.02 + y, ez - y * 0.5), V3(x, ey + 0.02 + y, ez + 0.1 - y * 0.6), V3(x * 1.02, ey - 0.09 + y, ez + 0.15 - y * 0.7)], [0.024, 0.032, 0.006], [0.02, 0.024, 0.005], hairT, [B.head, B.head, 0], 5); } for (let i = 0; i < 22; i++) { const x = R(-0.06, 0.06), z = R(1.08, 1.24); k.strand([V3(x, 0.84 - (z - 1.08) * 1.1, z - 0.06), V3(x * 1.2, 0.66 - (z - 1.08), z - 0.08), V3(x * 0.6, 0.46, z - 0.12)], [0.026, 0.026, 0.004], [0.02, 0.02, 0.003], hairT, [B.head, B.head, 0], 5); } for (const j of [0, 1]) for (let i = 0; i < 26; i++) { const g = j ? -1 : 1, a = R(TAU), y = R(0.5, 0.78); k.strand([V3(g * S.front.x + Math.sin(a) * 0.1, y, 0.43 + Math.cos(a) * 0.11), V3(g * S.front.x + Math.sin(a) * 0.125, y - 0.1, 0.43 + Math.cos(a) * 0.135), V3(g * S.front.x + Math.sin(a) * 0.1, y - 0.2, 0.42 + Math.cos(a) * 0.11)], [0.022, 0.026, 0.004], [0.014, 0.016, 0.003], hairT, [B.leg + j * 3, B.leg + j * 3, 0], 4); } }
  if (L.beard) for (let i = 0; i < 14; i++) { const q = S.head[4], x = ((i % 7) / 6 - 0.5) * 0.034, back = i > 6 ? 0.03 : 0.012; k.strand([V3(x, q[1] - q[4] * 0.45, q[0] - back), V3(x * 1.3, q[1] - q[4] - 0.035, q[0] - back - 0.018), V3(x * 0.5, q[1] - q[4] - 0.085 - R(0.035), q[0] - back - 0.03)], [0.008, 0.01, 0.002], [0.007, 0.008, 0.002], hairT, [B.head, B.head, 0], 5); }
  if (L.udder) { const s = S.back / 1.38, y = (kind === "cow" ? 0.72 : 0.42), z = kind === "cow" ? -0.42 : -0.22, r = kind === "cow" ? 0.19 : 0.085, rr = []; for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; rr.push({ c: V3(0, y + Math.cos(a) * r * 0.8, z), w: Math.sin(a) * r + 0.002, u: Math.sin(a) * r * 1.15 + 0.002, d: Math.sin(a) * r * 1.15 + 0.002 }); } k.loft(rr, 16, () => [0, 0, 0, 0.3], () => [0, 0, 0], { up: V3(0, 0, 1), side: V3(1, 0, 0) }); for (const gx of [1, -1]) for (const gz of [1, -1]) k.strand([V3(gx * r * 0.45, y - r * 0.66, z + gz * r * 0.5), V3(gx * r * 0.47, y - r * 0.9, z + gz * r * 0.52), V3(gx * r * 0.47, y - r * 1.1, z + gz * r * 0.52)], [0.022 * s, 0.018 * s, 0.008 * s], [0.022 * s, 0.018 * s, 0.008 * s], () => [0, 0, 0, 0.3], [0, 0, 0], 7); }
  const geo = k.geometry(); geo.userData.shape = S; shapeCache.set(key, geo); return geo;
}

// ================================================================
//  THE COAT PAINTER
// ================================================================
/* A look is: { base, patch, patchAmt (0-1), patchSize, belt (0/1), face (0 none, 1 whole white face, 2 a blaze, 3 a colored head with a blaze, 4 a colored head), point, pointAmt (dark legs and ears),
     socks (how high the white socks go), roan (0-1 white hairs mixed in), spots (leopard spots on the back end), dapple, belly (lighter tummy), mane, horn, nose, wool } */
const noiseTex = (() => { let t; return () => { if (t) return t; const N = 64, d = new Uint8Array(N * N * N), R = seeded(99), g = new Float32Array(17 ** 3).map(() => R()); const at = (x, y, z) => g[(x & 15) + (y & 15) * 16 + (z & 15) * 256]; for (let z = 0, i = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { let s = 0, a = 0.6; for (let o = 0; o < 2; o++) { const f = (o ? 16 : 8) / N, X = x * f, Y = y * f, Z = z * f, xi = Math.floor(X), yi = Math.floor(Y), zi = Math.floor(Z), u = smooth(0, 1, X - xi), v = smooth(0, 1, Y - yi), w = smooth(0, 1, Z - zi), M = o ? 15 : 7, q = (a1, b1, c1) => at(a1 & M, b1 & M, c1 & M); s += a * lerp(lerp(lerp(q(xi, yi, zi), q(xi + 1, yi, zi), u), lerp(q(xi, yi + 1, zi), q(xi + 1, yi + 1, zi), u), v), lerp(lerp(q(xi, yi, zi + 1), q(xi + 1, yi, zi + 1), u), lerp(q(xi, yi + 1, zi + 1), q(xi + 1, yi + 1, zi + 1), u), v), w); a = 0.4; } d[i] = s * 255; } t = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RedFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; }; })();
function coat(look, seed, size) {
  const C = (c) => new THREE.Color(c), U = { uSunColor: shared.uSunColor, uSunGlow: shared.uSunGlow, uWool: { value: look.wool ? 1 : 0 }, uN: { value: noiseTex() }, uBase: { value: C(look.base || "#8a5a36") }, uPatch: { value: C(look.patch || "#ffffff") }, uPoint: { value: C(look.point || look.base || "#333") }, uMane: { value: C(look.mane || look.point || look.base || "#333") }, uHorn: { value: C(look.horn || "#cbb995") }, uNose: { value: C(look.nose || "#3a302c") }, uA: { value: new THREE.Vector4(look.patchAmt || 0, (look.patchSize || 1) / size, look.belt || 0, look.face || 0) }, uB: { value: new THREE.Vector4(look.pointAmt || 0, look.socks || 0, look.roan || 0, look.spots || 0) }, uC: { value: new THREE.Vector4(look.dapple || 0, look.belly || 0, seed, size) }, uSpot: { value: C(look.spot || look.base || "#333") } };
  const m = new THREE.MeshStandardMaterial({ roughness: look.gloss ? 0.56 : 0.84 }); m.customProgramCacheKey = () => "coat";
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aTag; attribute float aSoot; varying float vSoot; varying vec4 vTag; flat varying float vHard; varying vec3 vRest, vRN;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvTag = aTag; vSoot = aSoot; vHard = aTag.w; vRest = position; vRN = normal;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", /* glsl */`#include <common>
      varying vec4 vTag; varying float vSoot; flat varying float vHard; varying vec3 vRest, vRN; uniform vec3 uSunColor; uniform float uSunGlow; uniform mediump sampler3D uN; uniform vec3 uBase, uPatch, uPoint, uMane, uHorn, uNose, uSpot; uniform vec4 uA, uB, uC; uniform float uWool; float gFur;
      float nz(vec3 p) { return texture(uN, p).r; }`).replace("#include <color_fragment>", /* glsl */`
      vec3 p = vRest / uC.w, q = vRest * uA.y * 0.11 + uC.z; float big = nz(q) + (nz(q * 4.1) - 0.5) * 0.12, fine = nz(vRest * vec3(6.0, 1.6, 2.2) / uC.w * 1.4), edge = (nz(vRest * 3.1 / uC.w) - 0.5);
      vec3 c = uBase; float white = 0.0;
      c = mix(c, c * 1.5 + 0.06, uC.y * smoothstep(0.15, -0.9, vRN.y) * 0.6);                                     // pale tummy
      c = mix(c, uPoint, uB.x * max(smoothstep(0.1, 0.75, vTag.x + edge * 0.3), smoothstep(0.72, 0.95, vTag.y)));   // dark legs, ears and muzzle
      if (uA.w > 2.5) c = mix(c, uPoint, smoothstep(0.25, 0.6, vTag.y) * step(vTag.z, 0.25));       // a whole colored head: red for Boer goats, black for Suffolk sheep
      if (uA.x > 0.0) { float th = mix(0.78, 0.2, uA.x), leg = smoothstep(0.5, 0.05, p.y) * 0.12; white = smoothstep(th, th + 0.018, big + leg); }
      if (uA.z > 0.0) white = max(white, smoothstep(0.02, 0.0, abs(p.z - 0.02 + edge * 0.05) - 0.2) * step(vTag.y, 0.3) * step(vTag.x, 0.9));       // a white belt
      if (uA.w > 0.5 && vTag.y > 0.3) { float bl = uA.w > 3.5 ? 0.0 : uA.w < 1.5 ? 1.0 : smoothstep(0.034, 0.02, abs(p.x) + edge * 0.02 - (vTag.y - 0.5) * 0.02) * step(-0.25, vRN.y + vRN.z); white = max(white, bl); } if (uA.w > 0.5 && uA.w < 1.5) white = max(white, smoothstep(0.0, 0.03, -p.y + 0.52 + edge * 0.1) * step(0.2, p.z));
      if (uB.y > 0.0) white = max(white, smoothstep(uB.y + 0.01, uB.y - 0.01, p.y + edge * 0.06) * step(0.3, vTag.x));             // socks
      float rn = smoothstep(0.62 - uB.z * 0.34, 0.68 - uB.z * 0.3, nz(vRest * 9.0 / uC.w)) * step(0.001, uB.z) * (1.0 - min(vTag.x, 1.0) * 0.8) * (1.0 - step(0.3, vTag.y) * 0.7); white = max(white, rn * 0.85);
      c = mix(c, uPatch, white);
      if (uB.w > 0.0) { float rump = smoothstep(0.35, -0.25, p.z + edge * 0.5) * (uB.w > 1.5 ? 1.0 : 1.0) + (uB.w > 1.5 ? 1.0 : 0.0); rump = min(rump, 1.0); vec3 g = vRest * 13.0 / uC.w, id = floor(g), f = fract(g) - 0.5; float h = fract(sin(dot(id, vec3(12.9, 78.2, 37.7))) * 43758.5); vec3 o = (vec3(h, fract(h * 7.3), fract(h * 13.1)) - 0.5) * 0.4; float sp = smoothstep(0.36, 0.28, length(f - o) / (0.55 + h * 0.5)) * step(0.3, h); c = mix(c, mix(uPatch, uSpot, sp), rump * step(vTag.x, 0.95)); }
      if (uC.x > 0.0) { vec3 g = vRest * 11.0 / uC.w, f = fract(g + edge) - 0.5; c = mix(c, c * 1.9 + 0.05, uC.x * smoothstep(0.45, 0.15, length(f)) * max(0.0, 1.0 - vTag.x) * 0.6); }
      c = mix(c, uMane, smoothstep(0.62, 0.95, vTag.z)); if (vTag.z > 0.1 && vTag.z < 0.6) c *= 0.93;
      c *= 0.86 + fine * 0.28; if (vTag.z > 0.1) c *= 0.8 + 0.4 * fine;
      if (vHard > 0.9) c = uHorn * (0.85 + 0.25 * sin(vRest.y * 260.0 / uC.w)) * (vHard < 0.99 ? 0.5 : 1.0); else if (vHard > 0.5) c = vec3(0.055, 0.045, 0.04); else if (vHard > 0.4) c = uNose; else if (vHard > 0.2) c = vec3(0.8, 0.42, 0.36);
      float hoof = smoothstep(1.46, 1.54, vTag.x), leather = smoothstep(1.4, 1.6, vTag.y); c = mix(c, vec3(0.075, 0.062, 0.052) * (0.8 + fine * 0.5), hoof); c = mix(c, uNose, leather); float bare = max(max(hoof, leather), step(0.2, vHard)); c *= mix(vec3(1.0), vec3(0.3, 0.24, 0.22), smoothstep(0.05, 0.75, vSoot) * (vTag.z > 0.1 ? 0.62 : 1.0)); c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 0.84);       // hooves, a leathery nose, and shadows in the folds
      // real fur: thousands of little hairs lying toward the tail (and curls, if it's a sheep)
      float soft = 1.0 - smoothstep(0.0, 0.012, fwidth(vRest.z)), hairs = nz(vRest * vec3(34.0, 30.0, 3.4) / uC.w) * 0.6 + nz(vRest * vec3(80.0, 70.0, 7.0) / uC.w) * 0.4, curls = nz(vRest * 9.0 / uC.w) * 0.55 + nz(vRest * 24.0 / uC.w) * 0.45;
      bool wool = uWool > 0.5 && vTag.z > 0.1 && vTag.z < 0.9; gFur = (bare > 0.5 ? 0.0 : wool ? curls * 0.5 : hairs * (vTag.z > 0.1 ? 0.3 : 0.13)) * soft; if (bare < 0.5) c *= mix(1.0, wool ? 0.84 + 0.3 * curls : 0.8 + 0.4 * hairs, soft);
      diffuseColor.rgb = c;`).replace("#include <normal_fragment_maps>", /* glsl */`
      { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float dt = dot(sx, r1); vec3 gr = sign(dt) * (dFdx(gFur) * r1 + dFdy(gFur) * r2) * 0.014 * uC.w; normal = normalize(abs(dt) * normal - gr); }`)
      .replace("#include <emissivemap_fragment>", `{ float rim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.6); totalEmissiveRadiance += diffuseColor.rgb * uSunColor * rim * 0.3 * uSunGlow * step(vHard, 0.2); }      // light shining through the fuzz
      `).replace("#include <roughnessmap_fragment>", "float roughnessFactor = roughness; if (vHard > 0.2) roughnessFactor = 0.45;");
  };
  return m;
}
const eyeM = new THREE.MeshStandardMaterial({ color: "#120c0a", roughness: 0.06 });
// look: everything above, plus horns, ears, hair, tail, size, bulk. Returns an animal you can pose().
export function makeAnimal(kind, look, seed = 0.3) {
  const geo = buildShape(kind, look), S = geo.userData.shape, size = S.back, mat = coat(look, (seed * 7.13) % 1, size), bones = [], J = {}, bone = (name, parent, x, y, z) => { const b = new THREE.Bone(), P = parent ? parent.userData.at : V3(); b.userData.at = V3(x, y, z); b.position.set(x - P.x, y - P.y, z - P.z); if (parent) parent.add(b); bones.push(b); J[name] = b; return b; };
  const mid = S.body[4], root = bone("root", null, 0, mid[1], 0), n1 = bone("n1", root, 0, S.neck[0][1], S.neck[0][0]), n2 = bone("n2", n1, 0, S.neck[1][1], S.neck[1][0]), head = bone("head", n2, 0, S.neck[2][1], S.neck[2][0]), E = S.ear; bone("earL", head, E[0], E[1], E[2]); bone("earR", head, -E[0], E[1], E[2]);
  const t1 = bone("t1", root, 0, S.tail[1], S.tail[0]); bone("t2", t1, 0, S.tail[1] * 0.72, S.tail[0] - 0.06);
  [["FL", S.front, 1], ["FR", S.front, -1], ["HL", S.hind, 1], ["HR", S.hind, -1]].forEach(([n, G, g]) => { const u = bone("u" + n, root, g * G.x, G.up[0], G.up[1]), l = bone("l" + n, u, g * G.x, G.low[0], G.low[1]); bone("h" + n, l, g * G.x, G.hoof[0], G.hoof[1]); });
  const mesh = new THREE.SkinnedMesh(geo, mat), group = new THREE.Group(); mesh.add(root); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones)); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; group.add(mesh);
  const at = head.userData.at, [ex, ey, ez, er] = S.eye, lidM = new THREE.MeshStandardMaterial({ color: new THREE.Color(look.face === 1 ? look.patch || "#fff" : look.base || "#8a5a36").multiplyScalar(0.8), roughness: 0.9 }), lids = []; for (const g of [1, -1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(er * 1.2, 18, 14), eyeM); e.position.set(g * ex * (look.wide || 1) * 0.97, ey - at.y, ez - at.z); head.add(e); const l = new THREE.Mesh(new THREE.SphereGeometry(er * 1.24, 14, 8, 0, TAU, 0, Math.PI / 2), lidM); l.rotation.set(0, 0, -g * 0.5); l.userData.g = S.paws ? 0 : g; e.add(l); lids.push(l); }
  const sc = look.size || 1; group.scale.setScalar(sc);
  return { kind, group, mesh, J, S, size: sc, look, s: { ph: 0, blink: 2, graze: 0, lie: 0, w: 0, t: Math.random() * 20, ear: 0, seat: 0 }, lids, height: S.back * sc, dispose() { mat.dispose(); lidM.dispose(); mesh.skeleton.dispose(); group.traverse((o) => { if (o.geometry && o !== mesh) o.geometry.dispose(); }); } };
}

// ================================================================
//  MOVING AROUND
// ================================================================
// P: { speed (m/s), graze (0-1 head down), lie (0-1), look (left/right), up (head up), wag, hop, sniff, sit }
export function poseAnimal(A, P, dt) {
  const { J, S, s } = A, k = A.size, sp = (P.speed || 0) / k, hb = S.back; s.t += dt; const fast = smooth(hb * 1.4, hb * 3.2, sp), w = s.w = damp(s.w, clamp(sp / (hb * 0.45)), 8, dt), stride = S.stride * lerp(1, 2.3, fast); s.ph = (s.ph + (dt * sp) / stride) % 1; s.graze = damp(s.graze, P.graze || 0, 2.4, dt); s.lie = damp(s.lie, P.lie || 0, 1.8, dt); s.sit = damp(s.sit || 0, P.sit || 0, 4, dt); s.turn = damp(s.turn || 0, P.look || 0, 4, dt); s.up = damp(s.up || 0, P.up || 0, 4, dt);
  const q = s.ph * TAU, lie = s.lie, g = s.graze * (1 - lie * 0.4), br = Math.sin(s.t * 1.5) * 0.006, sit = s.sit;
  const drop = (S.front.up[0] * 0.78) * lie, home = J.root.userData.at; J.root.position.set(0, home.y - drop + Math.abs(Math.sin(q * (fast > 0.5 ? 1 : 2))) * hb * lerp(0.012, 0.07, fast) * w - sit * hb * (S.sit ? S.sit[1] : 0.2) + (P.hop || 0), home.z); J.root.rotation.set(Math.sin(q) * 0.05 * fast * w - sit * (S.sit ? S.sit[0] : 0.85), 0, Math.sin(q) * 0.018 * w + lie * 0.05); J.root.scale.set(1 + br, 1 + br * 0.5, 1);
  const nod = Math.sin(q * 2 + 0.6) * 0.05 * w, chew = g > 0.6 ? Math.sin(s.t * 5) * 0.03 : Math.sin(s.t * 3.4) * 0.012, sway = Math.sin(s.t * 0.4) * 0.06 * (1 - w), G = S.graze;
  J.n1.rotation.set(G[0] * g + nod - s.up * 0.25 - fast * w * -0.12 + sit * 0.42, s.turn * 0.35 + sway, 0); J.n2.rotation.set(G[1] * g + nod * 0.5 - s.up * 0.1, s.turn * 0.35 + sway, 0); J.head.rotation.set(G[2] * g - nod + chew + (P.sniff ? Math.sin(s.t * 9) * 0.05 : 0) + s.up * 0.3 + sit * 0.3, s.turn * 0.3, Math.sin(s.t * 0.31) * 0.03 + (P.tilt || 0) * 0.35);
  s.ear -= dt; if (s.ear < -0.25) s.ear = 1 + Math.random() * 5; const fl = s.ear < 0 ? Math.sin(s.ear * 50) * 0.3 : 0; J.earL.rotation.set(-fast * 0.3, 0, fl * 0.6 + Math.sin(s.t * 0.7) * 0.06); J.earR.rotation.set(-fast * 0.3, 0, -fl * 0.4 - Math.sin(s.t * 0.9) * 0.06);
  const wg = P.wag || 0; J.t1.rotation.set(-0.12 - fast * w * 0.7, Math.sin(s.t * (wg ? 13 : 1.9)) * (wg ? 0.55 * wg : 0.12), Math.sin(s.t * 1.7) * 0.16 * (1 - wg)); J.t2.rotation.set(-fast * 0.3, Math.sin(s.t * (wg ? 13 : 1.9) - 0.9) * (wg ? 0.4 * wg : 0.1), Math.sin(s.t * 1.7 - 0.7) * 0.3 * (1 - wg));
  // walk: one foot at a time. Trot and gallop: pairs
  const off = fast > 0.5 ? { HL: 0, HR: 0.12, FL: 0.55, FR: 0.42 } : { HL: 0, FL: 0.25, HR: 0.5, FR: 0.75 }, amp = lerp(0.36, 0.62, fast) * w, pit = J.root.rotation.x;
  for (const n of ["FL", "FR", "HL", "HR"]) {
    const fr = n[0] === "F", a = q + off[n] * TAU, sw = Math.sin(a), lift = Math.max(0, Math.cos(a)); let u = -sw * amp, l = fr ? lift * lerp(0.75, 1.3, fast) * w : -lift * lerp(0.35, 0.6, fast) * w, h = lift * 0.5 * w; if (!fr) u += lift * 0.12 * w;
    if (fr) { u = lerp(u, -1.25, lie); l = lerp(l, 2.55, lie); h = lerp(h, 0.5, lie); } else { u = lerp(u, -1.5, lie); l = lerp(l, 0.75, lie); h = lerp(h, 0.7, lie); u += sit * -1.45; l += sit * 0.3; h += sit * 1.15; }
    J["u" + n].rotation.set(u - pit * (1 - lie), 0, lie * (n[1] === "L" ? 0.16 : -0.16)); J["l" + n].rotation.x = l; J["h" + n].rotation.x = h;
  }
  s.blink -= dt; if (s.blink < -0.14) s.blink = 1.5 + Math.random() * 4; const shut = P.sleep ? 1 : s.blink < 0 ? 1 : 0; for (const o of A.lids) { const g = o.userData.g; if (g) o.rotation.z = g * lerp(0.62, -1.45, shut); else o.rotation.x = lerp(-1.15, 0.9, shut); }      // eyes on the side of the head close from the top
}
export { damp };
