import type { Env, ReminderDocument } from './types';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const RECURRENCE_ES: Record<ReminderDocument['recurrence'], string> = {
  NONE: 'Único',
  DAILY: 'Diario',
  WEEKLY: 'Semanal',
  MONTHLY: 'Mensual',
};

function formatReadableUtc(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return (
    new Intl.DateTimeFormat('es-AR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'UTC',
    }).format(date) + ' UTC'
  );
}

async function sendEmailViaResend(
  env: Env,
  reminder: ReminderDocument
): Promise<void> {
  const targetEmail = reminder.recipientEmail?.trim() || env.USER_EMAIL?.trim();
  if (!env.RESEND_API_KEY || !targetEmail) {
    throw new Error(
      'Missing RESEND_API_KEY or recipientEmail/USER_EMAIL for EMAIL channel.'
    );
  }

  const from = env.RESEND_FROM_EMAIL || 'LifeOS <onboarding@resend.dev>';
  const appUrl = env.APP_URL?.trim();
  const recurrenceLabel =
    reminder.recurrence !== 'NONE'
      ? RECURRENCE_ES[reminder.recurrence]
      : null;
  const formattedTime = formatReadableUtc(reminder.triggerAt);

  const ctaBlock = appUrl
    ? `
          <table role="presentation" cellspacing="0" cellpadding="0">
            <tr>
              <td>
                <a href="${escapeHtml(appUrl)}" style="display:inline-block; background-color:#18181b; color:#ffffff; text-decoration:none; font-size:13px; font-weight:500; padding:9px 16px; border-radius:8px;">
                  Abrir en LifeOS
                </a>
              </td>
            </tr>
          </table>`
    : '';

  const html = `
<!doctype html>
<html lang="es">
  <body style="margin:0; padding:32px 16px; background-color:#f4f4f5; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color:#18181b;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px; margin:0 auto;">
      <tr>
        <td style="padding-bottom:14px; font-size:12px; font-weight:600; letter-spacing:0.04em; color:#71717a;">
          LifeOS${recurrenceLabel ? ` &middot; ${escapeHtml(recurrenceLabel)}` : ''}
        </td>
      </tr>
      <tr>
        <td style="background-color:#ffffff; border:1px solid #e4e4e7; border-radius:12px; padding:28px 28px 24px;">
          <h1 style="margin:0 0 12px; font-size:20px; line-height:1.35; font-weight:600; color:#09090b; letter-spacing:-0.01em;">
            ${escapeHtml(reminder.title)}
          </h1>
          ${
            reminder.message
              ? `<p style="margin:0 0 22px; font-size:15px; line-height:1.6; color:#3f3f46; white-space:pre-line;">${escapeHtml(reminder.message)}</p>`
              : `<div style="height:10px;"></div>`
          }
          ${ctaBlock}
        </td>
      </tr>
      <tr>
        <td style="padding-top:14px; font-size:11px; color:#a1a1aa;">
          Programado para ${escapeHtml(formattedTime)}
        </td>
      </tr>
    </table>
  </body>
</html>
  `.trim();

  const textLines = [
    reminder.title,
    reminder.message ? `\n${reminder.message}` : '',
    appUrl ? `\nAbrir LifeOS: ${appUrl}` : '',
    `Programado: ${formattedTime}`,
  ].filter(Boolean);

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [targetEmail],
      subject: reminder.title,
      html,
      text: textLines.join('\n'),
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Resend API error (${response.status}): ${errorText}`);
  }
}

async function sendTelegramMessage(
  env: Env,
  reminder: ReminderDocument
): Promise<void> {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) {
    throw new Error(
      'Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID for TELEGRAM channel.'
    );
  }

  const lines = [
    `*${reminder.title}*`,
    reminder.message ? `\n${reminder.message}` : '',
    reminder.recurrence !== 'NONE'
      ? `\nRepetición: ${RECURRENCE_ES[reminder.recurrence]}`
      : '',
  ].filter(Boolean);

  const url = `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: env.TELEGRAM_CHAT_ID,
      text: lines.join('\n'),
      parse_mode: 'Markdown',
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Telegram API error (${response.status}): ${errorText}`);
  }
}

export async function dispatchReminder(
  env: Env,
  reminder: ReminderDocument
): Promise<void> {
  const tasks: Promise<void>[] = [];

  if (reminder.channel === 'EMAIL' || reminder.channel === 'BOTH') {
    tasks.push(sendEmailViaResend(env, reminder));
  }
  if (reminder.channel === 'TELEGRAM' || reminder.channel === 'BOTH') {
    tasks.push(sendTelegramMessage(env, reminder));
  }

  if (tasks.length === 0) {
    throw new Error(`Unsupported reminder channel: ${reminder.channel}`);
  }

  const results = await Promise.allSettled(tasks);
  const failures = results
    .filter((r): r is PromiseRejectedResult => r.status === 'rejected')
    .map((r) => (r.reason instanceof Error ? r.reason.message : String(r.reason)));

  if (failures.length > 0) {
    throw new Error(failures.join(' | '));
  }
}
