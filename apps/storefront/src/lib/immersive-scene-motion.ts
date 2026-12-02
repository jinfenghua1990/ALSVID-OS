type SceneMotion = { trigger: number; linked: boolean; entered: boolean; progress: number };

const scenes = new Map<HTMLElement, SceneMotion>();
const visible = new Set<HTMLElement>();
let preference: MediaQueryList | undefined;
let observer: IntersectionObserver | undefined;
let frame = 0;

function update(element: HTMLElement, rect: DOMRectReadOnly) {
  const scene = scenes.get(element);
  if (!scene) return;
  const height = window.innerHeight;
  const travel = Math.max(1, Math.min(rect.height, height) * .65);
  const progress = Math.max(0, Math.min(1, (height * (1 - scene.trigger / 100) - rect.top) / travel));
  if (progress > 0) scene.entered = true;
  const value = scene.linked ? progress : Number(scene.entered);
  if (value !== scene.progress) {
    scene.progress = value;
    element.style.setProperty('--scene-progress', String(value));
  }
  if (!scene.linked && scene.entered) {
    observer?.unobserve(element);
    visible.delete(element);
  }
}

function schedule() {
  if (frame || !visible.size) return;
  frame = window.requestAnimationFrame(() => {
    frame = 0;
    for (const element of visible) update(element, element.getBoundingClientRect());
  });
}

function activate(element: HTMLElement, scene: SceneMotion) {
  scene.entered = false;
  scene.progress = 0;
  element.dataset.sceneMotion = scene.linked ? 'linked' : 'once';
  element.style.setProperty('--scene-progress', '0');
  observer?.observe(element);
}

function reset(element: HTMLElement) {
  delete element.dataset.sceneMotion;
  element.style.removeProperty('--scene-progress');
}

function stop() {
  if (!observer) return;
  observer.disconnect();
  observer = undefined;
  visible.clear();
  window.removeEventListener('scroll', schedule);
  window.removeEventListener('resize', schedule);
  window.cancelAnimationFrame(frame);
  frame = 0;
  for (const element of scenes.keys()) reset(element);
}

function applyPreference() {
  if (!preference?.matches) {
    stop();
    return;
  }
  if (observer) return;
  observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const element = entry.target as HTMLElement;
      if (!scenes.has(element)) continue;
      if (entry.isIntersecting) visible.add(element);
      else visible.delete(element);
      update(element, entry.boundingClientRect);
    }
  });
  for (const [element, scene] of scenes) activate(element, scene);
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
}

export function observeImmersiveScene(element: HTMLElement, trigger: number, linked: boolean) {
  if (typeof IntersectionObserver === 'undefined' || (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 2)) return;
  const scene = { trigger, linked, entered: false, progress: 0 };
  scenes.set(element, scene);
  if (!preference) {
    preference = window.matchMedia('(prefers-reduced-motion: no-preference) and (update: fast)');
    preference.addEventListener('change', applyPreference);
    applyPreference();
  } else if (observer) activate(element, scene);

  return () => {
    observer?.unobserve(element);
    visible.delete(element);
    reset(element);
    scenes.delete(element);
    if (!scenes.size) {
      stop();
      preference?.removeEventListener('change', applyPreference);
      preference = undefined;
    }
  };
}
