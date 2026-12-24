/* "Send proof": today's result as a picture to send to whoever keeps you honest. */
import { mascot, bossArt } from './mascot.js';

const load = svg => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = reject;
  // A stand-alone SVG needs its namespace and a size.
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" '));
});

export async function proofCard({ title, date, streak, xp, minutes, combo, boss }) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const g = canvas.getContext('2d');
  await document.fonts.load('100px Anton');
  await document.fonts.load('700 40px "Barlow Condensed"');
  const text = (value, x, y, size, color = '#fff', font = 'Anton') => {
    g.font = font === 'Anton' ? `${size}px Anton` : `700 ${size}px "Barlow Condensed"`;
    g.fillStyle = color;
    g.fillText(value, x, y);
  };

  g.fillStyle = '#0d0d0d';
  g.fillRect(0, 0, 1080, 1350);
  // Falling blocks as the backdrop.
  g.fillStyle = 'rgba(212,255,58,.12)';
  [[60, 90, 60], [930, 180, 150], [840, 40, 60], [80, 420, 170], [950, 560, 60], [40, 760, 60]].forEach(([x, y, h]) => { g.beginPath(); g.rect(x, y, 90, h); g.fill(); });

  g.textAlign = 'center';
  text(date.toUpperCase(), 540, 110, 40, '#d4ff3a', 'Barlow');
  text(title.toUpperCase(), 540, 250, 116);
  g.drawImage(await load(mascot('party')), 300, 290, 480, 480);
  text(String(streak), 540, 990, 230, '#d4ff3a');
  text('DAY STREAK', 540, 1060, 50);
  [[`${xp}`, 'XP'], [`${minutes}`, 'MIN'], [`x${combo}`, 'COMBO']].forEach(([value, name], i) => {
    text(value, 220 + i * 320, 1190, 76);
    text(name, 220 + i * 320, 1236, 34, '#a3a3a3', 'Barlow');
  });
  if (boss) g.drawImage(await load(bossArt(boss.id, boss.down)), 830, 800, 170, 170);
  text('MORNING DROP', 540, 1315, 34, '#d4ff3a', 'Barlow');
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  return new File([blob], 'morning-drop.png', { type: 'image/png' });
}
