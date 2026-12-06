import type { PoolClient } from 'pg';
import { config } from '../config.js';
import { pool } from '../db.js';

export interface NotificationInput {
  channel: 'EMAIL' | 'WHATSAPP';
  recipient: string;
  template: string;
  subject?: string;
  body: string;
  payload?: Record<string, unknown>;
}

/**
 * Add a message to the outbox. Delivery is handled by the notification worker,
 * so request handlers never block on an external provider.
 */
export async function enqueueNotification(
  input: NotificationInput,
  client?: PoolClient,
): Promise<void> {
  const executor = client ?? pool;
  await executor.query(
    `INSERT INTO notification_outbox
        (channel, recipient, template, subject, body, payload)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
    [
      input.channel,
      input.recipient,
      input.template,
      input.subject ?? null,
      input.body,
      JSON.stringify(input.payload ?? {}),
    ],
  );
}

export function siteUrl(): string {
  return (process.env.SITE_URL ?? 'http://localhost:3001').replace(/\/+$/, '');
}

export const notificationTemplates = {
  welcome: (fullName: string) => ({
    subject: 'Selamat datang di DIGIXNUSA',
    body: `Halo ${fullName},

Akun pengunjung DIGIXNUSA Anda sudah aktif.

Anda sekarang dapat:
- mengajukan klaim pembelian dari toko/marketplace,
- menulis ulasan setelah pembelian diverifikasi admin,
- mengatur consent pemasaran per channel.

Masuk ke akun: ${siteUrl()}/account/login`,
  }),

  claimReceived: (storeName: string) => ({
    subject: `Klaim pembelian ${storeName} diterima`,
    body: `Klaim pembelian Anda di ${storeName} sudah kami terima dan sedang menunggu verifikasi admin.

Anda akan menerima email lagi setelah statusnya diperbarui.`,
  }),

  claimVerified: (storeName: string, status: 'VERIFIED' | 'REJECTED') => ({
    subject:
      status === 'VERIFIED'
        ? `Pembelian ${storeName} terverifikasi`
        : `Verifikasi pembelian ${storeName} ditolak`,
    body:
      status === 'VERIFIED'
        ? `Pembelian Anda di ${storeName} sudah terverifikasi. Anda dapat menulis ulasan sekarang.\n\n${siteUrl()}/account`
        : `Verifikasi pembelian Anda di ${storeName} ditolak. Periksa kembali bukti/nomor pesanan atau hubungi admin.`,
  }),

  reviewModerated: (
    target: string,
    status: 'APPROVED' | 'REJECTED',
    notes?: string | null,
  ) => ({
    subject:
      status === 'APPROVED'
        ? `Ulasan Anda untuk ${target} tayang`
        : `Ulasan Anda untuk ${target} ditolak`,
    body:
      status === 'APPROVED'
        ? `Ulasan Anda untuk ${target} sudah disetujui dan tayang di katalog.`
        : `Ulasan Anda untuk ${target} ditolak.${notes ? `\nCatatan: ${notes}` : ''}`,
  }),
};

export function emailConfigured(): boolean {
  return Boolean(config.RESEND_API_KEY);
}

export function whatsappConfigured(): boolean {
  return Boolean(config.WHATSAPP_API_URL);
}
