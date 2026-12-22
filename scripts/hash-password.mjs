// scripts/hash-password.mjs - run on YOUR computer:  npm run hash-password
// Asks for a password (shown as ***), then prints the two values to put in Vercel.
// The password itself is never saved or sent anywhere.
import { randomBytes } from 'node:crypto';
import readline from 'node:readline';
import { hashPassword } from '../api/_lib/auth.js';

// Shows * for every key you type. Works with paste, Backspace and Enter.
function askHidden(question) {
  return new Promise(resolve => {
    const stdin = process.stdin;
    if (!stdin.isTTY) {                         // fallback: typing is visible
      const rl = readline.createInterface({ input: stdin, output: process.stdout });
      rl.question(question + '(visible) ', answer => { rl.close(); resolve(answer); });
      return;
    }
    process.stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let value = '';
    const onData = chunk => {
      for (const c of chunk) {
        if (c === '\r' || c === '\n' || c === '\u0004') {      // Enter
          stdin.setRawMode(false);
          stdin.pause();
          stdin.removeListener('data', onData);
          process.stdout.write('\n');
          return resolve(value);
        }
        if (c === '\u0003') { process.stdout.write('\n'); process.exit(1); }   // Ctrl+C
        if (c === '\u007f' || c === '\b') {                    // Backspace
          if (value.length) { value = value.slice(0, -1); process.stdout.write('\b \b'); }
        } else if (c >= ' ') {
          value += c;
          process.stdout.write('*');
        }
      }
    };
    stdin.on('data', onData);
  });
}

const password = await askHidden('New admin password (12+ characters): ');
if (password.length < 12) { console.error('Too short. Use at least 12 characters.'); process.exit(1); }
if (password !== await askHidden('Type it again: ')) { console.error('The two passwords do not match.'); process.exit(1); }

console.log('\nADMIN_PASSWORD_HASH=' + await hashPassword(password));
console.log('SESSION_SECRET=' + randomBytes(48).toString('base64url'));
console.log('\nAdd both to Vercel (see README). Do not commit them to git.');
