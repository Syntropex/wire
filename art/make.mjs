// Wire's cut-paper pictures, as lists of pieces, and the script that writes them to site/brand/.
//
//   node art/make.mjs
//
// draw.js is a copy of the Syntropex kit's (brand/kit/art/draw.js in Syntropex/Syntropex): change it
// there. The numbers are grid cells of 60px. The rules of the look are in the syntropex-kit skill.
import fs from 'node:fs';
import { C, PAPER as P, RED as R, SHADE as S, YELLOW as Y, compose, limb, stem } from './draw.js';

const PICTURES = {
  // The first screen: an agent holds a lens to what grows and finds the red piece. It has no ground of
  // its own, because it stands on the top edge of the warning.
  hero: { w: 9, h: 3.6, pieces: [
    ['half', 4.5, 3.6, 3.2, 'up', S],
    stem(2, 1.9, 1.7), ['q', 2 + C, 1.9, 1.2, 'tr', Y], ['q', 2 - C, 1.9, 0.85, 'tl', P],
    stem(4.9, 1.9, 1.7), ['half', 4.9, 1.9, 0.62, 'up', R],
    ['ring', 4.9, 1.55, 1.25, 0.3, P], ['bar', 6.1, 1.4, 1.5, 0.3, P],
    ['visor', 6.9, 2.6, 1], ['dot', 3.35, 3.3, 0.3, P], ['dot', 0.6, 3.36, 0.24, R],
  ] },
  // Security: a wall with a piece gone from it.
  security: { w: 6, h: 3.5, pieces: [
    ['half', 3, 3.5, 2.6, 'up', S],
    ['bar', 0.8, 2.9, 1.9, 0.6, P], ['bar', 2.8, 2.9, 2.4, 0.6, P],
    ['bar', 0.8, 2.2, 1.2, 0.6, P], ['bar', 3.5, 2.2, 1.7, 0.6, P],
    ['bar', 0.8, 1.5, 2.1, 0.6, P], ['bar', 3.0, 1.5, 1.2, 0.6, Y],
    ['dot', 2.75, 2.5, 0.3, R], ['half', 1.8, 1.4, 0.6, 'up', R],
  ] },
  // Shutdowns: the sun going down behind the line.
  shutdowns: { w: 6, h: 3.5, pieces: [
    ['half', 3, 2.6, 2.4, 'up', S], ['half', 3, 2.6, 1.35, 'up', Y], limb(0.4, 2.6, 5.2),
    ['bar', 1.9, 2.95, 2.2, 0.2, P], ['bar', 2.4, 3.27, 1.2, 0.2, P],
    ['dot', 4.75, 1.1, 0.3, R], ['dot', 1.1, 2.18, 0.26, P],
  ] },
  // Releases: new shoots, each taller than the last.
  releases: { w: 6, h: 3.5, pieces: [
    ['half', 3, 3.5, 2.6, 'up', S],
    stem(1.2, 2.6, 0.9), ['half', 1.2, 2.6, 0.5, 'up', P],
    stem(2.7, 1.9, 1.6), ['q', 2.7 + C, 1.9, 0.75, 'tr', R], ['q', 2.7 - C, 1.9, 0.5, 'tl', P],
    stem(4.4, 1.15, 2.35), ['half', 4.4, 1.15, 0.9, 'up', Y], ['dot', 5.4, 3.24, 0.26, P],
  ] },
  // Research: something far off, looked at closely.
  research: { w: 6, h: 3.5, pieces: [
    ['dot', 3, 1.75, 1.7, S], ['ring', 3, 1.75, 1.1, 0.28, P], ['dot', 3, 1.75, 0.42, Y],
    ['dot', 4.9, 0.75, 0.3, R], ['dot', 1.0, 2.6, 0.22, P], ['q', 4.4, 3.3, 0.8, 'tr', P],
  ] },
  // Trust: a shield standing on its own ground.
  trust: { w: 6, h: 3.5, pieces: [
    ['half', 3, 3.5, 2.6, 'up', S],
    stem(3, 2.6, 0.9), ['bar', 1.9, 0.5, 1.1, 1.1, P], ['bar', 3, 0.5, 1.1, 1.1, Y], ['q', 3, 1.6, 1.1, 'bl', Y], ['q', 3, 1.6, 1.1, 'br', P],
    ['dot', 5.0, 3.2, 0.3, R], ['dot', 1.0, 3.26, 0.24, P],
  ] },
};

for (const [name, { pieces, ...size }] of Object.entries(PICTURES)) fs.writeFileSync(new URL(`../site/brand/${name}.svg`, import.meta.url), compose(pieces, size));
