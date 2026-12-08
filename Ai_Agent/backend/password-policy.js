// The rules for a new password. Returns a short message saying what is wrong, or null when the password is fine.

const MIN_LENGTH = 12;

// The passwords people choose most often, plus a few that fit this dashboard. Compared in lower case, with trailing digits and symbols removed.
const COMMON = new Set(`
password passw0rd p@ssword p@ssw0rd pass pass1234 password1 password12 password123 password1234 passwort letmein letmein1 welcome welcome1 welcome123
admin administrator admin123 admin1234 adminadmin root toor qwerty qwertyuiop qwerty123 qwertyui asdfgh asdfghjkl zxcvbnm azerty 1q2w3e4r 1qaz2wsx
iloveyou iloveyou1 monkey dragon master sunshine princess football baseball soccer hockey batman superman trustno1 shadow michael jennifer jordan
abc123 abcd1234 abcdefg abcdefgh abcdefghi abcdefghij abcdefghijkl 123456 1234567 12345678 123456789 1234567890 12345678901 123456789012 111111 000000
secret changeme changeit default guest test testing tester test1234 user username login logins access mypassword mypass mypassw0rd
exahtech aheeva bulltech exodus exodusai dashboard operations manager viewer supervisor contactcentre callcentre johannesburg southafrica capetown
summer winter spring autumn december november january february march april june july august september october
springbok proteas bokke kaizer chiefs pirates orlando mamelodi sundowns
`.split(/\s+/).filter(Boolean));

const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm', '1234567890', 'abcdefghijklmnopqrstuvwxyz'];

function inSequence(text) {
  const t = text.toLowerCase();
  for (const row of ROWS) {
    for (let i = 0; i + 8 <= row.length; i++) if (t.includes(row.slice(i, i + 8))) return true;           // eight in a row
    const rev = [...row].reverse().join('');
    for (let i = 0; i + 8 <= rev.length; i++) if (t.includes(rev.slice(i, i + 8))) return true;
  }
  return false;
}

function checkPassword(password, { username = '', displayName = '' } = {}) {
  if (typeof password !== 'string') return 'Type a password.';
  if (password.length < MIN_LENGTH) return `Use at least ${MIN_LENGTH} characters.`;
  if (password.length > 200) return 'That password is too long.';
  if (new Set(password).size < 5) return 'Use more different characters.';
  const lower = password.toLowerCase();
  const stripped = lower.replace(/[^a-z]+$/g, '').replace(/^[^a-z]+/g, '');
  if (COMMON.has(lower) || COMMON.has(stripped)) return 'That password is too common. Choose something harder to guess.';
  if (inSequence(password)) return 'Do not use runs of keys or letters in a row, like 12345678 or qwertyui.';
  const name = String(username).toLowerCase();
  if (name.length >= 3 && lower.includes(name)) return 'The password must not contain your username.';
  for (const part of String(displayName).toLowerCase().split(/\s+/)) {
    if (part.length >= 4 && lower.includes(part)) return 'The password must not contain your name.';
  }
  if (lower.includes('exahtech')) return 'The password must not contain the company name.';
  return null;
}

module.exports = { checkPassword, MIN_LENGTH };
