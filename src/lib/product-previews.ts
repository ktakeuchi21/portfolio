import { gsap } from 'gsap';
import { takeoutPreview } from './workflow-preview';

// Build a timeline only on demand. Reverting it restores the original still.
export const previewTimelines = {
  'what-i-made': cookingPreview,
  'table-for-one': takeoutPreview,
  interlude: interludePreview,
  'next-chapter': nextChapterPreview,
};
export type PreviewSlug = keyof typeof previewTimelines;

function cookingPreview(scene: HTMLElement) {
  const part = gsap.utils.selector(scene);
  const photo = part('.pavlova');
  const center = '320 163.5';
  return gsap.timeline({ paused: true, defaults: { duration: .46, ease: 'power3.inOut' } })
    .to(part('.ratatouille .print'), { x: -160, opacity: 0 }, 0)
    .to(part('.plov .print'), { x: 160, opacity: 0 }, 0)
    .to(part('.pavlova .caption, .pavlova .paper'), { opacity: 0, duration: .25 }, 0)
    .to(photo, { scale: 1.55, svgOrigin: center, y: 26, duration: .64 }, 0)
    .to(part('.capture'), { opacity: 1, duration: .26 }, .4)
    .to(part('.flash'), { opacity: .85, duration: .09 }, 1.04)
    .to(part('.capture'), { opacity: 0, duration: .26 }, 1.13)
    .to(photo, { x: -142, y: 6, rotation: -5, scale: .85, duration: .72 }, 1.16)
    .to(part('.pavlova .date, .pavlova .paper'), { opacity: 1 }, 1.28)
    .to(part('.atlas'), { opacity: .065 }, 1.25)
    .fromTo(part('.entry'), { x: 38 }, { opacity: 1, x: 0 }, 1.59)
    .fromTo(part('.notes'), { y: 12 }, { opacity: 1, y: 0 }, 2.12)
    .fromTo(part('.saved'), { y: 12 }, { opacity: 1, y: 0, ease: 'back.out(1.4)' }, 3.04)
    .to(part('.entry'), { opacity: 0, y: -20 }, 4.33)
    .to(photo, { x: -142, y: 41, rotation: -8, scale: .56, duration: .78 }, 4.4)
    .to(part('.pavlova .date'), { opacity: 0, duration: .18 }, 4.44)
    .to(part('.pavlova .caption'), { opacity: 1, duration: .22 }, 4.64)
    .to(part('.atlas'), { opacity: 1, duration: .78 }, 4.46)
    .to(part('.map-copy'), { opacity: 1 }, 4.76)
    .fromTo(part('.trail'), { opacity: 0 }, { opacity: 1, strokeDashoffset: -52, duration: .83 }, 4.98)
    .fromTo(part('.marker'), { y: -26 }, { y: 0, opacity: 1, ease: 'back.out(1.5)' }, 5.61);
}

