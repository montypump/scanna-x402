-- ============================================================================
-- Scanna x402 - Supabase Schema
-- ============================================================================
-- This schema supports the Payment type defined in lib/types.ts
-- Run this SQL in your Supabase SQL Editor to create the payments table

-- Drop existing table if recreating (CAUTION: destroys data)
-- DROP TABLE IF EXISTS payments CASCADE;

-- Create payments table
CREATE TABLE IF NOT EXISTS payments (
  -- Primary identifiers
  id TEXT PRIMARY KEY,
  signature TEXT UNIQUE NOT NULL,

  -- Wallet addresses
  sender TEXT NOT NULL,
  recipient TEXT NOT NULL,

  -- Amount tracking (dual amounts for overpayment/tipping)
  amount_required TEXT NOT NULL,  -- Required minimum (from paymentRequirements)
  amount_actual TEXT NOT NULL,     -- Actually paid (from paymentPayload)
  amount TEXT NOT NULL,             -- Legacy field (same as amount_actual)

  -- Token and status
  token TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('verified', 'settled', 'failed', 'pending')),

  -- Timestamps
  timestamp BIGINT NOT NULL,  -- Unix timestamp in milliseconds

  -- Transaction details
  tx_hash TEXT,               -- Blockchain transaction hash (after settlement)
  network TEXT,               -- Solana network (solana-devnet, solana-mainnet-beta)
  slot BIGINT,                -- Solana slot number

  -- Metadata (flexible JSON storage)
  metadata JSONB DEFAULT '{}'::JSONB,

  -- Timestamps for record keeping
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- Indexes for Performance
-- ============================================================================

-- Index on signature for fast lookup by transaction signature
CREATE INDEX IF NOT EXISTS idx_payments_signature ON payments(signature);

-- Index on status for filtering by payment state
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);

-- Index on timestamp for sorting by time (most recent first)
CREATE INDEX IF NOT EXISTS idx_payments_timestamp ON payments(timestamp DESC);

-- Index on sender for user payment history
CREATE INDEX IF NOT EXISTS idx_payments_sender ON payments(sender);

-- Index on recipient for merchant analytics
CREATE INDEX IF NOT EXISTS idx_payments_recipient ON payments(recipient);

-- Composite index for status+timestamp (common query pattern)
CREATE INDEX IF NOT EXISTS idx_payments_status_timestamp ON payments(status, timestamp DESC);

-- Index on network for network-specific queries
CREATE INDEX IF NOT EXISTS idx_payments_network ON payments(network);

-- GIN index on metadata for JSON queries
CREATE INDEX IF NOT EXISTS idx_payments_metadata ON payments USING GIN (metadata);

-- ============================================================================
-- Triggers for Auto-updating Timestamps
-- ============================================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to auto-update updated_at on row update
DROP TRIGGER IF EXISTS update_payments_updated_at ON payments;
CREATE TRIGGER update_payments_updated_at
  BEFORE UPDATE ON payments
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================
-- Enable RLS for production security
-- For development, you can disable RLS or create policies

-- Enable RLS on payments table
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;

-- Policy: Service role can do anything (for server-side operations)
CREATE POLICY "Service role has full access"
  ON payments
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Policy: Authenticated users can read all payments (optional - adjust as needed)
CREATE POLICY "Users can read all payments"
  ON payments
  FOR SELECT
  TO authenticated
  USING (true);

-- Policy: Anon users cannot access (secure by default)
-- If you need public read access, create an additional policy

-- ============================================================================
-- Helper Views (Optional)
-- ============================================================================

-- View for recent payments
CREATE OR REPLACE VIEW recent_payments AS
SELECT
  id,
  signature,
  sender,
  recipient,
  amount_actual,
  amount_required,
  token,
  status,
  timestamp,
  tx_hash,
  network,
  metadata,
  created_at
FROM payments
ORDER BY timestamp DESC
LIMIT 100;

