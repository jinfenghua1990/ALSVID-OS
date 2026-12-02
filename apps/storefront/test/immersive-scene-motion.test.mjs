import assert from 'node:assert/strict';
import { test } from 'node:test';
import { observeImmersiveScene } from '../src/lib/immersive-scene-motion.ts';

test('immersive scenes share viewport work and release it when disabled or unmounted', t => {
  const listeners = new Map();
  const frames = new Map();
  const observed = new Set();
  let observeEntries;
  let notifyPreference;
  let nextFrame = 0;
  const preference = {
    matches: true,
    addEventListener: (_, handler) => { notifyPreference = handler; },
    removeEventListener: () => { notifyPreference = undefined; },
  };
  const globals = {
    navigator: { hardwareConcurrency: 8 },
    window: {
      innerHeight: 1000,
      matchMedia: () => preference,
      addEventListener(type, handler) {
        assert.ok(!listeners.has(type), `duplicate ${type} listener`);
        listeners.set(type, handler);
      },
      removeEventListener: type => listeners.delete(type),
      requestAnimationFrame: callback => { frames.set(++nextFrame, callback); return nextFrame; },
      cancelAnimationFrame: frame => frames.delete(frame),
    },
    IntersectionObserver: class {
      constructor(callback) { observeEntries = callback; }
      observe(element) { observed.add(element); }
      unobserve(element) { observed.delete(element); }
      disconnect() { observed.clear(); }
    },
  };
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]);
  }
  const scene = () => {
    const vars = new Map();
    const element = { dataset: {}, style: { setProperty: (key, value) => vars.set(key, value), removeProperty: key => vars.delete(key) } };
    element.getBoundingClientRect = t.mock.fn(() => ({ top: 475, height: 1000 }));
    return { element, vars };
  };
  const current = scene(), distant = scene(), reveal = scene();
  const unregister = [observeImmersiveScene(current.element, 20, true), observeImmersiveScene(distant.element, 20, true), observeImmersiveScene(reveal.element, 20, false)];
  assert.equal(observed.size, 3);
  observeEntries([
    { target: current.element, isIntersecting: true, boundingClientRect: { top: 800, height: 1000 } },
    { target: reveal.element, isIntersecting: true, boundingClientRect: { top: 700, height: 1000 } },
  ]);
  assert.equal(reveal.vars.get('--scene-progress'), '1');
  assert.equal(observed.has(reveal.element), false);
  listeners.get('scroll')();
  listeners.get('scroll')();
  assert.equal(frames.size, 1);
  frames.values().next().value();
  frames.clear();
  assert.equal(current.vars.get('--scene-progress'), '0.5');
  assert.equal(current.element.getBoundingClientRect.mock.callCount(), 1);
  assert.equal(distant.element.getBoundingClientRect.mock.callCount(), 0);

  listeners.get('scroll')();
  preference.matches = false;
  notifyPreference();
  assert.equal(frames.size, 0);
  assert.equal(observed.size, 0);
  assert.equal(listeners.size, 0);
  assert.equal(current.vars.has('--scene-progress'), false);
  assert.equal(current.element.dataset.sceneMotion, undefined);

  preference.matches = true;
  notifyPreference();
  assert.equal(observed.size, 3);
  unregister.forEach(cleanup => cleanup());
  assert.equal(listeners.size, 0);
  assert.equal(notifyPreference, undefined);
  globals.navigator.hardwareConcurrency = 2;
  assert.equal(observeImmersiveScene(scene().element, 20, true), undefined);
});
