import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const androidDir = path.join(rootDir, 'android');
const isWin = process.platform === 'win32';
const gradleCmd = isWin ? 'gradlew.bat' : './gradlew';
const hasLocalReleaseKeystore =
  fs.existsSync(path.join(androidDir, 'keystore.properties')) ||
  Boolean(process.env.CUENTALO_KEYSTORE_PATH && process.env.CUENTALO_KEYSTORE_PASSWORD);
const forceDebug = process.argv.includes('--debug');
const forceRelease = process.argv.includes('--release');
const mode = forceRelease || (!forceDebug && hasLocalReleaseKeystore) ? 'assembleRelease' : 'assembleDebug';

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
    const localAppData = process.env.LOCALAPPDATA || '';
    const candidates = [
      'C:\\Program Files\\Android\\Android Studio\\jbr',
      'C:\\Program Files\\Eclipse Adoptium',
      'C:\\Program Files\\Java',
      'C:\\Program Files\\Microsoft',
      path.join(localAppData, 'HotDogBuildTools', 'jdk'),
    ];
    for (const base of candidates) {
      if (!base || !fs.existsSync(base)) continue;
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
    const localAppData = process.env.LOCALAPPDATA || '';
    const winCandidates = [
      path.join(localAppData, 'Android', 'Sdk'),
      path.join(localAppData, 'HotDogBuildTools', 'android-sdk'),
    ];
    for (const dir of winCandidates) {
      if (dir && fs.existsSync(dir)) return dir;
    }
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

// Never bundle a previously published APK inside the WebView assets of a new APK
const copiedWebAssetsDir = path.join(androidDir, 'app', 'src', 'main', 'assets', 'public');
if (fs.existsSync(copiedWebAssetsDir)) {
  for (const entry of fs.readdirSync(copiedWebAssetsDir)) {
    if (entry.toLowerCase().endsWith('.apk')) {
      fs.unlinkSync(path.join(copiedWebAssetsDir, entry));
    }
  }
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

const gradleArgs = [mode];
const hasNonAsciiPath = /[^\x00-\x7F]/.test(detectedSdk) || /[^\x00-\x7F]/.test(rootDir);
if (hasNonAsciiPath) {
  gradleArgs.push('-Pandroid.overridePathCheck=true');
}

const result = spawnSync(gradleCmd, gradleArgs, {
  cwd: androidDir,
  env,
  stdio: 'inherit',
  shell: isWin,
});

if (result.status !== 0) {
  console.error('❌ Falló la compilación Gradle del APK.');
  process.exit(result.status || 1);
}

const releaseSignedRel = path.join('android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
const releaseUnsignedRel = path.join('android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release-unsigned.apk');
const debugRel = path.join('android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');

let apkRel = debugRel;
let isInstallable = true;
if (mode === 'assembleRelease') {
  if (fs.existsSync(path.join(rootDir, releaseSignedRel))) {
    apkRel = releaseSignedRel;
  } else {
    apkRel = releaseUnsignedRel;
    isInstallable = false;
  }
}

const apkFullPath = path.join(rootDir, apkRel);
if (fs.existsSync(apkFullPath)) {
  console.log(`✅ APK generado correctamente en: ${apkRel}`);
  if (isInstallable) {
    const rootApk = path.join(rootDir, 'Cuentalo.apk');
    const publicApk = path.join(rootDir, 'public', 'cuentalo.apk');
    fs.copyFileSync(apkFullPath, rootApk);
    fs.copyFileSync(apkFullPath, publicApk);
    const sizeMb = (fs.statSync(apkFullPath).size / (1024 * 1024)).toFixed(2);
    console.log(`📦 Copiado a Cuentalo.apk y public/cuentalo.apk (${sizeMb} MB)`);
  } else {
    console.warn('⚠️ El APK release no está firmado (app-release-unsigned.apk). Configura android/keystore.properties para publicarlo.');
  }
} else {
  console.log('ℹ️ Compilación finalizada. Revisa android/app/build/outputs/apk/');
}
