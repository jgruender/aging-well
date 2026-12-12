// Makes the key pair that lets the reminder server send pushes. Run once: node tools/make-vapid.mjs
import { generateKeyPairSync } from 'node:crypto';
const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const jwk = privateKey.export({ format: 'jwk' });
const b64u = (s) => s;
const pub = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]).toString('base64url');
console.log(JSON.stringify({ VAPID_PUBLIC: pub, VAPID_PRIVATE: jwk.d }, null, 2));
