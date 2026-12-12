import fs from 'node:fs';
import path from 'node:path';

const androidDir = path.resolve('android');
const manifestPath = path.join(androidDir, 'app/src/main/AndroidManifest.xml');
const buildGradlePath = path.join(androidDir, 'app/build.gradle');
const colorsPath = path.join(androidDir, 'app/src/main/res/values/colors.xml');
const stylesPath = path.join(androidDir, 'app/src/main/res/values/styles.xml');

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
        '<manifest ',
        `<manifest `
      ).replace(
        '</manifest>',
        `    <uses-permission android:name="${p}" />\n</manifest>`
      );
    }
  }
  if (!manifest.includes('enableOnBackInvokedCallback')) {
    manifest = manifest.replace('<application', '<application android:enableOnBackInvokedCallback="true"');
  }
  fs.writeFileSync(manifestPath, manifest, 'utf8');
  console.log('✅ Updated AndroidManifest.xml permissions & back-invoked callback');
}

// 2. Apply versionName / versionCode from environment if provided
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

// 3. Brand emerald colors in colors.xml
fs.mkdirSync(path.dirname(colorsPath), { recursive: true });
fs.writeFileSync(
  colorsPath,
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="colorPrimary">#047857</color>
    <color name="colorPrimaryDark">#065F46</color>
    <color name="colorAccent">#10B981</color>
    <color name="ic_launcher_background">#047857</color>
</resources>
`,
  'utf8'
);

if (fs.existsSync(stylesPath)) {
  let styles = fs.readFileSync(stylesPath, 'utf8');
  if (!styles.includes('android:statusBarColor')) {
    styles = styles.replace(
      '</style>',
      '        <item name="android:statusBarColor">#047857</item>\n    </style>'
    );
    fs.writeFileSync(stylesPath, styles, 'utf8');
  }
}
console.log('✅ Branded Android colors & status bar');
