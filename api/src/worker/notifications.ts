import { config } from '../config.js';
import { closePool, pool } from '../db.js';

interface OutboxRow {
  notification_id: string;
  channel: 'EMAIL' | 'WHATSAPP';
  recipient: string;
  template: string;
  subject: string | null;
  body: string;
  attempts: number;
}

const MAX_ATTEMPTS = 5;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function claimBatch(): Promise<OutboxRow[]> {
  const result = await pool.query<OutboxRow>(
    `UPDATE notification_outbox o
        SET status = 'SENDING', updated_at = now()
      WHERE o.notification_id IN (
              SELECT notification_id
                FROM notification_outbox
               WHERE status = 'PENDING'
                 AND scheduled_at <= now()
                 AND attempts < $1
               ORDER BY scheduled_at
               LIMIT 10
               FOR UPDATE SKIP LOCKED
            )
      RETURNING o.notification_id, o.channel, o.recipient, o.template, o.subject,
                o.body, o.attempts`,
    [MAX_ATTEMPTS],
  );
  return result.rows;
}

async function deliverEmail(row: OutboxRow): Promise<void> {
  if (!config.RESEND_API_KEY) {
    console.log(
      `[notification:log] EMAIL to=${row.recipient} template=${row.template} subject=${row.subject ?? '-'}`,
    );
    return;
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: config.EMAIL_FROM,
      to: [row.recipient],
      subject: row.subject ?? 'DIGIXNUSA',
      text: row.body,
    }),
  });

  if (!response.ok) {
    throw new Error(`Resend ${response.status}: ${await response.text()}`);
  }
}

async function deliverWhatsApp(row: OutboxRow): Promise<void> {
  if (!config.WHATSAPP_API_URL) {
    console.log(
      `[notification:log] WHATSAPP to=${row.recipient} template=${row.template}`,
    );
    return;
  }

  const response = await fetch(config.WHATSAPP_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(config.WHATSAPP_TOKEN
        ? { Authorization: `Bearer ${config.WHATSAPP_TOKEN}` }
        : {}),
    },
    body: JSON.stringify({ to: row.recipient, message: row.body }),
  });

  if (!response.ok) {
    throw new Error(`WhatsApp ${response.status}: ${await response.text()}`);
  }
}

async function processRow(row: OutboxRow): Promise<void> {
  try {
    if (row.channel === 'EMAIL') await deliverEmail(row);
    else await deliverWhatsApp(row);

    await pool.query(
      `UPDATE notification_outbox
          SET status = 'SENT', sent_at = now(), attempts = attempts + 1,
              last_error = NULL, updated_at = now()
        WHERE notification_id = $1`,
      [row.notification_id],
    );
    console.log(`[notification:sent] ${row.channel} ${row.recipient} ${row.template}`);
  } catch (error) {
    const attempts = row.attempts + 1;
    const failed = attempts >= MAX_ATTEMPTS;
    const delaySeconds = Math.min(3600, attempts * attempts * 30);
    const message = error instanceof Error ? error.message : String(error);

    await pool.query(
      `UPDATE notification_outbox
          SET status = $2,
              attempts = $3,
              last_error = $4,
              scheduled_at = now() + ($5 || ' seconds')::interval,
              updated_at = now()
        WHERE notification_id = $1`,
      [row.notification_id, failed ? 'FAILED' : 'PENDING', attempts, message, delaySeconds],
    );
    console.error(
      `[notification:error] ${row.channel} ${row.recipient} attempt=${attempts}: ${message}`,
    );
  }
}

let running = true;

async function shutdown(signal: string): Promise<void> {
  if (!running) return;
  running = false;
  console.log(`[notification] shutting down (${signal})`);
  await closePool().catch(() => undefined);
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

async function main(): Promise<void> {
  console.log(
    `[notification] worker started (poll ${config.NOTIFICATION_POLL_MS}ms, email=${
      config.RESEND_API_KEY ? 'resend' : 'log'
    }, whatsapp=${config.WHATSAPP_API_URL ? 'http' : 'log'})`,
  );

  while (running) {
    try {
      const rows = await claimBatch();
      if (rows.length === 0) {
        await sleep(config.NOTIFICATION_POLL_MS);
        continue;
      }
      for (const row of rows) {
        if (!running) break;
        await processRow(row);
      }
    } catch (error) {
      console.error('[notification] loop error', error);
      await sleep(config.NOTIFICATION_POLL_MS);
    }
  }
}

main().catch(async (error) => {
  console.error('[notification] fatal', error);
  await closePool().catch(() => undefined);
  process.exit(1);
});
