/**
 * POST /api/settle
 *
 * Settles a verified payment on-chain
 * Uses x402's built-in settle function to:
 * 1. Sign the partially-signed transaction with facilitator keypair
 * 2. Submit to Solana blockchain
 * 3. Wait for confirmation
 * 4. Return transaction signature
 */

import { NextRequest, NextResponse } from 'next/server';
import { exact } from 'x402/schemes';
import { paymentStore } from '@/lib/payment-store';
import { getFacilitatorSigner } from '@/lib/x402-signer';
import type { SettleResponse, X402RequestBody } from '@/lib/types';

export async function POST(request: NextRequest) {
  try {
    console.log('💸 Settle payment request received');

    // Parse request body
    const body: X402RequestBody = await request.json();
    console.log('   Request body keys:', Object.keys(body));

    const { x402Version, paymentPayload, paymentRequirements } = body;

    // Validate protocol version
    if (x402Version !== 1) {
      return NextResponse.json(
        {
          success: false,
          transaction: undefined,
          network: undefined,
          payer: undefined,
          error: `Unsupported protocol version: ${x402Version}`,
          txHash: null,
          networkId: null,
        } as SettleResponse,
        { status: 400 }
      );
    }

    console.log('   Scheme:', paymentPayload.scheme);
    console.log('   Network:', paymentPayload.network);
    console.log('   Required amount:', paymentRequirements.maxAmountRequired);

    // Get facilitator signer
    const signer = await getFacilitatorSigner();
    console.log('   Facilitator address:', signer.address);

    // Use x402's built-in settle function
    // This will:
    // 1. Sign the partially-signed transaction with facilitator
    // 2. Submit to blockchain
    // 3. Wait for confirmation
    console.log('   🔗 Settling transaction with x402...');

    const settleResult = await exact.svm.settle(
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

    console.log('   Settlement result:', settleResult);

    if (!settleResult.success) {
      console.log('   ❌ Settlement failed:', settleResult.errorReason);

      // Try to find and mark payment as failed
      const payments = await paymentStore.getAll();
      const payerAddress = settleResult.payer || paymentPayload.payload.from;
      const pendingPayment = payments.find(
        p => p.status === 'verified' &&
        p.sender === payerAddress &&
        p.recipient === paymentRequirements.payTo
      );

      if (pendingPayment) {
        await paymentStore.update(pendingPayment.id, {
          status: 'failed',
        });
      }

      return NextResponse.json({
        success: false,
        transaction: undefined,
        network: undefined,
        payer: undefined,
        error: settleResult.errorReason || 'Settlement failed',
        txHash: null,
        networkId: null,
      } as SettleResponse);
    }

    console.log('   ✅ Transaction settled on-chain');
    console.log('   Tx hash:', settleResult.transaction);
    const payerAddress = settleResult.payer || paymentPayload.payload.from;
    console.log('   Payer:', payerAddress);

    // Find the verified payment and update it to settled
    const payments = await paymentStore.getAll();
    const verifiedPayment = payments.find(
      p => p.status === 'verified' &&
      p.sender === payerAddress &&
      p.recipient === paymentRequirements.payTo
    );

    if (verifiedPayment) {
      // Update to settled status with real transaction hash
      await paymentStore.update(verifiedPayment.id, {
        status: 'settled',
        signature: settleResult.transaction, // Real on-chain signature
        txHash: settleResult.transaction,
      });

      console.log('   💾 Payment updated to settled:', verifiedPayment.id);
    } else {
      // Payment wasn't verified first, but we can still store it
      console.log('   ⚠️  No verified payment found, creating new record');

      const { createPayment } = await import('@/lib/payment-store');
      const payment = createPayment({
        signature: settleResult.transaction,
        sender: payerAddress,
        recipient: paymentRequirements.payTo,
        amountRequired: paymentRequirements.maxAmountRequired,
        amountActual: paymentRequirements.maxAmountRequired,
        amount: paymentRequirements.maxAmountRequired,
        token: paymentRequirements.asset,
        status: 'settled',
        network: paymentPayload.network,
        metadata: {
          resource: paymentRequirements.resource,
          description: paymentRequirements.description,
          scheme: paymentRequirements.scheme,
        },
      });

      // Add transaction hash
      payment.txHash = settleResult.transaction;

      await paymentStore.add(payment);
      console.log('   💾 New payment stored as settled:', payment.id);
    }

    // Return success
    return NextResponse.json({
      success: true,
      transaction: settleResult.transaction,
      network: settleResult.network,
      payer: payerAddress,
      error: null,
      txHash: settleResult.transaction,
      networkId: settleResult.network,
    } as SettleResponse);

  } catch (error) {
    console.error('❌ Settle endpoint error:', error);
    console.error('   Error stack:', error instanceof Error ? error.stack : 'No stack trace');
    console.error('   Error message:', error instanceof Error ? error.message : String(error));

    return NextResponse.json(
      {
        success: false,
        transaction: undefined,
        network: undefined,
        payer: undefined,
        error: `Settlement failed: ${error instanceof Error ? error.message : String(error)}`,
        txHash: null,
        networkId: null,
      } as SettleResponse,
      { status: 500 }
    );
  }
}

// Handle other methods
export async function GET() {
  return NextResponse.json(
    {
      error: 'Method not allowed. Use POST to settle payments.',
    },
    { status: 405 }
  );
}