-- View for payment statistics
CREATE OR REPLACE VIEW payment_stats AS
SELECT
  COUNT(*) as total_payments,
  COUNT(*) FILTER (WHERE status = 'settled') as settled_count,
  COUNT(*) FILTER (WHERE status = 'verified') as verified_count,
  COUNT(*) FILTER (WHERE status = 'failed') as failed_count,
  SUM(CAST(amount_actual AS BIGINT)) as total_volume,
  ROUND(
    (COUNT(*) FILTER (WHERE status = 'settled' OR status = 'verified')::NUMERIC /
     NULLIF(COUNT(*)::NUMERIC, 0)) * 100,
    2
  ) as success_rate
FROM payments;

-- ============================================================================
-- Sample Queries
-- ============================================================================

-- Get recent payments
-- SELECT * FROM recent_payments LIMIT 20;

-- Get payment by signature
-- SELECT * FROM payments WHERE signature = 'YOUR_SIGNATURE_HERE';

-- Get user's payment history
-- SELECT * FROM payments WHERE sender = 'USER_ADDRESS' ORDER BY timestamp DESC;

-- Get analytics
-- SELECT * FROM payment_stats;

-- Get payments with overpayment
-- SELECT *,
--   (CAST(amount_actual AS BIGINT) - CAST(amount_required AS BIGINT)) as tip_amount
-- FROM payments
-- WHERE CAST(amount_actual AS BIGINT) > CAST(amount_required AS BIGINT);

-- ============================================================================
-- Agent Wallets Table (CDP Integration)
-- ============================================================================
-- Stores wallets created for AI agents via CDP Embedded Wallet API
-- Supports both real CDP wallets and deterministic mock wallets

CREATE TABLE IF NOT EXISTS agent_wallets (
  -- Primary identifier
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Agent identifier (unique per agent)
  agent_id TEXT NOT NULL,

  -- CDP wallet ID (from CDP API) or mock label
  wallet_id TEXT,

  -- Blockchain address
  address TEXT NOT NULL,

  -- Network (solana, ethereum, base, etc.)
  network TEXT NOT NULL,

  -- Source: 'cdp' for real CDP wallets, 'mock' for deterministic fallback
  source TEXT NOT NULL CHECK (source IN ('cdp', 'mock')),

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- Indexes for Agent Wallets
-- ============================================================================

-- Index on agent_id for fast lookup by agent
CREATE INDEX IF NOT EXISTS idx_agent_wallets_agent ON agent_wallets(agent_id);

-- Index on address for reverse lookup
CREATE INDEX IF NOT EXISTS idx_agent_wallets_address ON agent_wallets(address);

-- Index on source for filtering by wallet type
CREATE INDEX IF NOT EXISTS idx_agent_wallets_source ON agent_wallets(source);

-- ============================================================================
-- Row Level Security for Agent Wallets
-- ============================================================================

-- Enable RLS on agent_wallets table
ALTER TABLE agent_wallets ENABLE ROW LEVEL SECURITY;

-- Policy: Service role has full access
CREATE POLICY "Service role has full access to agent_wallets"
  ON agent_wallets
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Policy: Authenticated users can read all agent wallets (optional)
CREATE POLICY "Users can read agent wallets"
  ON agent_wallets
  FOR SELECT
  TO authenticated
  USING (true);

-- ============================================================================
-- Migration Notes
-- ============================================================================
--
-- To create this table in Supabase:
-- 1. Go to https://app.supabase.com
-- 2. Select your project
-- 3. Navigate to "SQL Editor"
-- 4. Paste this entire file
-- 5. Click "Run"
--
-- To get your connection details:
-- 1. Go to Project Settings > API
-- 2. Copy "Project URL" → SUPABASE_URL
-- 3. Copy "service_role" secret → SUPABASE_SERVICE_ROLE_KEY
--
-- Add to .env.local:
-- SUPABASE_URL=https://your-project.supabase.co
-- SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
--
-- ============================================================================
