import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import '@fontsource-variable/bricolage-grotesque/index.css';
import '@fontsource-variable/figtree/index.css';
import './style.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <BrowserRouter><MotionConfig reducedMotion="user"><App /></MotionConfig></BrowserRouter>
);