import React from 'react';
import ReactDOM from 'react-dom/client';
import '@/assets/style.css';
import WelcomeApp from '@/entrypoints/welcome/App';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <WelcomeApp />
  </React.StrictMode>,
);
