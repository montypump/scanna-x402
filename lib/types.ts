/**
 * Scanna x402 - Type Definitions
 *
 * Follows x402 protocol specification:
 * https://github.com/coinbase/x402
 */

// ============================================================================
// x402 Protocol Types (from specification)
// ============================================================================

/**
 * Payment requirements returned in 402 response
 * Tells client what payment is needed
 */
export interface PaymentRequirements {
  /** Payment scheme (e.g., "exact" for fixed amount) */
  scheme: string;

  /** Blockchain network (e.g., "solana-devnet", "solana-mainnet-beta") */
  network: string;

  /** Maximum payment amount in atomic units (e.g., "100000" = 0.1 USDC with 6 decimals) */
  maxAmountRequired: string;

  /** URL of the protected resource */
  resource: string;

  /** Human-readable description of what's being paid for */
  description: string;

  /** MIME type of the resource response */
  mimeType: string;

  /** Optional JSON schema for the response structure */
  outputSchema?: object | null;

  /** Blockchain address to receive payment */
  payTo: string;

  /** Maximum time in seconds for server to respond */
  maxTimeoutSeconds: number;

  /** Token contract address (e.g., USDC mint on Solana) */
  asset: string;

  /** Scheme-specific extra data */
  extra: object | null;
}

/**
 * Payment payload sent in X-PAYMENT header
 * Created by client after making blockchain payment
 */
export interface PaymentPayload {
  /** Protocol version (currently 1) */
  x402Version: number;

  /** Payment scheme matching PaymentRequirements.scheme */
  scheme: string;

  /** Network matching PaymentRequirements.network */
  network: string;

  /** Scheme-specific payment data */
  payload: {
    /** Blockchain transaction signature */
    signature: string;

    /** Actual payment amount in atomic units */
    amount: string;

    /** Payer's wallet address */
    from: string;

    /** Unix timestamp when payment was created */
    timestamp: number;
  };
}

/**
 * 402 Payment Required response body
 * Returned by server when payment is needed
 */
export interface PaymentRequiredResponse {
  /** Protocol version */
  x402Version: number;

  /** List of accepted payment options */
  accepts: PaymentRequirements[];

  /** Optional error message */
  error?: string;
}

// ============================================================================
// Facilitator API Types
// ============================================================================

/**
 * Request to /verify endpoint
 * Pre-flight verification without on-chain settlement
 */
export interface VerifyRequest {
  /** Protocol version */
  x402Version: number;

  /** Base64-encoded PaymentPayload from X-PAYMENT header */
  paymentHeader: string;

  /** Payment requirements for this resource */
  paymentRequirements: PaymentRequirements;
}

/**
 * Raw request body for /verify and /settle endpoints
 * Received from x402 middleware
 */
export interface X402RequestBody {
  /** Protocol version */
  x402Version: number;

  /** Payment payload containing transaction data */
  paymentPayload: {
    scheme: string;
    network: string;
    payload: {
      signature: string;
      amount: string;
      from: string;
      timestamp: number;
    };
  };

  /** Payment requirements for this resource */
  paymentRequirements: PaymentRequirements;
}

/**
 * Response from /verify endpoint
 * Indicates if payment is valid
 */
export interface VerifyResponse {
  /** Whether payment passed verification */
  isValid: boolean;

  /** Reason for failure if isValid=false */
  invalidReason: string | null;

  /** Optional verification details */
  verificationDetails?: {
    amount: string;
    sender: string;
    recipient: string;
    timestamp: number;
  };
}

/**
 * Request to /settle endpoint
 * Execute on-chain payment settlement
 */
export interface SettleRequest {
  /** Protocol version */
  x402Version: number;

  /** Base64-encoded PaymentPayload */
  paymentHeader: string;

  /** Payment requirements */
  paymentRequirements: PaymentRequirements;
}

/**
 * Response from /settle endpoint
 * Result of on-chain settlement
 */
export interface SettleResponse {
  /** Whether settlement succeeded */
  success: boolean;

  /** Blockchain transaction hash (x402 standard field name) */
  transaction?: string;

  /** Network where payment was settled (x402 standard field name) */
  network?: string;

  /** Payer's wallet address (x402 standard field name) */
  payer?: string;

  /** Error message if success=false */
  error: string | null;

  /** Blockchain transaction hash (legacy field, same as transaction) */
  txHash: string | null;

  /** Network where payment was settled (legacy field, same as network) */
  networkId: string | null;

  /** Optional settlement details */
  settlementDetails?: {
    confirmedAt: number;
    slot: number;
    fee: number;
  };
}

/**
 * Response from /supported endpoint
 * Lists payment schemes and networks the facilitator supports
 */
export interface SupportedResponse {
  /** Array of supported (scheme, network) pairs */
  kinds: Array<{
    scheme: string;
    network: string;
    extra?: {
      feePayer?: string;
      [key: string]: unknown;
    };
  }>;
}

// ============================================================================
// Internal Payment Tracking Types
// ============================================================================

/**
 * Payment metadata structure
 * Additional contextual information about a payment
 */
