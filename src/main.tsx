// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './auth';
import { TemaProvider } from './tema';
import './styles.css';
import './attribution.css';
import './guia.css';
ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><TemaProvider><BrowserRouter><AuthProvider><App /></AuthProvider></BrowserRouter></TemaProvider></React.StrictMode>);
