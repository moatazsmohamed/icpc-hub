import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { initMonitoring } from './lib/monitoring.js';
import './styles/global.css';

// الرصد قبل أول رندر: أي خطأ من أول لحظة بيتسجّل. لو مفيش DSN بيرجع false
// والواجهة بتكمل عادي.
initMonitoring();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);
