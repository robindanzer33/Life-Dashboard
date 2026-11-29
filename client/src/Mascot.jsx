import { motion } from 'motion/react';
import { haptic } from './lib.js';

// "Sprössi" – ein kleiner Topf-Kumpel. mood: 'happy' | 'calm' | 'party'
export default function Mascot({ size = 78, mood = 'calm' }) {
  const mouth = mood === 'calm' ? 'M44 69 q6 4 12 0' : 'M42 67 q8 10 16 0';
  return (
    <motion.svg
      className="mascot" width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="Sprössi"
      animate={mood === 'party' ? { y: [0, -10, 0], rotate: [0, -4, 4, 0] } : { y: [0, -2, 0] }}
      transition={{ duration: mood === 'party' ? 0.6 : 2.8, repeat: Infinity, ease: 'easeInOut' }}
      whileTap={{ scale: 0.86, rotate: -8 }}
      onTap={() => haptic('success')}
      style={{ cursor: 'pointer' }}
    >
      <g className="sway">
        <path d="M50 36 C 50 28, 50 22, 50 18" stroke="#26A06C" strokeWidth="4" strokeLinecap="round" fill="none" />
        <path d="M50 22 C 40 10, 26 12, 24 18 C 32 26, 44 26, 50 22 Z" fill="#3CC68A" />
        <path d="M50 18 C 58 6, 74 6, 78 12 C 70 22, 58 22, 50 18 Z" fill="#7EE0B0" />
      </g>
      <path d="M22 40 h56 a4 4 0 0 1 4 4 v4 a4 4 0 0 1 -4 4 H22 a4 4 0 0 1 -4 -4 v-4 a4 4 0 0 1 4 -4 z" fill="#FF8A3D" />
      <path d="M24 50 h52 l-6 34 a8 8 0 0 1 -8 7 H38 a8 8 0 0 1 -8 -7 z" fill="#FFA86A" />
      <g className="blink">
        <ellipse cx="40" cy="61" rx="3.6" ry="4.4" fill="#2B2340" />
        <ellipse cx="60" cy="61" rx="3.6" ry="4.4" fill="#2B2340" />
      </g>
      <circle cx="41.3" cy="59.6" r="1.2" fill="#fff" />
      <circle cx="61.3" cy="59.6" r="1.2" fill="#fff" />
      <path d={mouth} stroke="#2B2340" strokeWidth="3" strokeLinecap="round" fill={mood === 'calm' ? 'none' : '#C2410C'} />
      <circle cx="33" cy="69" r="4" fill="#FF6F91" opacity=".45" />
      <circle cx="67" cy="69" r="4" fill="#FF6F91" opacity=".45" />
    </motion.svg>
  );
}
