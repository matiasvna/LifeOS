import { getFirestoreAccessToken } from './auth';
import {
  computeNextTriggerAt,
  patchReminderState,
  queryDueReminders,
} from './firestore';
import { dispatchReminder } from './notifiers';
import type { Env, ProcessSummary } from './types';

/**
 * Core reminder processing pipeline:
 * 1. Authenticate via RS256 JWT -> OAuth2 access_token
 * 2. Query Firestore for PENDING reminders with triggerAt <= NOW_UTC
 * 3. Early exit if none found
 * 4. Anti-spam idempotency: PATCH Firestore document BEFORE dispatching
 * 5. Dispatch notifications via Resend / Telegram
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
    errors: [],
  };

  if (!env.FIREBASE_PROJECT_ID) {
    throw new Error('Missing FIREBASE_PROJECT_ID environment variable.');
  }

  // 1. Auth
  const accessToken = await getFirestoreAccessToken(env);

  // 2. Query due reminders
  const dueReminders = await queryDueReminders(
    env.FIREBASE_PROJECT_ID,
    accessToken,
    nowIsoUtc
  );

  summary.found = dueReminders.length;

  // 3. Early exit
  if (dueReminders.length === 0) {
    return summary;
  }

  // 4 & 5. Idempotent PATCH first, then dispatch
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

        // Mark one-off reminder as FAILED so user sees delivery issue without spam loops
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
          if (summary.found > 0) {
            console.log('[LifeOS Reminder Worker]', JSON.stringify(summary));
          }
        })
        .catch((err) => {
          console.error('[LifeOS Reminder Worker] Fatal error:', err);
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

    // Optional manual trigger endpoint for local development/testing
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
