// Compila el APK de depuración (para probar en el móvil).
// Configura el entorno (JDK 21 + Android SDK) y lanza Gradle.
const { spawnSync } = require('child_process');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const ANDROID_HOME = process.env.ANDROID_HOME
  || path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk');
const JAVA_HOME = process.env.JAVA_HOME
  || 'C:\\Users\\Joshua\\AppData\\Local\\Programs\\Eclipse Adoptium\\jdk-21.0.12.101-hotspot';

const env = {
  ...process.env,
  ANDROID_HOME,
  ANDROID_SDK_ROOT: ANDROID_HOME,
  JAVA_HOME,
  Path: `${JAVA_HOME}\\bin;${ANDROID_HOME}\\cmdline-tools\\latest\\bin;${ANDROID_HOME}\\platform-tools;${process.env.Path || ''}`,
};

const res = spawnSync(
  process.platform === 'win32' ? 'gradlew.bat' : './gradlew',
  ['assembleDebug', '--console=plain'],
  { cwd: path.join(ROOT, 'android'), env, stdio: 'inherit', shell: process.platform === 'win32' }
);
if (res.status !== 0) process.exit(res.status || 1);
console.log('APK en android/app/build/outputs/apk/debug/app-debug.apk');
