/**
 * Supabase Client (Server-Side Only)
 *
 * Provides singleton Supabase client for payment storage
 * Uses service role key for server-side operations
 *
 * IMPORTANT: Never expose service role key to the browser!
 * Do NOT use NEXT_PUBLIC_ prefix for Supabase credentials
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { PaymentMetadata } from './types';

/**
 * Database schema type for payments table
 * Matches Payment interface from lib/types.ts
 */
export interface PaymentRow {
  id: string;
  signature: string;
  sender: string;
  recipient: string;
  amount_required: string;
  amount_actual: string;
  amount: string; // Legacy
  token: string;
  status: 'verified' | 'settled' | 'failed' | 'pending';
  timestamp: number;
  tx_hash?: string | null;
  network?: string | null;
  slot?: number | null;
  metadata?: PaymentMetadata | null;
  created_at?: string;
  updated_at?: string;
}

// Singleton instance
let supabaseInstance: SupabaseClient | null = null;

/**
 * Get or create Supabase client singleton
 * Server-side only - uses service role key
 *
 * @returns Supabase client or null if not configured
 */
export function getSupabaseClient(): SupabaseClient | null {
  // Return existing instance if available
  if (supabaseInstance) {
    return supabaseInstance;
  }

  // Check if Supabase is configured
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    console.warn('Supabase not configured - missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
    return null;
  }

  // Create new client instance
  supabaseInstance = createClient(supabaseUrl, supabaseKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  console.log('✅ Supabase client initialized');

  return supabaseInstance;
}

/**
 * Check if Supabase is configured and available
 */
export function isSupabaseConfigured(): boolean {
  return !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

/**
 * Test Supabase connection
 * Useful for debugging and health checks
 */
export async function testSupabaseConnection(): Promise<{
  success: boolean;
  error?: string;
}> {
  try {
    const client = getSupabaseClient();

    if (!client) {
      return {
        success: false,
        error: 'Supabase not configured',
      };
    }

    // Simple query to test connection
    const { error } = await client.from('payments').select('id').limit(1);

    if (error) {
      return {
        success: false,
        error: error.message,
      };
    }

    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}
