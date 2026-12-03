import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const androidDir = path.join(rootDir, 'android');
const isWin = process.platform === 'win32';
const gradleCmd = isWin ? 'gradlew.bat' : './gradlew';
const mode = process.argv.includes('--release') ? 'assembleRelease' : 'assembleDebug';

if (!fs.existsSync(androidDir)) {
  console.error('❌ No existe la carpeta /android. Ejecuta primero: npx cap add android');
  process.exit(1);
}

// Auto-detect JDK 21+ (required by Capacitor 9 / Gradle 9.8 / AGP 9.4), including Android Studio's bundled JBR
function findJavaHome() {
  if (process.env.JAVA_HOME && fs.existsSync(path.join(process.env.JAVA_HOME, 'bin', isWin ? 'java.exe' : 'java'))) {
    return process.env.JAVA_HOME;
  }
  if (isWin) {
    const candidates = [
      'C:\\Program Files\\Android\\Android Studio\\jbr',
      'C:\\Program Files\\Eclipse Adoptium',
      'C:\\Program Files\\Java',
      'C:\\Program Files\\Microsoft',
    ];
    for (const base of candidates) {
      if (!fs.existsSync(base)) continue;
      if (fs.existsSync(path.join(base, 'bin', 'java.exe'))) return base;
      const subs = fs.readdirSync(base).filter((d) => /jdk-?2[1-9]|jdk-?3\d|jbr/i.test(d)).sort().reverse();
      for (const sub of subs) {
        const full = path.join(base, sub);
        if (fs.existsSync(path.join(full, 'bin', 'java.exe'))) return full;
      }
    }
  }
  return null;
}

function getJavaMajorVersion(javaBin) {
  const res = spawnSync(javaBin, ['-version'], { encoding: 'utf8' });
  const out = `${res.stdout || ''}\n${res.stderr || ''}`;
  const m = out.match(/version\s+"(\d+)(?:\.(\d+))?/);
  if (!m) return null;
  const first = Number(m[1]);
  return first === 1 && m[2] ? Number(m[2]) : first;
}

function findAndroidSdk() {
  for (const envVar of [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT]) {
    if (envVar && fs.existsSync(envVar)) return envVar;
  }
  if (isWin) {
    const winDefault = path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk');
    if (fs.existsSync(winDefault)) return winDefault;
  } else {
    const unixCandidates = [
      path.join(process.env.HOME || '', 'Library', 'Android', 'sdk'),
      path.join(process.env.HOME || '', 'Android', 'Sdk'),
    ];
    for (const dir of unixCandidates) {
      if (fs.existsSync(dir)) return dir;
    }
  }
  return null;
}

const detectedJavaHome = findJavaHome();
const javaBin = detectedJavaHome
  ? path.join(detectedJavaHome, 'bin', isWin ? 'java.exe' : 'java')
  : 'java';
const javaMajor = getJavaMajorVersion(javaBin);

if (!javaMajor) {
  console.error('❌ No se detectó Java JDK 21+. Instala Android Studio (incluye JBR 21) o JDK 21 y vuelve a ejecutar `npm run build:apk`.');
  process.exit(1);
}
if (javaMajor < 21) {
  console.error(`❌ Se detectó Java ${javaMajor}, pero Capacitor 9 / Gradle 9.8 requiere JDK 21+. Instala Android Studio o JDK 21 y configura JAVA_HOME.`);
  process.exit(1);
}

const detectedSdk = findAndroidSdk();
if (!detectedSdk) {
  console.error('❌ No se detectó Android SDK (ANDROID_HOME). Instala Android Studio y descarga Android SDK Platform 37 / Platform-Tools.');
  process.exit(1);
}

const env = {
  ...process.env,
  ...(detectedJavaHome ? { JAVA_HOME: detectedJavaHome } : {}),
  ANDROID_HOME: detectedSdk,
  ANDROID_SDK_ROOT: detectedSdk,
};

const activeUrl = (process.env.CAPACITOR_SERVER_URL || 'https://cuentalo.vercel.app').replace(/\/$/, '');
console.log(`🌐 Live App Stream URL: ${activeUrl}`);
console.log(`☕ Java ${javaMajor}${detectedJavaHome ? ` (${detectedJavaHome})` : ''}`);
console.log(`🤖 Android SDK: ${detectedSdk}`);
console.log(`🔨 Compilando APK (${mode})...`);

const result = spawnSync(gradleCmd, [mode], {
  cwd: androidDir,
  env,
  stdio: 'inherit',
  shell: isWin,
});

if (result.status !== 0) {
  console.error('❌ Falló la compilación Gradle del APK.');
  process.exit(result.status || 1);
}

const apkRel = mode === 'assembleRelease'
  ? path.join('android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release-unsigned.apk')
  : path.join('android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');

if (fs.existsSync(path.join(rootDir, apkRel))) {
  console.log(`✅ APK generado correctamente en: ${apkRel}`);
} else {
  console.log('ℹ️ Compilación finalizada. Revisa android/app/build/outputs/apk/');
}
