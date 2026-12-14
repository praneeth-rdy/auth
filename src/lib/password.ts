// Password rules from the design: at least 8 characters, not a common
// password, not the same as the email. Supabase enforces the minimum length
// on the server too.

// The most common passwords from public breach-frequency lists. A short local
// list keeps the page small; it catches the obvious ones.
const COMMON = new Set(
  `123456 123456789 12345678 password qwerty123 qwerty 1q2w3e4r 111111 12345 1234567 1234567890 123123 000000 iloveyou
  1234 abc123 password1 qwertyuiop 123321 654321 555555 666666 7777777 112233 121212 987654321 dragon monkey letmein
  football baseball master superman batman trustno1 sunshine princess welcome shadow ashley michael charlie jessica
  passw0rd password123 admin admin123 login welcome1 qwerty1 1qaz2wsx zaq12wsx asdfghjkl asdfgh zxcvbnm 11111111
  88888888 12341234 00000000 abcd1234 a1b2c3d4 changeme secret hello123 freedom whatever starwars pokemon computer
  internet samsung google iloveyou1 football1 qazwsxedc 123qwe 1q2w3e 1qazxsw2 q1w2e3r4 aa123456 987654321 password!
  p@ssw0rd p@ssword pa55word letmein1 master123 summer2024 winter2024 spring2024 autumn2024 summer2025 winter2025
  summer2026 winter2026 india123 hunter2 killer jordan23 michelle loveyou lovely hottie flower purple orange chocolate`
    .split(/\s+/)
    .filter(Boolean),
)

export interface PasswordCheck {
  long: boolean
  notCommon: boolean
  notEmail: boolean
  ok: boolean
  strength: 0 | 1 | 2 | 3
  label: 'Weak' | 'Fair' | 'Good' | 'Strong'
}

export function checkPassword(pw: string, email = ''): PasswordCheck {
  const lower = pw.toLowerCase()
  const e = email.toLowerCase().trim()
  const local = e.split('@')[0] ?? ''
  const long = pw.length >= 8
  const notCommon = pw.length > 0 && !COMMON.has(lower)
  const notEmail = pw.length > 0 && lower !== e && (local.length < 4 || lower !== local)
  const ok = long && notCommon && notEmail

  let score = 0
  if (pw.length >= 8) score++
  if (pw.length >= 12) score++
  if (pw.length >= 16 || (/[a-z]/.test(pw) && /[A-Z]/.test(pw) && /\d/.test(pw)) || /[^A-Za-z0-9]/.test(pw)) score++
  if (!ok) score = 0
  const strength = Math.min(score, 3) as 0 | 1 | 2 | 3
  const label = (['Weak', 'Fair', 'Good', 'Strong'] as const)[strength]
  return { long, notCommon, notEmail, ok, strength, label }
}
