import { getFirestoreAccessToken } from './auth';
import {
  computeNextTriggerAt,
  patchQuoteSubscription,
  patchReminderState,
  queryDueQuoteSubscriptions,
  queryDueReminders,
} from './firestore';
import { dispatchReminder } from './notifiers';
import {
  buildTomorrowQuoteSchedule,
  pickRandomQuote,
  sendDailyQuoteViaTelegram,
} from './quotes';
import type { Env, ProcessSummary } from './types';

/**
 * Core processing pipeline (runs every 1 minute):
 * 1. Authenticate via RS256 JWT -> OAuth2 access_token
 * 2. Process due Reminders (idempotent PATCH first, then Email/Telegram dispatch)
 * 3. Process due Daily Quote Subscriptions (random 10:00-23:00 local window via Telegram)
 */
export async function processDueReminders(env: Env): Promise<ProcessSummary> {
  const now = new Date();
  const nowIsoUtc = now.toISOString();

  const summary: ProcessSummary = {
    checkedAtUtc: nowIsoUtc,
    found: 0,
    processed: 0,
    dispatched: 0,
    failed: 0,
    quotesFound: 0,
    quotesSent: 0,
    errors: [],
  };

  if (!env.FIREBASE_PROJECT_ID) {
    throw new Error('Missing FIREBASE_PROJECT_ID environment variable.');
  }

  // 1. Auth (shared OAuth2 token for both queries)
  const accessToken = await getFirestoreAccessToken(env);

  // 2. Reminders
  const dueReminders = await queryDueReminders(
    env.FIREBASE_PROJECT_ID,
    accessToken,
    nowIsoUtc
  );

  summary.found = dueReminders.length;

  for (const reminder of dueReminders) {
    try {
      if (reminder.recurrence === 'NONE') {
        await patchReminderState(accessToken, reminder.documentPath, {
          status: 'SENT',
        });
      } else {
        const nextTriggerAt = computeNextTriggerAt(
          reminder.triggerAt,
          reminder.recurrence,
          now
        );
        await patchReminderState(accessToken, reminder.documentPath, {
          status: 'PENDING',
          triggerAt: nextTriggerAt,
        });
      }

      summary.processed += 1;

      try {
        await dispatchReminder(env, reminder);
        summary.dispatched += 1;
      } catch (dispatchError) {
        const errorMessage =
          dispatchError instanceof Error
            ? dispatchError.message
            : String(dispatchError);
        summary.failed += 1;
        summary.errors.push({ reminderId: reminder.id, error: errorMessage });

        if (reminder.recurrence === 'NONE') {
          await patchReminderState(accessToken, reminder.documentPath, {
            status: 'FAILED',
          }).catch(() => undefined);
        }
      }
    } catch (patchError) {
      const errorMessage =
        patchError instanceof Error ? patchError.message : String(patchError);
      summary.failed += 1;
      summary.errors.push({ reminderId: reminder.id, error: errorMessage });
    }
  }

  // 3. Daily Random-Time Quotes via Telegram
  try {
    const dueQuotes = await queryDueQuoteSubscriptions(
      env.FIREBASE_PROJECT_ID,
      accessToken,
      nowIsoUtc
    );
    summary.quotesFound = dueQuotes.length;

    for (const sub of dueQuotes) {
      if (!sub.telegramChatId || sub.characters.length === 0) continue;

      const picked = pickRandomQuote(
        sub.characters,
        sub.nextCharacterId,
        sub.lastQuoteId
      );
      if (!picked) continue;

      // Advance to the next queued slot today, or generate a fresh 3-slot schedule for tomorrow
      const futureSlots = sub.remainingSends
        .filter((s) => new Date(s.sendAt).getTime() > now.getTime())
        .sort(
          (a, b) =>
            new Date(a.sendAt).getTime() - new Date(b.sendAt).getTime()
        );

      let nextSlot = futureSlots[0];
      let nextRemaining = futureSlots.slice(1);

      if (!nextSlot) {
        const tomorrowSlots = buildTomorrowQuoteSchedule(
          sub.characters,
          sub.utcOffsetMinutes,
          now
        );
        nextSlot = tomorrowSlots[0];
        nextRemaining = tomorrowSlots.slice(1);
      }

      if (!nextSlot) continue;

      try {
        // Idempotent PATCH first so it never sends twice
        await patchQuoteSubscription(accessToken, sub.documentPath, {
          nextSendAt: nextSlot.sendAt,
          nextCharacterId: nextSlot.characterId,
          remainingSends: nextRemaining,
          lastQuoteId: picked.quote.id,
          lastSentAt: nowIsoUtc,
        });

        await sendDailyQuoteViaTelegram(
          env,
          sub.telegramChatId,
          picked.quote,
          picked.character
        );
        summary.quotesSent += 1;
      } catch (quoteErr) {
        const errorMessage =
          quoteErr instanceof Error ? quoteErr.message : String(quoteErr);
        summary.failed += 1;
        summary.errors.push({
          reminderId: `quote:${sub.id}`,
          error: errorMessage,
        });
      }
    }
  } catch (quotesQueryErr) {
    const errorMessage =
      quotesQueryErr instanceof Error
        ? quotesQueryErr.message
        : String(quotesQueryErr);
    summary.errors.push({ reminderId: 'quotes:query', error: errorMessage });
  }

  return summary;
}

export default {
  async scheduled(
    _event: ScheduledEvent,
    env: Env,
    ctx: ExecutionContext
  ): Promise<void> {
    ctx.waitUntil(
      processDueReminders(env)
        .then((summary) => {
          if (summary.found > 0 || summary.quotesFound > 0) {
            console.log('[LifeOS Worker]', JSON.stringify(summary));
          }
        })
        .catch((err) => {
          console.error('[LifeOS Worker] Fatal error:', err);
        })
    );
  },

  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/health') {
      return Response.json({
        ok: true,
        service: 'lifeos-reminder-worker',
        utc: new Date().toISOString(),
      });
    }

    if (url.pathname === '/trigger') {
      if (env.ENABLE_DEV_TRIGGER !== 'true') {
        return Response.json(
          {
            error:
              'Manual trigger is disabled. Set ENABLE_DEV_TRIGGER="true" in .dev.vars for local testing.',
          },
          { status: 403 }
        );
      }

      if (env.DEV_TRIGGER_SECRET) {
        const authHeader = request.headers.get('Authorization');
        const querySecret = url.searchParams.get('secret');
        const token = authHeader?.replace(/^Bearer\s+/i, '') ?? querySecret;
        if (token !== env.DEV_TRIGGER_SECRET) {
          return Response.json({ error: 'Unauthorized' }, { status: 401 });
        }
      }

      try {
        const summary = await processDueReminders(env);
        return Response.json({ ok: true, summary });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return Response.json({ ok: false, error: message }, { status: 500 });
      }
    }

    return Response.json(
      {
        service: 'lifeos-reminder-worker',
        endpoints: ['/health', '/trigger (dev only)'],
      },
      { status: 200 }
    );
  },
};
