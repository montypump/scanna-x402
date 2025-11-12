#!/usr/bin/env tsx

/**
 * Supabase Connection Smoke Test
 *
 * Verifies that Supabase configuration is correct and database is accessible
 * Run: pnpm test:db
 */

import { getSupabaseClient } from '../lib/supabase';
import type { Payment } from '../lib/types';

async function testSupabaseConnection() {
  console.log('🧪 Testing Supabase connection...\n');

  // Check environment variables
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    console.error('❌ Supabase environment variables not set!\n');
    console.log('Required:');
    console.log('  - SUPABASE_URL');
    console.log('  - SUPABASE_SERVICE_ROLE_KEY\n');
    console.log('See SUPABASE_SETUP.md for instructions.\n');
    process.exit(1);
  }

  console.log(`📡 Supabase URL: ${supabaseUrl}`);
  console.log(`🔑 Service role key: ${supabaseKey.substring(0, 20)}...\n`);

  // Get Supabase client
  const supabase = getSupabaseClient();

  if (!supabase) {
    console.error('❌ Failed to create Supabase client!\n');
    process.exit(1);
  }

  try {
    // Test 1: Connection health
    console.log('1️⃣  Testing database connection...');
    const { error: healthError } = await supabase
      .from('payments')
      .select('count')
      .limit(1);

    if (healthError) {
      throw new Error(`Health check failed: ${healthError.message}`);
    }

    console.log('✅ Connection successful!\n');

    // Test 2: Write a test payment
    console.log('2️⃣  Writing test payment...');
    const testPayment: Payment = {
      id: `test_${Date.now()}`,
      signature: `test_sig_${Date.now()}`,
      sender: 'TestSender123',
      recipient: 'TestRecipient456',
      amountRequired: '1000000',
      amountActual: '1000000',
      amount: '1000000',
      token: 'USDC',
      status: 'verified',
      timestamp: Math.floor(Date.now() / 1000),
      network: 'solana-mainnet-beta',
      metadata: { test: true },
    };

    const { error: insertError } = await supabase.from('payments').insert([
      {
        id: testPayment.id,
        signature: testPayment.signature,
        sender: testPayment.sender,
        recipient: testPayment.recipient,
        amount_required: testPayment.amountRequired,
        amount_actual: testPayment.amountActual,
        amount: testPayment.amount,
        token: testPayment.token,
        status: testPayment.status,
        timestamp: testPayment.timestamp,
        network: testPayment.network,
        metadata: testPayment.metadata || {},
      },
    ]);

    if (insertError) {
      throw new Error(`Insert failed: ${insertError.message}`);
    }

    console.log(`✅ Test payment written: ${testPayment.id}\n`);

    // Test 3: Read back the test payment
    console.log('3️⃣  Reading test payment...');
    const { data: readData, error: readError } = await supabase
      .from('payments')
      .select('*')
      .eq('signature', testPayment.signature)
      .single();

    if (readError) {
      throw new Error(`Read failed: ${readError.message}`);
    }

    if (!readData) {
      throw new Error('Test payment not found after insert!');
    }

    console.log(`✅ Test payment retrieved: ${readData.id}\n`);

    // Test 4: Query stats (using aggregate)
    console.log('4️⃣  Testing stats query...');
    const { count, error: countError } = await supabase
      .from('payments')
      .select('*', { count: 'exact', head: true });

    if (countError) {
      throw new Error(`Stats query failed: ${countError.message}`);
    }

    console.log(`✅ Total payments in database: ${count}\n`);

    // Test 5: Cleanup - delete test payment
    console.log('5️⃣  Cleaning up test payment...');
    const { error: deleteError } = await supabase
      .from('payments')
      .delete()
      .eq('signature', testPayment.signature);

    if (deleteError) {
      throw new Error(`Cleanup failed: ${deleteError.message}`);
    }

    console.log('✅ Test payment cleaned up\n');

    // Success!
    console.log('🎉 All Supabase tests passed!\n');
    console.log('Your Supabase configuration is working correctly.');
    console.log('You can now deploy to Vercel with confidence.\n');

    process.exit(0);
  } catch (error) {
    console.error('\n❌ Supabase test failed!\n');
    console.error(error);
    console.error('\nTroubleshooting:');
    console.error('1. Check that your Supabase project is running (not paused)');
    console.error('2. Verify environment variables are correct');
    console.error('3. Ensure schema.sql has been run in Supabase SQL Editor');
    console.error('4. Check Supabase dashboard for any errors\n');
    console.error('See SUPABASE_SETUP.md for detailed setup instructions.\n');

    process.exit(1);
  }
}

// Run test
testSupabaseConnection();
