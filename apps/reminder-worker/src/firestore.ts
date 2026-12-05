import type {
  ReminderChannel,
  ReminderDocument,
  ReminderRecurrence,
  ReminderStatus,
  ReminderTargetType,
} from './types';

interface FirestoreValue {
  stringValue?: string;
  timestampValue?: string;
  booleanValue?: boolean;
  integerValue?: string;
}

interface FirestoreRawDocument {
  name: string;
  fields?: Record<string, FirestoreValue>;
}

interface RunQueryRow {
  document?: FirestoreRawDocument;
}

function getDocumentsBaseUrl(projectId: string): string {
  return `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;
}

function parseReminderDocument(doc: FirestoreRawDocument): ReminderDocument {
  const fields = doc.fields ?? {};
  const id = doc.name.split('/').pop() ?? '';

  return {
    id,
    documentPath: doc.name,
    userId: fields.userId?.stringValue,
    recipientEmail: fields.recipientEmail?.stringValue,
    recipientTelegramChatId: fields.recipientTelegramChatId?.stringValue,
    targetId: fields.targetId?.stringValue,
    targetType:
      (fields.targetType?.stringValue as ReminderTargetType) ?? 'STANDALONE',
    title: fields.title?.stringValue ?? 'Recordatorio LifeOS',
    message: fields.message?.stringValue ?? '',
    triggerAt: fields.triggerAt?.timestampValue ?? new Date().toISOString(),
    status: (fields.status?.stringValue as ReminderStatus) ?? 'PENDING',
    channel: (fields.channel?.stringValue as ReminderChannel) ?? 'EMAIL',
    recurrence:
      (fields.recurrence?.stringValue as ReminderRecurrence) ?? 'NONE',
    createdAt: fields.createdAt?.timestampValue,
  };
}

/**
 * Queries `reminders` where status == "PENDING" AND triggerAt <= nowIsoUtc.
 * Requires composite index: reminders (status ASC, triggerAt ASC).
 */
export async function queryDueReminders(
  projectId: string,
  accessToken: string,
  nowIsoUtc: string
): Promise<ReminderDocument[]> {
  const url = `${getDocumentsBaseUrl(projectId)}:runQuery`;

  const payload = {
    structuredQuery: {
      from: [{ collectionId: 'reminders' }],
      where: {
        compositeFilter: {
          op: 'AND',
          filters: [
            {
              fieldFilter: {
                field: { fieldPath: 'status' },
                op: 'EQUAL',
                value: { stringValue: 'PENDING' },
              },
            },
            {
              fieldFilter: {
                field: { fieldPath: 'triggerAt' },
                op: 'LESS_THAN_OR_EQUAL',
                value: { timestampValue: nowIsoUtc },
              },
            },
          ],
        },
      },
      orderBy: [
        {
          field: { fieldPath: 'triggerAt' },
          direction: 'ASCENDING',
        },
      ],
      limit: 50,
    },
  };

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Firestore :runQuery failed (${response.status}): ${errorText}`
    );
  }

  const rows = (await response.json()) as RunQueryRow[];
  return rows
    .filter((row): row is { document: FirestoreRawDocument } =>
      Boolean(row.document)
    )
    .map((row) => parseReminderDocument(row.document));
}

/**
 * Computes the next UTC trigger ISO string for recurring reminders.
 * Advances until the resulting timestamp is strictly after `referenceNow`.
 */
export function computeNextTriggerAt(
  currentTriggerIso: string,
  recurrence: ReminderRecurrence,
  referenceNow: Date = new Date()
): string {
  const next = new Date(currentTriggerIso);
  if (Number.isNaN(next.getTime())) {
    return referenceNow.toISOString();
  }

  const stepOnce = (date: Date): Date => {
    const d = new Date(date.getTime());
    if (recurrence === 'DAILY') {
      d.setUTCDate(d.getUTCDate() + 1);
    } else if (recurrence === 'WEEKLY') {
      d.setUTCDate(d.getUTCDate() + 7);
    } else if (recurrence === 'MONTHLY') {
      const originalDay = d.getUTCDate();
      d.setUTCDate(1);
      d.setUTCMonth(d.getUTCMonth() + 1);
      const lastDayOfMonth = new Date(
        Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)
      ).getUTCDate();
      d.setUTCDate(Math.min(originalDay, lastDayOfMonth));
    }
    return d;
  };

  let candidate = stepOnce(next);
  let safetyCounter = 0;
  while (candidate.getTime() <= referenceNow.getTime() && safetyCounter < 1000) {
    candidate = stepOnce(candidate);
    safetyCounter++;
  }

  return candidate.toISOString();
}

/**
 * Patches `status` and optionally `triggerAt` on a reminder document.
 */
export async function patchReminderState(
  accessToken: string,
  documentPath: string,
  updates: {
    status: ReminderStatus;
    triggerAt?: string;
  }
): Promise<void> {
  const fieldPaths = ['status'];
  const fields: Record<string, FirestoreValue> = {
    status: { stringValue: updates.status },
  };

  if (updates.triggerAt) {
    fieldPaths.push('triggerAt');
    fields.triggerAt = { timestampValue: updates.triggerAt };
  }

  const maskParams = fieldPaths
    .map((fp) => `updateMask.fieldPaths=${encodeURIComponent(fp)}`)
    .join('&');

  const url = `https://firestore.googleapis.com/v1/${documentPath}?${maskParams}`;

  const response = await fetch(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fields }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Firestore PATCH failed for ${documentPath} (${response.status}): ${errorText}`
    );
  }
}
