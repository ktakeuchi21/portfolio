import { gsap } from 'gsap';
import type { Icon } from '../components/WorkflowIcon.astro';

// All geometry lives on the SVG. Animate the packet and progress stroke on the same wire.
function workflow(scene: HTMLElement) {
  const timeline = gsap.timeline({ paused: true });

  function node(id: Icon, at: number, hold = .52) {
    const tile = scene.querySelector(`[data-node="${id}"]`)!;
    const shell = tile.querySelector('.shell');
    timeline
      .to(shell, { stroke: '#e36232', fill: '#fff4e9', strokeWidth: 4, duration: .13 }, at)
      .to(tile.querySelector('.face'), {
        scale: 1.07, transformOrigin: 'center', duration: .2, ease: 'sine.inOut', repeat: 1, yoyo: true,
      }, at)
      .to(shell, { stroke: '#23925d', fill: '#f4fff7', strokeWidth: 3.5, duration: .2 }, at + hold)
      .fromTo(tile.querySelector('.done'), { opacity: 0, scale: .4, transformOrigin: 'center' },
        { opacity: 1, scale: 1, duration: .27, ease: 'back.out(1.8)' }, at + hold);
  }

  function pass(from: Icon, to: Icon, at: number, duration = .62) {
    const wire = scene.querySelector(`[data-wire="${from}-${to}"]`)!;
    const packet = wire.querySelector('.packet');
    timeline
      .to(packet, { opacity: 1, duration: .08 }, at)
      .to(packet, { offsetDistance: '100%', duration, ease: 'none' }, at)
      .to(wire.querySelector('.trace'), { strokeDashoffset: 0, duration, ease: 'none' }, at)
      .to(packet, { opacity: 0, duration: .08 }, at + duration - .08);
  }
  return { timeline, node, pass };
}

export function handoffPreview(scene: HTMLElement, followUp: boolean) {
  const { timeline, node, pass } = workflow(scene);
  const branch = followUp ? 'followup' : 'review';
  node('intake', 0);
  pass('intake', 'route', .55);
  node('route', 1.17);
  pass('route', branch, 1.74, .8);
  node(branch, 2.54);
  pass(branch, 'support', 3.1, .8);
  node('support', 3.9);
  return timeline;
}

export function takeoutPreview(scene: HTMLElement) {
  const { timeline, node, pass } = workflow(scene);
  node('order', 0);
  pass('order', 'approve', .55);
  node('approve', 1.17, .7);
  pass('approve', 'agent', 1.9);
  node('agent', 2.52, 2.8);
  // The voice worker, model and phone connection support a single simulated call.
  (['aws', 'realtime', 'twilio'] as const).forEach((tool, i) => {
    const start = 2.87 + i * .6;
    pass('agent', tool, start, .7);
    node(tool, start + .7, .4);
  });
  pass('agent', 'restaurant', 5.44);
  node('restaurant', 6.06);
  return timeline;
}
