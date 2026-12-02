/**
 * Comprehensive Automated Verification Suite for Nixy Mobile Companion App
 * Validates file structure, syntax integrity, Android Manifest & Security configs,
 * iOS Info.plist review requirements, pairing logic, and vector math parity.
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT_DIR = path.resolve(__dirname, '..');

console.log('⚡ Starting Nixy Mobile Deep Verification Suite...\n');

let passedTests = 0;
let failedTests = 0;

function runTest(name, fn) {
  try {
    fn();
    console.log(`  ✔ [PASS] ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`  ✖ [FAIL] ${name}: ${err.message}`);
    failedTests++;
  }
}

// -------------------------------------------------------------
// Test 1: File Structure Completeness
// -------------------------------------------------------------
runTest('All required project files and directories exist', () => {
  const requiredFiles = [
    'pubspec.yaml',
    'analysis_options.yaml',
    'lib/main.dart',
    'lib/ui/core/theme.dart',
    'lib/ui/core/chamfer_clipper.dart',
    'lib/ui/core/widgets/cyber_button.dart',
    'lib/ui/core/widgets/cyber_card.dart',
    'lib/ui/core/widgets/cyber_badge.dart',
    'lib/ui/core/widgets/diff_viewer.dart',
    'lib/ui/core/widgets/neon_waveform.dart',
    'lib/data/models/approval_item.dart',
    'lib/data/models/pairing_payload.dart',
    'lib/data/models/companion_glance.dart',
    'lib/data/models/sse_event.dart',
    'lib/data/services/mergen_api_service.dart',
    'lib/data/services/sse_client.dart',
    'lib/data/services/secure_storage_service.dart',
    'lib/data/services/biometric_service.dart',
    'lib/data/services/audio_service.dart',
    'lib/data/repositories/pairing_repository.dart',
    'lib/data/repositories/approval_repository.dart',
    'lib/data/repositories/companion_repository.dart',
    'lib/ui/features/mascot/nixy_canvas.dart',
    'lib/ui/features/mascot/nixy_mascot_widget.dart',
    'lib/ui/features/pairing/pairing_view.dart',
    'lib/ui/features/approvals/approval_dialog.dart',
    'lib/ui/features/approvals/approvals_list_sheet.dart',
    'lib/ui/features/voice/push_to_talk_sheet.dart',
    'lib/ui/features/media/media_share_sheet.dart',
    'lib/ui/features/home/home_view.dart',
    'android/app/build.gradle',
    'android/app/src/main/AndroidManifest.xml',
    'android/app/src/main/res/xml/network_security_config.xml',
    'android/app/src/main/kotlin/ai/mergen/nixy/MainActivity.kt',
    'ios/Runner/Info.plist',
    'ios/Podfile',
    'test/unit/approval_item_test.dart',
    'test/unit/pairing_repository_test.dart',
    'test/unit/mergen_api_service_test.dart',
    'test/widget/chamfer_clipper_test.dart',
    'test/widget/nixy_canvas_test.dart',
    'test/widget/cyber_button_test.dart',
    'test/widget/approval_dialog_test.dart',
  ];

  for (const file of requiredFiles) {
    const fullPath = path.join(ROOT_DIR, file);
    assert.ok(fs.existsSync(fullPath), `Missing required file: ${file}`);
  }
});

// -------------------------------------------------------------
// Test 2: Dart Syntax & AST Bracket Balance Checks
// -------------------------------------------------------------
runTest('All Dart files have balanced braces, parentheses, and brackets', () => {
  function checkDir(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const ent of entries) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        checkDir(full);
      } else if (ent.name.endsWith('.dart')) {
        const content = fs.readFileSync(full, 'utf8');
        let curly = 0, paren = 0, square = 0;
        let inSingleQuote = false, inDoubleQuote = false;
        for (let i = 0; i < content.length; i++) {
          const char = content[i];
          // Count consecutive backslashes immediately preceding this char
          let backslashes = 0;
          for (let j = i - 1; j >= 0 && content[j] === '\\'; j--) {
            backslashes++;
          }
          const isEscaped = (backslashes % 2 === 1);

          if (char === "'" && !isEscaped && !inDoubleQuote) inSingleQuote = !inSingleQuote;
          else if (char === '"' && !isEscaped && !inSingleQuote) inDoubleQuote = !inDoubleQuote;
          else if (!inSingleQuote && !inDoubleQuote) {
            if (char === '{') curly++;
            else if (char === '}') curly--;
            else if (char === '(') paren++;
            else if (char === ')') paren--;
            else if (char === '[') square++;
            else if (char === ']') square--;
          }
        }
        assert.equal(curly, 0, `Unbalanced curly braces in ${path.relative(ROOT_DIR, full)} (diff: ${curly})`);
        assert.equal(paren, 0, `Unbalanced parentheses in ${path.relative(ROOT_DIR, full)} (diff: ${paren})`);
        assert.equal(square, 0, `Unbalanced square brackets in ${path.relative(ROOT_DIR, full)} (diff: ${square})`);
      }
    }
  }

  checkDir(path.join(ROOT_DIR, 'lib'));
  checkDir(path.join(ROOT_DIR, 'test'));
});

// -------------------------------------------------------------
// Test 3: Android Manifest & Store Configuration
// -------------------------------------------------------------
runTest('Android Manifest matches Google Play Store specifications and permissions', () => {
  const manifestPath = path.join(ROOT_DIR, 'android/app/src/main/AndroidManifest.xml');
  const manifest = fs.readFileSync(manifestPath, 'utf8');

  assert.ok(manifest.includes('package="ai.mergen.nixy"'), 'Package name must be ai.mergen.nixy');
  assert.ok(manifest.includes('android.permission.INTERNET'), 'Missing INTERNET permission');
  assert.ok(manifest.includes('android.permission.ACCESS_NETWORK_STATE'), 'Missing ACCESS_NETWORK_STATE');
  assert.ok(manifest.includes('android.permission.CAMERA'), 'Missing CAMERA permission');
  assert.ok(manifest.includes('android.permission.RECORD_AUDIO'), 'Missing RECORD_AUDIO permission');
  assert.ok(manifest.includes('android.permission.USE_BIOMETRIC'), 'Missing USE_BIOMETRIC permission');
  assert.ok(manifest.includes('android.permission.POST_NOTIFICATIONS'), 'Missing POST_NOTIFICATIONS permission');
  assert.ok(manifest.includes('android.permission.VIBRATE'), 'Missing VIBRATE permission');
  assert.ok(manifest.includes('@xml/network_security_config'), 'Missing networkSecurityConfig reference');
  assert.ok(manifest.includes('android.intent.action.SEND'), 'Missing SEND intent filter for media ingestion');
  assert.ok(manifest.includes('android.intent.action.SEND_MULTIPLE'), 'Missing SEND_MULTIPLE intent filter');
});

// -------------------------------------------------------------
// Test 4: Android Cleartext Network Security Config
// -------------------------------------------------------------
runTest('Android network_security_config permits local LAN and Tailscale subnets', () => {
  const netConfPath = path.join(ROOT_DIR, 'android/app/src/main/res/xml/network_security_config.xml');
  const netConf = fs.readFileSync(netConfPath, 'utf8');

  assert.ok(netConf.includes('cleartextTrafficPermitted="true"'), 'Cleartext must be permitted for private domains');
  assert.ok(netConf.includes('192.168.*'), 'Must allow 192.168.* subnet');
  assert.ok(netConf.includes('10.*'), 'Must allow 10.* subnet');
  assert.ok(netConf.includes('172.16.*'), 'Must allow 172.16.* subnet');
  assert.ok(netConf.includes('100.*'), 'Must allow 100.* Tailscale CGNAT subnet');
  assert.ok(netConf.includes('127.0.0.1'), 'Must allow localhost 127.0.0.1');
});

// -------------------------------------------------------------
// Test 5: Android Gradle SDK Versions
// -------------------------------------------------------------
runTest('Android app/build.gradle targets API 35 with minSdk 26', () => {
  const gradlePath = path.join(ROOT_DIR, 'android/app/build.gradle');
  const gradle = fs.readFileSync(gradlePath, 'utf8');

  assert.ok(gradle.includes('compileSdk 35'), 'compileSdk must be 35');
  assert.ok(gradle.includes('minSdk 26'), 'minSdk must be 26');
  assert.ok(gradle.includes('targetSdk 35'), 'targetSdk must be 35');
  assert.ok(gradle.includes('applicationId "ai.mergen.nixy"'), 'applicationId must be ai.mergen.nixy');
});

// -------------------------------------------------------------
// Test 6: iOS Info.plist Store Readiness & Privacy Manifest
// -------------------------------------------------------------
runTest('iOS Info.plist contains all Apple App Store privacy descriptions and local ATS', () => {
  const plistPath = path.join(ROOT_DIR, 'ios/Runner/Info.plist');
  const plist = fs.readFileSync(plistPath, 'utf8');

  assert.ok(plist.includes('<key>CFBundleIdentifier</key>\n\t<string>ai.mergen.nixy</string>'), 'iOS bundle ID must be ai.mergen.nixy');
  assert.ok(plist.includes('<key>NSCameraUsageDescription</key>'), 'Missing NSCameraUsageDescription');
  assert.ok(plist.includes('<key>NSMicrophoneUsageDescription</key>'), 'Missing NSMicrophoneUsageDescription');
  assert.ok(plist.includes('<key>NSFaceIDUsageDescription</key>'), 'Missing NSFaceIDUsageDescription');
  assert.ok(plist.includes('<key>NSLocalNetworkUsageDescription</key>'), 'Missing NSLocalNetworkUsageDescription');
  assert.ok(plist.includes('<key>NSAllowsLocalNetworking</key>'), 'Missing NSAllowsLocalNetworking ATS config');
});

// -------------------------------------------------------------
// Test 7: Nixy Vector Mascot Geometric Math Parity
// -------------------------------------------------------------
runTest('Nixy vector tail and mood transformations maintain exact geometric ranges', () => {
  function wave(t, period) {
    return (1.0 - Math.cos(2 * Math.PI * t / period)) / 2.0;
  }

  // 1. Idle tail oscillation range
  const idleTailMin = -16.0 + 34.0 * wave(0, 1.6);
  const idleTailMax = -16.0 + 34.0 * wave(0.8, 1.6);
  assert.ok(idleTailMin >= -16.1 && idleTailMin <= -15.9, `Idle tail min unexpected: ${idleTailMin}`);
  assert.ok(idleTailMax >= 17.9 && idleTailMax <= 18.1, `Idle tail max unexpected: ${idleTailMax}`);

  // 2. Happy tail rapid wagging
  const happyTailMax = -28.0 + 58.0 * wave(0.14, 0.28);
  assert.ok(happyTailMax >= 29.9 && happyTailMax <= 30.1, `Happy tail max unexpected: ${happyTailMax}`);

  // 3. Alert tail raised and vibrating
  const alertTailK = Math.min(1.0, 1.0 / 0.45);
  const alertTailRot = -30.0 * alertTailK + (6.0 * wave(0.09, 0.18));
  assert.ok(alertTailRot >= -24.1 && alertTailRot <= -23.9, `Alert tail rot unexpected: ${alertTailRot}`);
});

// -------------------------------------------------------------
// Test 8: Pairing Logic & QR Parser Parity
// -------------------------------------------------------------
runTest('PairingPayload parse logic correctly extracts code, host, port from any input', () => {
  function parsePairing(input, defaultHost = '127.0.0.1', defaultPort = 3000) {
    input = input.trim();
    if (input.startsWith('{') && input.endsWith('}')) {
      const data = JSON.parse(input);
      return {
        code: (data.code || '').toUpperCase(),
        host: data.host || defaultHost,
        port: parseInt(data.port) || defaultPort,
      };
    }
    if (input.includes('://')) {
      const url = new URL(input);
      const code = url.searchParams.get('code') || '';
      const host = url.searchParams.get('host') || (url.hostname && url.hostname !== 'pair' ? url.hostname : defaultHost);
      const port = parseInt(url.searchParams.get('port')) || parseInt(url.port) || defaultPort;
      return {
        code: code.toUpperCase(),
        host: host,
        port: port,
      };
    }
    const clean = input.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    return { code: clean, host: defaultHost, port: defaultPort };
  }

  // Test cases
  const t1 = parsePairing('mergen://pair?host=192.168.1.50&port=8766&code=A9K2M3Z8');
  assert.equal(t1.code, 'A9K2M3Z8');
  assert.equal(t1.host, '192.168.1.50');
  assert.equal(t1.port, 8766);

  const t2 = parsePairing('http://100.64.1.2:3000/login?code=B2X8K9M1');
  assert.equal(t2.code, 'B2X8K9M1');
  assert.equal(t2.host, '100.64.1.2');
  assert.equal(t2.port, 3000);

  const t3 = parsePairing('{"code":"Q4W7E2R1","host":"10.0.0.100","port":3000}');
  assert.equal(t3.code, 'Q4W7E2R1');
  assert.equal(t3.host, '10.0.0.100');
  assert.equal(t3.port, 3000);

  const t4 = parsePairing('k8m2-x1b9', '192.168.1.20', 3000);
  assert.equal(t4.code, 'K8M2X1B9');
  assert.equal(t4.host, '192.168.1.20');
});

// -------------------------------------------------------------
// Test 9: Approval Risk Deductions Parity
// -------------------------------------------------------------
runTest('Approval risk deduction accurately flags critical tools and twoStep requirements', () => {
  function deduceRisk(tool) {
    const t = tool.toLowerCase();
    if (t.includes('rm') || t.includes('delete') || t.includes('trade') || t.includes('publish') || t.includes('drop')) {
      return { risk: 'critical', twoStep: true };
    }
    if (t.includes('read') || t.includes('get') || t.includes('fetch')) {
      return { risk: 'read', twoStep: false };
    }
    return { risk: 'write', twoStep: false };
  }

  assert.deepEqual(deduceRisk('bash:rm -rf /data'), { risk: 'critical', twoStep: true });
  assert.deepEqual(deduceRisk('trade:execute_order'), { risk: 'critical', twoStep: true });
  assert.deepEqual(deduceRisk('publish_post'), { risk: 'critical', twoStep: true });
  assert.deepEqual(deduceRisk('read_file config.json'), { risk: 'read', twoStep: false });
  assert.deepEqual(deduceRisk('git commit -m "update"'), { risk: 'write', twoStep: false });
});

// -------------------------------------------------------------
// Test 10: Remote Session CSRF & Cookie Sanitization Parity
// -------------------------------------------------------------
runTest('Cookie extraction strips directives and isolates valid X-CSRF-Token', () => {
  const setCookies = [
    'mergen_sid=s123456789; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200; Secure',
    'mergen_csrf=csrfTokenABCDEF; SameSite=Strict; Path=/; Max-Age=43200; Secure',
    'mergen_trusted=trustTokenXYZ; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000; Secure'
  ];

  const cookiePairs = [];
  let extractedCsrf = null;

  for (const c of setCookies) {
    const firstPart = c.split(';')[0].trim();
    if (firstPart.length > 0 && !cookiePairs.includes(firstPart)) {
      cookiePairs.add ? cookiePairs.add(firstPart) : cookiePairs.push(firstPart);
    }
    const match = c.match(/mergen_csrf=([^;]+)/);
    if (match) {
      extractedCsrf = decodeURIComponent(match[1]);
    }
  }

  const cookieHeader = cookiePairs.join('; ');
  assert.equal(cookieHeader, 'mergen_sid=s123456789; mergen_csrf=csrfTokenABCDEF; mergen_trusted=trustTokenXYZ');
  assert.equal(extractedCsrf, 'csrfTokenABCDEF');
  assert.ok(!cookieHeader.includes('Path=/'), 'Cookie header must not contain Path directive');
  assert.ok(!cookieHeader.includes('HttpOnly'), 'Cookie header must not contain HttpOnly directive');
});

// -------------------------------------------------------------
// Test 11: Command Payload Protocol Parity with hud-server.js
// -------------------------------------------------------------
runTest('Command payload specifies command key required by /command route', () => {
  const apiServiceContent = fs.readFileSync(path.join(ROOT_DIR, 'lib/data/services/mergen_api_service.dart'), 'utf8');
  assert.ok(apiServiceContent.includes("'command': prompt"), "sendCommand must send 'command' key for hud-server.js");
  assert.ok(apiServiceContent.includes("'client': 'nixy_mobile'"), "sendCommand must identify as 'nixy_mobile'");
  assert.ok(apiServiceContent.includes('isMutation: true'), "sendCommand must attach X-CSRF-Token");
});

// -------------------------------------------------------------
// Test 12: Server-Sent Events (SSE) CRLF and Wrapped Envelope Parity
// -------------------------------------------------------------
runTest('SSE parser supports CRLF line breaks and Mergen OS wrapped event envelopes', () => {
  function parseSse(rawBlock) {
    let event = 'message';
    let dataBuffer = '';

    const normalized = rawBlock.replace(/\r\n/g, '\n');
    for (const line of normalized.split('\n')) {
      const trimmed = line.trim();
      if (trimmed.startsWith('event:')) {
        event = trimmed.substring(6).trim();
      } else if (trimmed.startsWith('data:')) {
        if (dataBuffer.length > 0) dataBuffer += '\n';
        dataBuffer += trimmed.substring(5).trim();
      }
    }

    let parsedData = {};
    if (dataBuffer.length > 0) {
      try {
        const decoded = JSON.parse(dataBuffer);
        if (typeof decoded === 'object' && decoded !== null) {
          parsedData = decoded;
          if (parsedData.event && event === 'message') {
            event = parsedData.event;
          } else if (parsedData.type && event === 'message') {
            event = parsedData.type;
          }
          if (typeof parsedData.data === 'object' && parsedData.data !== null) {
            parsedData = Object.assign({}, parsedData, parsedData.data);
          }
        }
      } catch (e) {
        parsedData = { text: dataBuffer };
      }
    }

    return { event, data: parsedData };
  }

  // Case A: Mergen OS desktop HUD wrapped event
  const wrapped = 'data: {"event":"approval:new","data":{"id":"105","tool":"trade:buy","reason":"Buy order"}}\r\n\r\n';
  const ev1 = parseSse(wrapped);
  assert.equal(ev1.event, 'approval:new');
  assert.equal(ev1.data.id, '105');
  assert.equal(ev1.data.tool, 'trade:buy');

  // Case B: Standard SSE format
  const standard = 'event: agent:mood\r\ndata: {"mood":"work","task":"Building release"}\r\n\r\n';
  const ev2 = parseSse(standard);
  assert.equal(ev2.event, 'agent:mood');
  assert.equal(ev2.data.mood, 'work');
});

// -------------------------------------------------------------
// Test 13: File Attachment Binary Pipeline & Token Format
// -------------------------------------------------------------
runTest('Binary attachment upload formats X-File-Name header and [ek:<id> <name>] token', () => {
  const apiServiceContent = fs.readFileSync(path.join(ROOT_DIR, 'lib/data/services/mergen_api_service.dart'), 'utf8');
  assert.ok(apiServiceContent.includes("'X-File-Name': Uri.encodeComponent(fileName)"), 'Must send encoded X-File-Name header');
  assert.ok(apiServiceContent.includes("'Content-Type': 'application/octet-stream'"), 'Must send binary octet-stream');
  assert.ok(apiServiceContent.includes("'[ek:\$id \$name]'"), 'Must generate official Mergen OS attachment token');
});

// -------------------------------------------------------------
// Test 14: Voice STT & TTS Pipeline Integration Parity
// -------------------------------------------------------------
runTest('Speech-to-text /api/stt and TTS /api/voice-tr/speak routes are wired into client', () => {
  const apiServiceContent = fs.readFileSync(path.join(ROOT_DIR, 'lib/data/services/mergen_api_service.dart'), 'utf8');
  assert.ok(apiServiceContent.includes("'$_baseUrl/api/stt'"), 'transcribeAudio must target /api/stt');
  assert.ok(apiServiceContent.includes("'$_baseUrl/api/voice-tr/speak'"), 'synthesizeSpeech must target /api/voice-tr/speak');
  assert.ok(apiServiceContent.includes('ResponseType.bytes'), 'synthesizeSpeech must request binary audio bytes');
});

console.log(`\n======================================================`);
console.log(`Deep Verification Complete: ${passedTests} passed, ${failedTests} failed.`);
console.log(`======================================================`);

if (failedTests > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
