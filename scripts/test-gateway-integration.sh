#!/bin/bash
#
# Manual Integration Test Script
# Tests Gateway-Facilitator integration with deterministic mock validation
#
# Prerequisites:
# - Facilitator running on http://localhost:3001
# - Gateway running on http://localhost:8787 (for Gateway mode tests)
#
# Usage:
#   bash scripts/test-gateway-integration.sh
#

set -e  # Exit on error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Test configuration
FACILITATOR_URL="http://localhost:3001"
GATEWAY_URL="http://localhost:8787"
TEST_WALLET="DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK"
TMP_DIR="/tmp/scanna-integration-tests"

# Create temp directory for storing responses
mkdir -p "$TMP_DIR"

echo -e "${BLUE}╔═══════════════════════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║   Gateway-Facilitator Integration Test Suite                 ║${NC}"
echo -e "${BLUE}╚═══════════════════════════════════════════════════════════════╝${NC}"
echo ""

#
# Test 1: Facilitator Health Check
#
echo -e "${YELLOW}[TEST 1]${NC} Facilitator Health Check"
HEALTH_RESPONSE=$(curl -s "$FACILITATOR_URL/api/health")
if echo "$HEALTH_RESPONSE" | grep -q "ok"; then
  echo -e "${GREEN}✓ Facilitator is running${NC}"
else
  echo -e "${RED}✗ Facilitator health check failed${NC}"
  echo "Response: $HEALTH_RESPONSE"
  exit 1
fi
echo ""

#
# Test 2: Mock Mode - Deterministic Data Generation
#
echo -e "${YELLOW}[TEST 2]${NC} Mock Mode - Deterministic Data Generation"
echo "Testing facilitator without Gateway URL (SCANNA_GATEWAY_BASE_URL not set)"

# Generate mock data twice for the same wallet
MOCK_RESPONSE_1=$(curl -s "$FACILITATOR_URL/api/intent?walletAddress=$TEST_WALLET")
sleep 1  # Wait 1 second to ensure different timestamp
MOCK_RESPONSE_2=$(curl -s "$FACILITATOR_URL/api/intent?walletAddress=$TEST_WALLET")

# Save responses for comparison
echo "$MOCK_RESPONSE_1" | jq '.' > "$TMP_DIR/mock_response_1.json"
echo "$MOCK_RESPONSE_2" | jq '.' > "$TMP_DIR/mock_response_2.json"

# Check if dataSource is "mock"
DATA_SOURCE=$(echo "$MOCK_RESPONSE_1" | jq -r '.metadata.dataSource')
if [ "$DATA_SOURCE" == "mock" ]; then
  echo -e "${GREEN}✓ Data source is 'mock'${NC}"
else
  echo -e "${RED}✗ Expected dataSource 'mock', got '$DATA_SOURCE'${NC}"
  exit 1
fi

# Extract key fields for determinism check (excluding timestamp/metadata.timestamp)
PERSONA_1=$(echo "$MOCK_RESPONSE_1" | jq -r '.persona.type')
PERSONA_2=$(echo "$MOCK_RESPONSE_2" | jq -r '.persona.type')
VOLUME_1=$(echo "$MOCK_RESPONSE_1" | jq -r '.summary.totalVolumeUSD')
VOLUME_2=$(echo "$MOCK_RESPONSE_2" | jq -r '.summary.totalVolumeUSD')
INTENT_COUNT_1=$(echo "$MOCK_RESPONSE_1" | jq -r '.recentIntents | length')
INTENT_COUNT_2=$(echo "$MOCK_RESPONSE_2" | jq -r '.recentIntents | length')

if [ "$PERSONA_1" == "$PERSONA_2" ] && \
   [ "$VOLUME_1" == "$VOLUME_2" ] && \
   [ "$INTENT_COUNT_1" == "$INTENT_COUNT_2" ]; then
  echo -e "${GREEN}✓ Deterministic generation confirmed (same wallet → same data)${NC}"
  echo "  Persona: $PERSONA_1"
  echo "  Volume: $VOLUME_1 USD"
  echo "  Intents: $INTENT_COUNT_1 events"
else
  echo -e "${RED}✗ Non-deterministic data detected!${NC}"
  echo "  Persona: $PERSONA_1 vs $PERSONA_2"
  echo "  Volume: $VOLUME_1 vs $VOLUME_2"
  echo "  Intents: $INTENT_COUNT_1 vs $INTENT_COUNT_2"
  exit 1
fi
echo ""

#
# Test 3: Different Wallets Generate Different Data
#
echo -e "${YELLOW}[TEST 3]${NC} Different Wallets Generate Different Data"
TEST_WALLET_2="CmGgLQL36Y9ubtTsy2zmE46TAxwCBm66onZmPPhUWNqv"

WALLET_1_RESPONSE=$(curl -s "$FACILITATOR_URL/api/intent?walletAddress=$TEST_WALLET")
WALLET_2_RESPONSE=$(curl -s "$FACILITATOR_URL/api/intent?walletAddress=$TEST_WALLET_2")

