// لمّا تنبعت رسالة من التلفون بتنكتب بـ broadcast.json؛ هون مننقلها عالقناة الفورية (ntfy) لتوصل للكل دغري.
// ما في أسرار هون: الرسالة موقّعة سلفاً، ومنتحقّق من التوقيع بالمفتاح العام قبل ما ننقلها.
import { readFileSync } from 'node:fs';
import { createPublicKey, verify } from 'node:crypto';

const PUBLIC_KEY = process.env.RELAY_PUBLIC_KEY || 'MCowBQYDK2VwAyEAjfbdCXQ2WobYiTzSqSODEcOPwcMSfRNNYajIFX8nWoI=';
const testTopic = (process.env.TEST_TOPIC || '').trim(); // تجربة يدوية: قناة lsw-test-… بس، وبلا فحص العمر
if (testTopic && !/^lsw-test-[a-z0-9]{8,40}$/.test(testTopic)) throw new Error('TEST_TOPIC must look like lsw-test-xxxxxxxx');
const TOPIC = testTopic || 'lsw-94c1d567f803809d3c2bb6f5';
const MAX_AGE = 15 * 60e3;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const text = readFileSync(process.env.RELAY_FILE || 'broadcast.json', 'utf8').trim();
const env = JSON.parse(text);
const key = createPublicKey({ key: Buffer.from(PUBLIC_KEY, 'base64'), format: 'der', type: 'spki' });
if (!verify(null, Buffer.from(env.payload), key, Buffer.from(env.sig, 'base64'))) { console.log('bad signature, not relayed'); process.exit(1); }
const msg = JSON.parse(env.payload);
const age = Date.now() - Date.parse(msg.at);
console.log(`type ${msg.type}, id ${msg.id}, age ${Math.round(age / 1000)}s`);
if (!testTopic && !(Math.abs(age) < MAX_AGE)) { console.log('old message, not relayed'); process.exit(0); }

// مرسل الكمبيوتر والاختصار بيبعتوا عالقناة لحالهم: إذا الرسالة موجودة ما منعيدها
async function alreadyThere() {
  try {
    const r = await fetch(`https://ntfy.sh/${TOPIC}/json?poll=1&since=30m`, { signal: AbortSignal.timeout(8000) });
    return (await r.text()).split('\n').some((l) => { try { return JSON.parse(JSON.parse(JSON.parse(l).message).payload).id === msg.id; } catch { return false; } });
  } catch { return false; }
}
for (const wait of [0, 2000, 5000, 10000, 20000]) {
  await sleep(wait);
  if (await alreadyThere()) { console.log('already on the instant channel'); process.exit(0); }
  try {
    const r = await fetch(`https://ntfy.sh/${TOPIC}`, { method: 'POST', body: text, signal: AbortSignal.timeout(10000) });
    if (r.ok) { console.log(`relayed, ${Math.round((Date.now() - Date.parse(msg.at)) / 1000)}s after it was written`); process.exit(0); }
    console.log('ntfy answered', r.status);
  } catch (e) { console.log('ntfy:', e.message); }
}
console.log('could not relay; widgets still pick it up from GitHub'); process.exit(1);
