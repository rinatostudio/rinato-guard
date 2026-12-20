import { config } from '../config.js';

export async function sendMail({ to, subject, text }) {
  await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.resendKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: 'Timbro <hello@timbro.example>', to, subject, text }),
  });
}
