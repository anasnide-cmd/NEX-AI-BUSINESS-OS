import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

// Global console.error patch & error listener to intercept internal Firebase Auth assertions in iframe environment
if (typeof window !== 'undefined') {
  const isIgnoredError = (msg: any): boolean => {
    if (!msg) return false;
    const errorString = typeof msg === 'string' ? msg : (msg?.message || msg?.reason || String(msg));
    return errorString.includes('Pending promise was never set') ||
           errorString.includes('INTERNAL ASSERTION FAILED');
  };

  const originalConsoleError = console.error;
  console.error = (...args: any[]) => {
    const errorString = args.map(arg => {
      if (typeof arg === 'string') return arg;
      if (arg && typeof arg === 'object') {
        try {
          return arg.message || JSON.stringify(arg);
        } catch {
          return String(arg);
        }
      }
      return String(arg);
    }).join(' ');

    if (isIgnoredError(errorString)) {
      console.warn('[Firebase Auth Assertion Handled]:', ...args);
      return;
    }
    originalConsoleError.apply(console, args);
  };

  window.addEventListener('error', (event) => {
    if (isIgnoredError(event.message) || isIgnoredError(event.error)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      event.stopPropagation();
      console.warn('[Intercepted non-fatal Firebase Auth assertion]:', event.message || event.error);
      return true;
    }
  }, true);

  window.addEventListener('unhandledrejection', (event) => {
    if (isIgnoredError(event.reason)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      event.stopPropagation();
      console.warn('[Intercepted non-fatal Firebase Auth rejection]:', event.reason);
      return true;
    }
  }, true);
}

// Initialize Firebase
export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);





