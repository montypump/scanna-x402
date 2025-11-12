/**
 * POST /api/verify
 *
 * Verifies a payment signature without settling on-chain
 * Called by x402 middleware before allowing access to protected resource
 *
 * Uses x402's built-in verify function which simulates the transaction
 * WITHOUT submitting it to the blockchain
 */

import { NextRequest, NextResponse } from 'next/server';
import { exact } from 'x402/schemes';
import { paymentStore, createPayment } from '@/lib/payment-store';
import { getFacilitatorSigner } from '@/lib/x402-signer';
import { runStartupChecks } from '@/lib/startup-checks';
import type { VerifyResponse, X402RequestBody } from '@/lib/types';

// Run startup validation once when module loads
runStartupChecks();

export async function POST(request: NextRequest) {
  try {
    console.log('🔍 Verify payment request received');

    // Parse request body
    const body: X402RequestBody = await request.json();
    console.log('   Request body keys:', Object.keys(body));

    const { x402Version, paymentPayload, paymentRequirements } = body;

    // Validate protocol version
    if (x402Version !== 1) {
      return NextResponse.json(
        {
          isValid: false,
          invalidReason: `Unsupported protocol version: ${x402Version}`,
        } as VerifyResponse,
        { status: 400 }
      );
    }

    console.log('   Scheme:', paymentPayload.scheme);
    console.log('   Network:', paymentPayload.network);
    console.log('   Required amount:', paymentRequirements.maxAmountRequired);

    // Get facilitator signer
    const signer = await getFacilitatorSigner();
    console.log('   Facilitator address:', signer.address);

    // Use x402's built-in verify function
    // This SIMULATES the transaction but does NOT submit it to blockchain
    console.log('   🔗 Simulating transaction with x402...');

    const verifyResult = await exact.svm.verify(
      signer,
      paymentPayload,
      paymentRequirements,
      {
        svmConfig: {
          rpcUrl: process.env.SURFPOOL_MODE === 'true'
            ? 'http://127.0.0.1:8899'
            : 'https://api.devnet.solana.com'
        }
      }
    );

    console.log('   Verification result:', verifyResult);

    if (!verifyResult.isValid) {
      console.log('   ❌ Simulation failed:', verifyResult.invalidReason);

      return NextResponse.json({
        isValid: false,
        invalidReason: verifyResult.invalidReason || 'Transaction simulation failed',
      } as VerifyResponse);
    }

    console.log('   ✅ Transaction simulation passed');
    console.log('   Payer:', verifyResult.payer);

    // Store payment as "verified" (not settled yet)
    // The actual settlement will happen in /settle endpoint
    const payment = createPayment({
      signature: `pending_${Date.now()}`, // Temporary ID until settled
      sender: verifyResult.payer || 'unknown',
      recipient: paymentRequirements.payTo,
      amountRequired: paymentRequirements.maxAmountRequired,
      amountActual: paymentRequirements.maxAmountRequired,
      amount: paymentRequirements.maxAmountRequired,
      token: paymentRequirements.asset,
      status: 'verified', // NOT settled yet
      network: paymentPayload.network,
      metadata: {
        resource: paymentRequirements.resource,
        description: paymentRequirements.description,
        scheme: paymentRequirements.scheme,
      },
    });

    await paymentStore.add(payment);
    console.log('   💾 Payment stored as verified:', payment.id);

    // Return success
    return NextResponse.json({
      isValid: true,
      invalidReason: null,
      verificationDetails: {
        amount: payment.amount,
        sender: payment.sender,
        recipient: payment.recipient,
        timestamp: payment.timestamp,
      },
    } as VerifyResponse);

  } catch (error) {
    console.error('❌ Verify endpoint error:', error);
    console.error('   Error stack:', error instanceof Error ? error.stack : 'No stack trace');
    console.error('   Error message:', error instanceof Error ? error.message : String(error));

    return NextResponse.json(
      {
        isValid: false,
        invalidReason: `Server error: ${error instanceof Error ? error.message : String(error)}`,
      } as VerifyResponse,
      { status: 500 }
    );
  }
}

// Handle other methods
export async function GET() {
  return NextResponse.json(
    {
      error: 'Method not allowed. Use POST to verify payments.',
    },
    { status: 405 }
  );
}
