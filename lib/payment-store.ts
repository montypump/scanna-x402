/**
 * Payment Store - Supabase + Filesystem Fallback
 *
 * Primary: Supabase (for Vercel deployments)
 * Fallback: Filesystem (for local development)
 *
 * Auto-detects Supabase availability and uses appropriate backend
 */

import fs from 'fs';
import path from 'path';
import type { Payment, PaymentStatus } from './types';
import { getSupabaseClient, isSupabaseConfigured, type PaymentRow } from './supabase';

// ============================================================================
// Storage Backend Detection
// ============================================================================

const USE_SUPABASE = isSupabaseConfigured();

if (USE_SUPABASE) {
  console.log('💾 Payment Store: Using Supabase');
} else {
  console.log('💾 Payment Store: Using Filesystem (Supabase not configured)');
}

// ============================================================================
// Type Mapping (Payment <-> PaymentRow)
// ============================================================================

/**
 * Convert Payment to PaymentRow (for Supabase storage)
 */
function paymentToRow(payment: Payment): PaymentRow {
  return {
    id: payment.id,
    signature: payment.signature,
    sender: payment.sender,
    recipient: payment.recipient,
    amount_required: payment.amountRequired,
    amount_actual: payment.amountActual,
    amount: payment.amount,
    token: payment.token,
    status: payment.status,
    timestamp: payment.timestamp,
    tx_hash: payment.txHash || null,
    network: payment.network || null,
    slot: payment.slot || null,
    metadata: payment.metadata || null,
  };
}

/**
 * Convert PaymentRow to Payment (from Supabase)
 */
function rowToPayment(row: PaymentRow): Payment {
  return {
    id: row.id,
    signature: row.signature,
    sender: row.sender,
    recipient: row.recipient,
    amountRequired: row.amount_required,
    amountActual: row.amount_actual,
    amount: row.amount,
    token: row.token,
    status: row.status,
    timestamp: row.timestamp,
    txHash: row.tx_hash || undefined,
    network: row.network || undefined,
    slot: row.slot || undefined,
    metadata: row.metadata || undefined,
  };
}

// ============================================================================
// Filesystem Implementation (Fallback)
// ============================================================================

const DATA_DIR = path.join(process.cwd(), 'data');
const PAYMENTS_FILE = path.join(DATA_DIR, 'payments.json');

// Ensure data directory exists (filesystem mode)
if (!USE_SUPABASE && !fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  console.log(`📁 Created data directory: ${DATA_DIR}`);
}

function loadPaymentsFromFile(): Payment[] {
  try {
    if (fs.existsSync(PAYMENTS_FILE)) {
      const data = fs.readFileSync(PAYMENTS_FILE, 'utf8');
      const payments = JSON.parse(data);

      if (Array.isArray(payments)) {
        console.log(`📂 Loaded ${payments.length} payment(s) from disk`);
        return payments;
      }
    }
  } catch (error) {
    console.error('⚠️ Failed to load payments from disk:', error);
  }

  console.log('📂 No existing payments file, starting fresh');
  return [];
}

function savePaymentsToFile(payments: Payment[]): void {
  try {
    const data = JSON.stringify(payments, null, 2);
    fs.writeFileSync(PAYMENTS_FILE, data, 'utf8');
  } catch (error) {
    console.error('❌ Failed to save payments to disk:', error);
  }
}

// In-memory cache for filesystem mode
const paymentsCache = USE_SUPABASE ? [] : loadPaymentsFromFile();

// Auto-save on process exit (filesystem mode)
if (!USE_SUPABASE) {
  process.on('beforeExit', () => {
    savePaymentsToFile(paymentsCache);
    console.log('💾 Saved payments before exit');
  });
}

// ============================================================================
// Supabase Implementation
// ============================================================================

async function addToSupabase(payment: Payment): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase not configured');

  const row = paymentToRow(payment);
  const { error } = await client.from('payments').insert(row);

  if (error) {
    throw new Error(`Failed to add payment: ${error.message}`);
  }

  console.log(`➕ Payment added (Supabase): ${payment.id}`);
}

