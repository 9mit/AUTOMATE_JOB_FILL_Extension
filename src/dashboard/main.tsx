// Polyfill Iterator.prototype before any imported module evaluates
if (typeof (globalThis as any).Iterator === 'undefined') {
  (globalThis as any).Iterator = function () {};
  (globalThis as any).Iterator.prototype = {};
} else if (!(globalThis as any).Iterator.prototype) {
  (globalThis as any).Iterator.prototype = {};
}
if (typeof (globalThis as any).Iterator.prototype.join !== 'function') {
  (globalThis as any).Iterator.prototype.join = function (sep?: string) {
    return Array.from(this as any).join(sep);
  };
}

import React from 'react';
import ReactDOM from 'react-dom/client';
import Dashboard from './Dashboard';
import '../index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Dashboard />
  </React.StrictMode>
);
