import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { buildZipBuffer, packageAndroidProjectZip } from './zipBuilder';

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));

test('buildZipBuffer produces valid PKZIP headers and round-trips compressed data', () => {
  const textContent = 'Amina AI Android Gradle Project Test '.repeat(12);
  const rawBuf = Buffer.from(textContent, 'utf8');
  const zip = buildZipBuffer([
    { name: 'hello/test.txt', data: rawBuf },
    { name: 'empty.bin', data: Buffer.alloc(0) },
  ]);

  // Local file header signature PK\x03\x04
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  const method = zip.readUInt16LE(8);
  assert.equal(method, 8);
  const expectedCrc = zlib.crc32(rawBuf) >>> 0;
  assert.equal(zip.readUInt32LE(14), expectedCrc);
  const compSize = zip.readUInt32LE(18);
  const nameLen = zip.readUInt16LE(26);
  const extraLen = zip.readUInt16LE(28);
  const dataStart = 30 + nameLen + extraLen;
  const compressedSlice = zip.subarray(dataStart, dataStart + compSize);
  const inflated = zlib.inflateRawSync(compressedSlice);
  assert.equal(inflated.toString('utf8'), textContent);

  // EOCD signature PK\x05\x06 at the end (no comment)
  assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50);
  assert.equal(zip.readUInt16LE(zip.length - 12), 2);
});

test('packageAndroidProjectZip includes complete Gradle, Kotlin, Manifest, and resource files', () => {
  const rootDir = path.resolve(TEST_DIR, '..');
  const zip = packageAndroidProjectZip(rootDir);
  assert.ok(zip.length > 5000);
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50);

  const zipText = zip.toString('latin1');
  const requiredPaths = [
    'Amina-AI-Android/settings.gradle.kts',
    'Amina-AI-Android/build.gradle.kts',
    'Amina-AI-Android/gradle.properties',
    'Amina-AI-Android/gradle/wrapper/gradle-wrapper.properties',
    'Amina-AI-Android/app/build.gradle.kts',
    'Amina-AI-Android/app/src/main/AndroidManifest.xml',
    'Amina-AI-Android/app/src/main/java/ai/amina/launcher/MainActivity.kt',
    'Amina-AI-Android/app/src/main/java/ai/amina/launcher/AminaAppLauncherModule.kt',
    'Amina-AI-Android/app/src/main/res/values/strings.xml',
    'Amina-AI-Android/app/src/main/res/values/themes.xml',
    'Amina-AI-Android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml',
  ];
  for (const p of requiredPaths) {
    assert.ok(zipText.includes(p), `Missing expected entry in ZIP: ${p}`);
  }
});

test('Android project has single MainActivity and valid current AMINA_APP_URL', () => {
  const rootDir = path.resolve(TEST_DIR, '..');
  const javaDir = path.join(rootDir, 'android-module/app/src/main/java/ai/amina/launcher');
  const files = fs.readdirSync(javaDir);
  assert.equal(files.includes('MainActivity.kt'), true);
  assert.equal(files.includes('AminaAppLauncherModule.kt'), true);
  assert.equal(files.includes('AminaWebViewHostExample.kt'), false);

  const gradle = fs.readFileSync(
    path.join(rootDir, 'android-module/app/build.gradle.kts'),
    'utf8',
  );
  assert.match(gradle, /applicationId = "ai\.amina\.launcher"/);
  assert.match(gradle, /AMINA_APP_URL/);
  assert.match(gradle, /https:\/\/ais-pre-gicziu2ioqtepijuruqtl6-33648251036\.europe-west2\.run\.app/);

  const manifest = fs.readFileSync(
    path.join(rootDir, 'android-module/app/src/main/AndroidManifest.xml'),
    'utf8',
  );
  assert.match(manifest, /android\.permission\.RECORD_AUDIO/);
  assert.match(manifest, /ai\.amina\.launcher\.MainActivity/);
  assert.match(manifest, /<queries>/);
});