async function getFromSupabase(id: string): Promise<Payment | undefined> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase not configured');

  const { data, error } = await client
    .from('payments')
    .select('*')
    .eq('id', id)
    .single();

  if (error || !data) return undefined;

  return rowToPayment(data as PaymentRow);
}

async function getBySignatureFromSupabase(signature: string): Promise<Payment | undefined> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase not configured');

  const { data, error } = await client
    .from('payments')
    .select('*')
    .eq('signature', signature)
    .single();

  if (error || !data) return undefined;

  return rowToPayment(data as PaymentRow);
}

async function getAllFromSupabase(): Promise<Payment[]> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase not configured');

  const { data, error } = await client
    .from('payments')
    .select('*')
    .order('timestamp', { ascending: false });

  if (error || !data) return [];

  return data.map(rowToPayment);
}

async function getByStatusFromSupabase(status: PaymentStatus): Promise<Payment[]> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase not configured');

  const { data, error } = await client
    .from('payments')
    .select('*')
    .eq('status', status)
    .order('timestamp', { ascending: false });

  if (error || !data) return [];

  return data.map(rowToPayment);
}

async function getRecentFromSupabase(limit: number): Promise<Payment[]> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase not configured');

  const { data, error } = await client
    .from('payments')
    .select('*')
    .order('timestamp', { ascending: false })
    .limit(limit);

  if (error || !data) return [];

  return data.map(rowToPayment);
}

async function updateInSupabase(id: string, updates: Partial<Payment>): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase not configured');

  // Map Payment fields to PaymentRow fields
  const rowUpdates: Partial<PaymentRow> = {};
  if (updates.status) rowUpdates.status = updates.status;
  if (updates.txHash !== undefined) rowUpdates.tx_hash = updates.txHash || null;
  if (updates.slot !== undefined) rowUpdates.slot = updates.slot || null;
  if (updates.amountRequired) rowUpdates.amount_required = updates.amountRequired;
  if (updates.amountActual) rowUpdates.amount_actual = updates.amountActual;
  if (updates.amount) rowUpdates.amount = updates.amount;

  const { error } = await client
    .from('payments')
    .update(rowUpdates)
    .eq('id', id);

  if (error) {
    console.warn(`⚠️ Payment update failed: ${id}`, error.message);
    return false;
  }

  console.log(`✏️  Payment updated (Supabase): ${id}`);
  return true;
}

async function getStatsFromSupabase(): Promise<{
  total: number;
  pending: number;
  verified: number;
  settled: number;
  failed: number;
  totalVolume: string;
  successRate: number;
}> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      total: 0,
      pending: 0,
      verified: 0,
      settled: 0,
      failed: 0,
      totalVolume: '0',
      successRate: 0,
    };
  }

  const { data, error } = await client.from('payments').select('status, amount');

  if (error || !data) {
    return {
      total: 0,
      pending: 0,
      verified: 0,
      settled: 0,
      failed: 0,
      totalVolume: '0',
      successRate: 0,
    };
  }

  const total = data.length;
  const pending = data.filter((p) => p.status === 'pending').length;
  const verified = data.filter((p) => p.status === 'verified').length;
  const settled = data.filter((p) => p.status === 'settled').length;
  const failed = data.filter((p) => p.status === 'failed').length;

  const totalVolume = data
    .reduce((sum, p) => sum + BigInt(p.amount || '0'), BigInt(0))
    .toString();

  const successRate = total > 0 ? (settled / total) * 100 : 0;

  return {
    total,
    pending,
    verified,
    settled,
    failed,
    totalVolume,
    successRate,
  };
}

// ============================================================================
// Payment Store API (Auto-switching)
// ============================================================================

