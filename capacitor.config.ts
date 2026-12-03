import type { CapacitorConfig } from '@capacitor/cli';

// Live App Stream URL: points the Android WebView directly to the deployed web frontend
// so any Vercel deploy reflects immediately in the APK without rebuilding.
// Override via CAPACITOR_SERVER_URL before running `npm run build:apk`
// (default: https://cuentalo.vercel.app; for local USB dev use http://localhost:5173 + `adb reverse tcp:5173 tcp:5173`).
const serverUrl = (process.env.CAPACITOR_SERVER_URL || 'https://cuentalo.vercel.app').replace(/\/$/, '');
const isHttpDev = serverUrl.startsWith('http://');

const config: CapacitorConfig = {
  appId: 'app.cuentalo.mobile',
  appName: 'Cuéntalo',
  webDir: 'dist',
  backgroundColor: '#0C0C0E',
  server: {
    url: serverUrl,
    cleartext: isHttpDev,
    androidScheme: 'https',
    errorPath: 'offline.html',
  },
  plugins: {
    SystemBars: {
      style: 'DARK',
      insetsHandling: 'native',
    },
  },
  android: {
    appendUserAgent: 'CuentaloAndroidApp/1.0',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: isHttpDev,
  },
};

export default config;