function interludePreview(scene: HTMLElement) {
  const part = gsap.utils.selector(scene);
  const center = '320 190';
  const tl = gsap.timeline({ paused: true, defaults: { duration: .48, ease: 'power3.inOut' } });
  // Three seconds of the lesson at the app's default 1.5× playback speed.
  const times = part('.elapsed');
  times.slice(1).forEach((stamp, i) => {
    const at = 1.16 + (i + 1) / 1.5;
    tl.set(times[i], { opacity: 0 }, at).set(stamp, { opacity: 1 }, at);
  });
  return tl
    .to(part('.back'), { opacity: 0, y: 36, scale: .86, svgOrigin: center }, 0)
    .to(part('.book'), { scale: 1.05, y: -9, svgOrigin: center, duration: .3 }, 0)
    .to(part('.book'), { rotation: -13, x: -580, duration: .72 }, .28)
    .fromTo(part('.reader'), { x: 70 }, { opacity: 1, x: 0, duration: .65 }, .31)
    .fromTo(part('.player'), { y: 18, opacity: 0 }, { y: 0, opacity: 1 }, .78)
    .fromTo(part('.highlight'), { scaleX: 0, svgOrigin: '92 212' }, { scaleX: 1, duration: 1, ease: 'power1.inOut' }, 1.34)
    .to(part('.wave'), {
      scaleY: i => .16 + (i % 4) * .09, transformOrigin: 'center',
      stagger: .014, duration: .21, yoyo: true, repeat: 9, ease: 'sine.inOut',
    }, 1.12)
    .to(part('.reader'), { scale: .85, rotation: -5, svgOrigin: center, opacity: .45, duration: .6 }, 3.35)
    .fromTo(part('.note'), { y: 208, rotation: 8, svgOrigin: center }, { y: -4, rotation: 2, opacity: 1, duration: .62 }, 3.38)
    .fromTo(part('.underline'), { strokeDasharray: 270, strokeDashoffset: 270 }, { strokeDashoffset: 0 }, 4.14)
    .fromTo(part('.saved'), { y: 10, opacity: 0 }, { opacity: 1, y: 0 }, 4.68)
    .to(part('.reader, .note'), { opacity: 0, scale: .72, y: 35, svgOrigin: center }, 5.87)
    .to(part('.book'), { x: 0, y: -47, scale: .94, rotation: 0, duration: .68 }, 5.95)
    .fromTo(part('.resume'), { y: -64 }, { opacity: 1, y: 0, ease: 'back.out(1.2)' }, 6.57)
    .to(part('.ribbon'), { scaleY: 1.27, svgOrigin: '468 58', yoyo: true, repeat: 1, duration: .24 }, 6.65);
}

function nextChapterPreview(scene: HTMLElement) {
  const part = gsap.utils.selector(scene);
  return gsap.timeline({ paused: true, defaults: { duration: .46, ease: 'power3.inOut' } })
    .to(part('.chain'), { rotation: 11, svgOrigin: '386 140', yoyo: true, repeat: 1, duration: .25 }, 0)
    .to(part('.glow'), { opacity: 1 }, .1)
    .to(part('.lit'), { opacity: .55 }, .1)
    .to(part('.brackets'), { scale: .94, svgOrigin: '320 164', duration: .3 }, .3)
    .to(part('.flash'), { opacity: .86, duration: .09 }, .6)
    .to(part('.camera, .glow, .lit'), { opacity: 0, duration: .32 }, .69)
    .to(part('.item'), { svgOrigin: '320 162', scale: .65, x: -146, duration: .69 }, .72)
    .fromTo(part('.record'), { y: 24 }, { opacity: 1, y: 0 }, .91)
    .to(part('.recorder'), { x: 75, y: -239, scale: .85, svgOrigin: '320 325', duration: .65 }, .76)
    .fromTo(part('.voice-note'), { x: 18 }, { opacity: 1, x: 0 }, 1.23)
    .to(part('.voice-bar'), {
      scaleY: i => .18 + .1 * (i % 4), transformOrigin: 'center',
      stagger: .022, duration: .18, yoyo: true, repeat: 7, ease: 'sine.inOut',
    }, 1.26)
    .fromTo(part('.stored'), { y: 9, opacity: 0 }, { opacity: 1, y: 0 }, 2.39)
    .to(part('.recorder, .voice-note'), { opacity: 0, x: '+=25', duration: .32 }, 3.33)
    .fromTo(part('.research'), { x: -20 }, { opacity: 1, x: 0 }, 3.56)
    .fromTo(part('.selection'), { y: 11, opacity: 0 }, { opacity: 1, y: 0 }, 4.32)
    .to(part('.research'), { opacity: 0, y: -19, duration: .34 }, 5.6)
    .fromTo(part('.listings'), { y: 19 }, { opacity: 1, y: 0 }, 5.83)
    .fromTo(part('.listing'), { y: 12, opacity: 0 }, { y: 0, opacity: 1, stagger: .22 }, 6.09)
    .fromTo(part('.review'), { y: 8, opacity: 0 }, { y: 0, opacity: 1 }, 7.06);
}