export const paymentStore = {
  /**
   * Add a new payment
   */
  async add(payment: Payment): Promise<void> {
    if (USE_SUPABASE) {
      await addToSupabase(payment);
    } else {
      paymentsCache.push(payment);
      savePaymentsToFile(paymentsCache);
      console.log(`➕ Payment added: ${payment.id} (${payment.status})`);
    }
  },

  /**
   * Get payment by ID
   */
  async get(id: string): Promise<Payment | undefined> {
    if (USE_SUPABASE) {
      return await getFromSupabase(id);
    } else {
      return paymentsCache.find((p) => p.id === id);
    }
  },

  /**
   * Get payment by transaction signature
   */
  async getBySignature(signature: string): Promise<Payment | undefined> {
    if (USE_SUPABASE) {
      return await getBySignatureFromSupabase(signature);
    } else {
      return paymentsCache.find((p) => p.signature === signature);
    }
  },

  /**
   * Get all payments
   */
  async getAll(): Promise<Payment[]> {
    if (USE_SUPABASE) {
      return await getAllFromSupabase();
    } else {
      return [...paymentsCache];
    }
  },

  /**
   * Get payments by status
   */
  async getByStatus(status: PaymentStatus): Promise<Payment[]> {
    if (USE_SUPABASE) {
      return await getByStatusFromSupabase(status);
    } else {
      return paymentsCache.filter((p) => p.status === status);
    }
  },

  /**
   * Get recent payments (newest first)
   */
  async getRecent(limit: number = 10): Promise<Payment[]> {
    if (USE_SUPABASE) {
      return await getRecentFromSupabase(limit);
    } else {
      return paymentsCache
        .sort((a, b) => b.timestamp - a.timestamp)
        .slice(0, limit);
    }
  },

  /**
   * Update payment
   */
  async update(id: string, updates: Partial<Payment>): Promise<boolean> {
    if (USE_SUPABASE) {
      return await updateInSupabase(id, updates);
    } else {
      const index = paymentsCache.findIndex((p) => p.id === id);

      if (index === -1) {
        console.warn(`⚠️ Payment not found: ${id}`);
        return false;
      }

      paymentsCache[index] = {
        ...paymentsCache[index],
        ...updates,
      };

      savePaymentsToFile(paymentsCache);
      console.log(`✏️  Payment updated: ${id}`);
      return true;
    }
  },

  /**
   * Get payment statistics
   */
  async getStats(): Promise<{
    total: number;
    pending: number;
    verified: number;
    settled: number;
    failed: number;
    totalVolume: string;
    successRate: number;
  }> {
    if (USE_SUPABASE) {
      return await getStatsFromSupabase();
    } else {
      const total = paymentsCache.length;
      const pending = paymentsCache.filter((p) => p.status === 'pending').length;
      const verified = paymentsCache.filter((p) => p.status === 'verified').length;
      const settled = paymentsCache.filter((p) => p.status === 'settled').length;
      const failed = paymentsCache.filter((p) => p.status === 'failed').length;

      const totalVolume = paymentsCache
        .reduce((sum, p) => sum + BigInt(p.amount || '0'), BigInt(0))
        .toString();

      const successRate = total > 0 ? (settled / total) * 100 : 0;

      return {
        total,
        pending,
        verified,
        settled,
        failed,
        totalVolume,
        successRate,
      };
    }
  },
};

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Generate unique payment ID
 */
export function generatePaymentId(): string {
  return `pay_${Date.now()}_${Math.random().toString(36).substring(7)}`;
}

/**
 * Create new payment record with dual amounts
 */
export function createPayment(params: {
  signature: string;
  sender: string;
  recipient: string;
  amountRequired: string;
  amountActual: string;
  amount: string;
  token: string;
  status?: PaymentStatus;
  network?: string;
  metadata?: Payment['metadata'];
}): Payment {
  return {
    id: generatePaymentId(),
    signature: params.signature,
    sender: params.sender,
    recipient: params.recipient,
    amountRequired: params.amountRequired,
    amountActual: params.amountActual,
    amount: params.amount,
    token: params.token,
    status: params.status || 'pending',
    timestamp: Date.now(),
    network: params.network,
    metadata: params.metadata,
  };
}

// ============================================================================
// Debug Utilities
// ============================================================================

if (process.env.NODE_ENV === 'development') {
  // @ts-expect-error - Expose for debugging in development
  global.paymentStore = paymentStore;
  console.log('💡 Payment store available at: global.paymentStore');
  if (!USE_SUPABASE) {
    console.log(`💡 Data file: ${PAYMENTS_FILE}`);
  }
}
