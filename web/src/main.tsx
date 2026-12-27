import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AppRoot } from './App.js';
import './styles.css';

const root = createRoot(document.getElementById('root') as HTMLElement);
root.render(
  <StrictMode>
    <AppRoot />
  </StrictMode>,
);
