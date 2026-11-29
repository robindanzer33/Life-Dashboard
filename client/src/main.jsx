import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import '@fontsource-variable/nunito';
import './styles.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <MotionConfig reducedMotion="user" transition={{ type: 'spring', stiffness: 520, damping: 34 }}>
    <App />
  </MotionConfig>
);
