import fs from 'node:fs';
import path from 'node:path';

const androidDir = path.resolve('android');
const manifestPath = path.join(androidDir, 'app/src/main/AndroidManifest.xml');
const buildGradlePath = path.join(androidDir, 'app/build.gradle');
const colorsPath = path.join(androidDir, 'app/src/main/res/values/colors.xml');
const launcherBgPath = path.join(androidDir, 'app/src/main/res/values/ic_launcher_background.xml');
const anydpiDir = path.join(androidDir, 'app/src/main/res/mipmap-anydpi-v26');

// 1. Ensure AndroidManifest.xml has notification, vibrate, and network permissions
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  const perms = [
    'android.permission.INTERNET',
    'android.permission.ACCESS_NETWORK_STATE',
    'android.permission.POST_NOTIFICATIONS',
    'android.permission.VIBRATE'
  ];
  for (const p of perms) {
    if (!manifest.includes(p)) {
      manifest = manifest.replace(
        '</manifest>',
        `    <uses-permission android:name="${p}" />\n</manifest>`
      );
    }
  }
  if (!manifest.includes('enableOnBackInvokedCallback')) {
    manifest = manifest.replace('<application', '<application android:enableOnBackInvokedCallback="true"');
  }
  fs.writeFileSync(manifestPath, manifest, 'utf8');
  console.log('✅ Updated AndroidManifest.xml permissions');
}

// 2. Apply versionName / versionCode from environment
if (fs.existsSync(buildGradlePath)) {
  let gradle = fs.readFileSync(buildGradlePath, 'utf8');
  const versionName = process.env.APP_VERSION_NAME || '1.0.0';
  const versionCode = process.env.APP_VERSION_CODE || '1';
  gradle = gradle
    .replace(/versionCode\s+\d+/, `versionCode ${versionCode}`)
    .replace(/versionName\s+"[^"]+"/, `versionName "${versionName}"`);
  fs.writeFileSync(buildGradlePath, gradle, 'utf8');
  console.log(`✅ Set Android versionName=${versionName}, versionCode=${versionCode}`);
}

// 3. Remove adaptive icon XML wrapper so Android uses our pure transparent Y logo (no colored box!)
if (fs.existsSync(anydpiDir)) {
  for (const f of ['ic_launcher.xml', 'ic_launcher_round.xml']) {
    const target = path.join(anydpiDir, f);
    if (fs.existsSync(target)) fs.unlinkSync(target);
  }
}

// 4. Keep clean brand colors & transparent/white fallback
fs.mkdirSync(path.dirname(colorsPath), { recursive: true });
fs.writeFileSync(
  colorsPath,
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="colorPrimary">#047857</color>
    <color name="colorPrimaryDark">#065F46</color>
    <color name="colorAccent">#10B981</color>
</resources>
`,
  'utf8'
);

fs.writeFileSync(
  launcherBgPath,
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#00000000</color>
</resources>
`,
  'utf8'
);
console.log('✅ Configured background-free transparent Y launcher icon');