export interface PaymentMetadata {
  /** URL of the protected resource being paid for */
  resource?: string;

  /** Human-readable description of the payment */
  description?: string;

  /** Payment scheme used (e.g., "exact") */
  scheme?: string;

  /** Any additional custom metadata */
  [key: string]: string | number | boolean | undefined;
}

/**
 * Payment status lifecycle
 */
export type PaymentStatus = 'pending' | 'verified' | 'settled' | 'failed';

/**
 * Internal payment record
 * Stored in payment-store for tracking and analytics
 */
export interface Payment {
  /** Unique payment identifier */
  id: string;

  /** Blockchain transaction signature */
  signature: string;

  /** Payer's wallet address */
  sender: string;

  /** Recipient's wallet address */
  recipient: string;

  /** Required payment amount in atomic units (from paymentRequirements) */
  amountRequired: string;

  /** Actual payment amount in atomic units (from paymentPayload) */
  amountActual: string;

  /** Legacy amount field - same as amountActual for backwards compatibility */
  amount: string;

  /** Token contract address */
  token: string;

  /** Current payment status */
  status: PaymentStatus;

  /** Unix timestamp when payment was created */
  timestamp: number;

  /** Blockchain transaction hash (after settlement) */
  txHash?: string;

  /** Network where payment was made */
  network?: string;

  /** Slot number (Solana-specific) */
  slot?: number;

  /** Optional metadata */
  metadata?: PaymentMetadata;
}

/**
 * Payment analytics data
 */
export interface PaymentAnalytics {
  /** Total number of transactions */
  totalTransactions: number;

  /** Total payment volume in atomic units */
  totalVolume: string;

  /** Success rate as percentage (0-100) */
  successRate: number;

  /** Recent payments */
  recentPayments: Payment[];

  /** Timestamp when analytics were generated */
  timestamp: number;

  /** Optional price data (from Switchboard) */
  priceData?: {
    usdcPrice: number;
    solPrice: number;
    timestamp: number;
    source: 'switchboard' | 'mock' | 'fallback';
  };
}

// ============================================================================
// Wallet Types
// ============================================================================

/**
 * CDP wallet creation request
 */
export interface CreateWalletRequest {
  /** Unique identifier for the agent */
  agentId: string;

  /** Network to create wallet on */
  network: 'solana-devnet' | 'solana-mainnet-beta' | 'solana';
}

/**
 * CDP wallet creation response
 */
export interface CreateWalletResponse {
  /** Blockchain address of created wallet */
  walletAddress: string;

  /** CDP wallet identifier */
  walletId: string;

  /** Network where wallet was created */
  network: string;

  /** Source of wallet creation */
  source: 'cdp' | 'mock';

  /** Optional faucet transaction signature (if faucet was requested) */
  faucetTx?: string;
}

// ============================================================================
// Utility Types
// ============================================================================

/**
 * Solana token transfer parameters
 */
export interface TokenTransferParams {
  /** Sender's wallet */
  from: string;

  /** Recipient's wallet */
  to: string;

  /** Amount in atomic units */
  amount: string;

  /** Token mint address */
  mint: string;
}

/**
 * Transaction verification result
 */
export interface TransactionVerificationResult {
  /** Whether transaction is valid */
  isValid: boolean;

  /** Reason for invalidity */
  reason?: string;

  /** Verified transaction details */
  details?: {
    sender: string;
    recipient: string;
    amount: string;
    timestamp: number;
    slot?: number;
  };
}

/**
 * Network badge for UI display
 */
export interface NetworkBadge {
  /** Display label with emoji */
  label: string;

  /** Color theme */
  color: 'green' | 'yellow' | 'red';

  /** Full network description */
  description: string;
}

// ============================================================================
// Error Types
// ============================================================================

/**
 * Facilitator error
 */
export class FacilitatorError extends Error {
  constructor(
    message: string,
    public code: string,
    public details?: unknown
  ) {
    super(message);
    this.name = 'FacilitatorError';
  }
}

/**
 * Blockchain error
 */
export class BlockchainError extends Error {
  constructor(
    message: string,
    public txHash?: string,
    public details?: unknown
  ) {
    super(message);
    this.name = 'BlockchainError';
  }
}

// ============================================================================
// Helper Type Guards
// ============================================================================

/**
 * Check if payment is settled
 */
export function isSettled(payment: Payment): boolean {
  return payment.status === 'settled' && !!payment.txHash;
}

/**
 * Check if payment failed
 */
export function isFailed(payment: Payment): boolean {
  return payment.status === 'failed';
}

/**
 * Check if payment is pending
 */
export function isPending(payment: Payment): boolean {
  return payment.status === 'pending' || payment.status === 'verified';
}

// ============================================================================
// Scanna Intent API Types
// ============================================================================

/**
 * Re-export Scanna Intent API types for convenience
 * Actual implementation is in lib/scanna-client.ts
 */
export type {
  ScannaIntentRequest,
  ScannaIntentResponse,
  IntentPersona,
  IntentEvent,
  IntentTrend,
} from './scanna-client';