VOLUME_W1=$(echo "$WALLET_1_RESPONSE" | jq -r '.summary.totalVolumeUSD')
VOLUME_W2=$(echo "$WALLET_2_RESPONSE" | jq -r '.summary.totalVolumeUSD')

if [ "$VOLUME_W1" != "$VOLUME_W2" ]; then
  echo -e "${GREEN}✓ Different wallets produce different data${NC}"
  echo "  Wallet 1 volume: $VOLUME_W1 USD"
  echo "  Wallet 2 volume: $VOLUME_W2 USD"
else
  echo -e "${RED}✗ Same data for different wallets (should differ)${NC}"
  exit 1
fi
echo ""

#
# Test 4: Schema Validation
#
echo -e "${YELLOW}[TEST 4]${NC} Response Schema Validation"

# Check required top-level fields
REQUIRED_FIELDS=("walletAddress" "persona" "recentIntents" "trends" "summary" "metadata")
for field in "${REQUIRED_FIELDS[@]}"; do
  if echo "$MOCK_RESPONSE_1" | jq -e ".$field" > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Field '$field' present${NC}"
  else
    echo -e "${RED}✗ Missing required field '$field'${NC}"
    exit 1
  fi
done

# Check persona structure
PERSONA_TYPE=$(echo "$MOCK_RESPONSE_1" | jq -r '.persona.type')
PERSONA_CONFIDENCE=$(echo "$MOCK_RESPONSE_1" | jq -r '.persona.confidence')
if [[ "$PERSONA_TYPE" =~ ^(defi_trader|nft_collector|hodler|yield_farmer|degen|whale)$ ]]; then
  echo -e "${GREEN}✓ Valid persona type: $PERSONA_TYPE${NC}"
else
  echo -e "${RED}✗ Invalid persona type: $PERSONA_TYPE${NC}"
  exit 1
fi

if [ "$PERSONA_CONFIDENCE" -ge 0 ] && [ "$PERSONA_CONFIDENCE" -le 100 ]; then
  echo -e "${GREEN}✓ Valid persona confidence: $PERSONA_CONFIDENCE${NC}"
else
  echo -e "${RED}✗ Invalid persona confidence: $PERSONA_CONFIDENCE${NC}"
  exit 1
fi
echo ""

#
# Test 5: Gateway Proxy (Optional - only if Gateway is running)
#
echo -e "${YELLOW}[TEST 5]${NC} Gateway Proxy Integration (Optional)"
echo "Checking if Gateway is available at $GATEWAY_URL..."

if curl -s --max-time 2 "$GATEWAY_URL" > /dev/null 2>&1; then
  echo -e "${GREEN}✓ Gateway is running${NC}"

  # Test proxy endpoint
  echo "Testing facilitator proxy: /api/intent-gateway/api/intent"
  PROXY_RESPONSE=$(curl -s "$FACILITATOR_URL/api/intent-gateway/api/intent?walletAddress=$TEST_WALLET")

  # Check if envelope structure exists
  if echo "$PROXY_RESPONSE" | jq -e '.data' > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Proxy returns Gateway envelope structure${NC}"
    PROXY_DATA_SOURCE=$(echo "$PROXY_RESPONSE" | jq -r '.data.metadata.dataSource')
    echo "  Gateway data source: $PROXY_DATA_SOURCE"
  else
    echo -e "${YELLOW}⚠ Proxy response missing envelope (may be error response)${NC}"
    echo "Response: $(echo "$PROXY_RESPONSE" | jq '.')"
  fi
else
  echo -e "${YELLOW}⚠ Gateway not running - skipping proxy test${NC}"
  echo "  To test Gateway integration:"
  echo "    1. Deploy your Scanna Intent Gateway (edge proxy)"
  echo "    2. Set SCANNA_GATEWAY_BASE_URL=http://localhost:8787 in .env.local"
  echo "    3. Restart facilitator"
fi
echo ""

#
# Test 6: Intent Type Filtering
#
echo -e "${YELLOW}[TEST 6]${NC} Intent Type Filtering"

FILTER_RESPONSE=$(curl -s "$FACILITATOR_URL/api/intent?walletAddress=$TEST_WALLET&intentType=swap")
INTENT_TYPES=$(echo "$FILTER_RESPONSE" | jq -r '.recentIntents[].type' | sort -u)

if [ "$INTENT_TYPES" == "swap" ]; then
  echo -e "${GREEN}✓ Intent filtering works (only swap events)${NC}"
else
  echo -e "${RED}✗ Intent filtering failed (expected only 'swap', got multiple types)${NC}"
  echo "  Types found: $INTENT_TYPES"
  exit 1
fi
echo ""

#
# Summary
#
echo -e "${BLUE}╔═══════════════════════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║   Test Results                                                ║${NC}"
echo -e "${BLUE}╚═══════════════════════════════════════════════════════════════╝${NC}"
echo -e "${GREEN}✓ All tests passed!${NC}"
echo ""
echo "Test artifacts saved to: $TMP_DIR"
echo "  - mock_response_1.json"
echo "  - mock_response_2.json"
echo ""
echo -e "${GREEN}Integration test suite completed successfully.${NC}"
