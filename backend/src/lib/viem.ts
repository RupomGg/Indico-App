import {
  createPublicClient,
  createWalletClient,
  fallback,
  http,
  parseAbi,
  decodeErrorResult,
  formatEther,
  type Hex,
  type Address,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia, base } from "viem/chains";
import { env } from "../config/env.js";
import { BASE_MAINNET, assertRpcChains, rpcHost, rpcUrlsFor } from "./network.js";

// Minimal ABI containing all client-touching external functions and custom errors
export const INDICO_LEDGER_ABI = parseAbi([
  // Functions
  "function signTerms(bytes32 acceptedHash) external",
  "function registerAsset(bytes32 docHash, uint8 assetType, uint256 value) external",
  "function spend(address merchant, uint256 amount) external",
  "function requestLoan(uint256 principal) external returns (uint256 loanId)",
  "function repay(uint256 loanId) external",
  "function extend(uint256 loanId) external",
  "function liquidate(uint256 loanId) external",
  "function deposit(uint256 amount) external",
  "function sweep(address merchant) external",
  "function withdraw(uint256 assets) external",
  "function withdrawAll() external",
  "function setUserApproved(address user, bool approved, bytes32 accountRef) external",
  "function setMerchantApproved(address m, bool approved, bytes32 agreementHash) external",
  "function setTermsHash(bytes32 newHash) external",
  "function adminIssueCredit(address user, uint256 amount, bytes32 memo) external",
  "function adminDebitCredit(address user, uint256 amount, bytes32 memo) external",
  "function pause() external",
  "function unpause() external",

  // Views
  "function credit(address user) external view returns (uint256)",
  "function maxWithdraw(address merchant) external view returns (uint256)",
  "function participantRole(address account) external view returns (uint8)",
  "function paused() external view returns (bool)",
  "function lockedCredit(address user) external view returns (uint256)",
  "function available(address user) external view returns (uint256)",
  "function maxBorrow(address user) external view returns (uint256)",
  "function collateralFor(uint256 principal) external pure returns (uint256)",
  "function poolUsdc() external view returns (uint256)",
  "function totalLent() external view returns (uint256)",
  "function termsHash() external view returns (bytes32)",
  "function termsSigned(address user) external view returns (bool)",
  "function approvedUser(address user) external view returns (bool)",
  "function accountRefOf(address wallet) external view returns (bytes32)",
  "function approvedMerchant(address merchant) external view returns (bool)",
  "function merchantAgreement(address merchant) external view returns (bytes32)",
  "function depositBoxOf(address merchant) external view returns (address)",
  "function assetRegistered(bytes32 docHash) external view returns (bool)",
  "function poolAvailable() external view returns (uint256)",
  "function nextLoanId() external view returns (uint256)",
  "function loans(uint256 loanId) external view returns (address borrower, uint64 dueDate, uint16 extensionCount, uint8 status, uint128 principal, uint128 collateral)",

  // Events (spec section 7, docs/event-catalogue.md)
  "event TermsHashSet(bytes32 indexed termsHash)",
  "event TermsSigned(address indexed signer, bytes32 indexed termsHash, uint256 at)",
  "event UserApprovalSet(address indexed user, bool approved, bytes32 indexed accountRef)",
  "event AccountMoved(address indexed oldWallet, address indexed newWallet, bytes32 indexed accountRef, uint256 creditMoved)",
  "event MerchantApprovalSet(address indexed merchant, bool approved)",
  "event MerchantAgreementRecorded(address indexed merchant, bytes32 indexed termsHash, bytes32 agreementHash)",
  "event DepositBoxAssigned(address indexed merchant, address box)",
  "event AssetRegistered(address indexed user, bytes32 indexed docHash, uint8 assetType, uint256 value)",
  "event CreditMinted(address indexed user, uint256 amount, bytes32 reason)",
  "event CreditBurned(address indexed user, uint256 amount, bytes32 reason)",
  "event Spent(address indexed user, address indexed merchant, uint256 amount)",
  "event MerchantReceipt(address indexed merchant, address indexed payer, uint256 amount, uint256 at)",
  "event Deposited(address indexed merchant, uint256 assets, uint256 shares)",
  "event Withdrawn(address indexed merchant, uint256 assets, uint256 shares)",
  "event LoanOpened(uint256 indexed loanId, address indexed borrower, uint256 principal, uint256 collateral, uint64 dueDate)",
  "event LoanExtended(uint256 indexed loanId, uint64 newDueDate, uint16 extensionCount)",
  "event LoanRepaid(uint256 indexed loanId, address indexed borrower, uint256 principal)",
  "event LoanDefaulted(uint256 indexed loanId, address indexed borrower, uint256 principal, uint256 collateral, address caller)",
  "event PauseTimesSet(uint64 lastPausedAt, uint64 lastUnpausedAt)",
  "event CollateralLocked(address indexed user, uint256 amount, uint256 indexed loanId)",
  "event CollateralReleased(address indexed user, uint256 amount, uint256 indexed loanId)",
  "event Paused(address account)",
  "event Unpaused(address account)",

  // Custom Errors
  "error ZeroAddress()",
  "error ZeroAmount()",
  "error ZeroTermsHash()",
  "error ZeroAccountRef()",
  "error ZeroDocHash()",
  "error TermsNotSet()",
  "error WrongTermsHash()",
  "error AlreadySigned()",
  "error TermsNotSigned()",
  "error ZeroAgreementHash()",
  "error AgreementHashOnRevoke()",
  "error NotApprovedUser()",
  "error NotApprovedMerchant()",
  "error InvalidParticipant(address account)",
  "error ParticipantRoleConflict(address account)",
  "error WalletAlreadyLinked(address wallet, bytes32 accountRef)",
  "error AccountAlreadyLinked(bytes32 accountRef, address wallet)",
  "error AccountRefMismatch(address wallet, bytes32 accountRef)",
  "error AccountHasLockedCredit(address wallet, uint256 locked)",
  "error WalletNotFresh(address wallet)",
  "error NotAUser(address account)",
  "error InvalidAssetType(uint8 assetType)",
  "error AssetAlreadyRegistered()",
  "error InsufficientAvailableCredit(uint256 needed, uint256 available)",
  "error InsufficientLiquidity(uint256 needed, uint256 available)",
  "error LoanNotFound()",
  "error LoanNotActive()",
  "error NotBorrower()",
  "error ExtensionWindowNotOpen(uint64 opensAt)",
  "error ExtensionWindowClosed()",
  "error LiquidationGracePeriod(uint256 graceEndsAt)",
  "error NotYetDue(uint64 dueDate)",
  "error RepaymentShort(uint256 expected, uint256 received)",
  "error CreditCapExceeded(uint256 amount, uint256 room)",
  "error ZeroShares()",
  "error InsufficientShares(uint256 needed, uint256 held)",
  "error EnforcedPause()",
  "error ExpectedPause()",
]);

export const ERC20_ABI = parseAbi([
  "event Transfer(address indexed from, address indexed to, uint256 value)",
  "function approve(address spender, uint256 amount) external returns (bool)",
  "function allowance(address owner, address spender) external view returns (uint256)",
  "function balanceOf(address account) external view returns (uint256)",
]);

const chain = env.CHAIN_ID === BASE_MAINNET ? base : baseSepolia;

/** The configured RPC, then that chain's public RPCs only: mainnet never falls back to testnet (A2). */
export const RPC_URLS = rpcUrlsFor(env.CHAIN_ID, env.RPC_URL);

export const publicClient = createPublicClient({
  chain,
  transport: fallback(RPC_URLS.map((url) => http(url))),
});

let networkCheck: Promise<void> | undefined;

/**
 * Checks once per process that every RPC is on CHAIN_ID, before the server or the worker starts
 * (A2). Logs hosts only, never a URL, which can carry an API key.
 */
export function verifyNetwork(): Promise<void> {
  networkCheck ??= assertRpcChains(RPC_URLS, env.CHAIN_ID, (url) =>
    createPublicClient({ transport: http(url, { retryCount: 1, timeout: 10_000 }) }).getChainId()
  ).then(({ unreachable }) => {
    console.log(
      `⛓️  Chain ${env.CHAIN_ID} via ${RPC_URLS.map(rpcHost).join(", ")}` +
        (unreachable.length ? ` (not answering now: ${unreachable.join(", ")})` : "")
    );
  });
  return networkCheck;
}

export const keeperAccount = env.KEEPER_PRIVATE_KEY
  ? privateKeyToAccount(env.KEEPER_PRIVATE_KEY as Hex)
  : undefined;

export const keeperWalletClient = keeperAccount
  ? createWalletClient({
      account: keeperAccount,
      chain,
      transport: http(env.RPC_URL),
    })
  : undefined;

export interface PreparedTransaction {
  to: Address;
  data: Hex;
  value: string;
  estimatedGas: string;
  estimatedFeeEth: string;
  userEthBalance: string;
  gasShortfallEth: string | null;
}

/**
 * Simulates an on-chain transaction via `eth_call`, estimates gas,
 * and checks the user's ETH balance for network fees (PRD §4.1 U-11).
 */
function decodeContractRevert(err: any): string {
  let hexData: Hex | undefined = undefined;

  if (typeof err?.data === "string" && err.data.startsWith("0x")) {
    hexData = err.data as Hex;
  } else if (typeof err?.cause?.data === "string" && err.cause.data.startsWith("0x")) {
    hexData = err.cause.data as Hex;
  } else if (typeof err?.walk === "function") {
    const found = err.walk((e: any) => typeof e?.data === "string" && e.data.startsWith("0x"));
    if (found?.data) {
      hexData = found.data as Hex;
    }
  }

  if (!hexData && err?.message) {
    const match = err.message.match(/data: "(0x[a-fA-F0-9]+)"/);
    if (match && match[1]) {
      hexData = match[1] as Hex;
    }
  }

  if (hexData) {
    try {
      const decoded = decodeErrorResult({
        abi: INDICO_LEDGER_ABI,
        data: hexData,
      });

      switch (decoded.errorName) {
        case "NotApprovedUser":
          return "Your wallet is not approved on-chain by an administrator yet (NotApprovedUser). Please complete on-chain approval in the Admin Portal.";
        case "TermsNotSigned":
          return "You must sign the platform terms on-chain before registering an asset (TermsNotSigned).";
        case "AssetAlreadyRegistered":
          return "This document fingerprint has already been registered on-chain (AssetAlreadyRegistered).";
        case "ZeroAmount":
          return "Asset declared value cannot be zero (ZeroAmount).";
        case "ZeroDocHash":
          return "Document hash cannot be empty (ZeroDocHash).";
        case "InvalidAssetType":
          return "Invalid asset document type (InvalidAssetType).";
        case "CreditCapExceeded":
          return "Per-account credit limit exceeded (CreditCapExceeded).";
        case "InsufficientAvailableCredit":
          return "Insufficient available credit for this operation (InsufficientAvailableCredit).";
        case "InsufficientLiquidity":
          return "The liquidity pool currently does not have enough USDC to fund this loan (InsufficientLiquidity).";
        default:
          return `Contract error: ${decoded.errorName}`;
      }
    } catch {
      // Non-contract or custom revert
    }
  }

  return "Transaction would revert on-chain";
}

/**
 * Simulates an on-chain transaction via `eth_call`, estimates gas,
 * and checks the user's ETH balance for network fees (PRD §4.1 U-11).
 */
export async function prepareTransaction(params: {
  from: Address;
  to: Address;
  data: Hex;
  value?: bigint;
}): Promise<PreparedTransaction> {
  const { from, to, data, value = 0n } = params;

  // 1. Simulate call to catch any on-chain reverts before wallet prompt
  try {
    await publicClient.call({
      account: from,
      to,
      data,
      value,
    });
  } catch (err: any) {
    throw new Error(decodeContractRevert(err));
  }

  // 2. Estimate gas and fetch current gas price
  const [estimatedGas, gasPrice, userBalance] = await Promise.all([
    publicClient.estimateGas({
      account: from,
      to,
      data,
      value,
    }).catch(() => 200_000n), // safe fallback gas limit
    publicClient.getGasPrice(),
    publicClient.getBalance({ address: from }),
  ]);

  // Buffer gas estimate by 20%
  const gasLimit = (estimatedGas * 120n) / 100n;
  const totalCostWei = gasLimit * gasPrice + value;

  const shortfallWei = userBalance < totalCostWei ? totalCostWei - userBalance : 0n;

  return {
    to,
    data,
    value: value.toString(),
    estimatedGas: gasLimit.toString(),
    estimatedFeeEth: formatEther(gasLimit * gasPrice),
    userEthBalance: formatEther(userBalance),
    gasShortfallEth: shortfallWei > 0n ? formatEther(shortfallWei) : null,
  };
}

export interface GasShortfallResult {
  estimatedGasUnits: string;
  gasCostEth: string;
  gasCostUsd: string;
  userEthBalance: string;
  ethShortfall: string;
  ethShortfallUnits: string;
  canAfford: boolean;
}

/**
 * Simulates transaction execution via eth_call to detect reverts before broadcasting.
 */
export async function simulatePreparedTransaction(params: {
  to: Address;
  data: Hex;
  from?: Address;
  value?: bigint;
}): Promise<void> {
  const { to, data, from, value = 0n } = params;
  try {
    await publicClient.call({
      account: from,
      to,
      data,
      value,
    });
  } catch (err: any) {
    throw new Error(decodeContractRevert(err));
  }
}

/**
 * Calculates gas fees and checks whether the user has sufficient Base ETH balance.
 */
export async function calculateGasShortfall(
  from: Address,
  tx: { to: Address; data: Hex; value?: bigint }
): Promise<GasShortfallResult> {
  const { to, data, value = 0n } = tx;
  const [estimatedGas, gasPrice, userBalance] = await Promise.all([
    publicClient
      .estimateGas({
        account: from,
        to,
        data,
        value,
      })
      .catch(() => 100_000n),
    publicClient.getGasPrice().catch(() => 1_000_000_000n),
    publicClient.getBalance({ address: from }).catch(() => 0n),
  ]);

  const gasLimit = (estimatedGas * 120n) / 100n;
  const totalCostWei = gasLimit * gasPrice + value;
  const shortfallWei = userBalance < totalCostWei ? totalCostWei - userBalance : 0n;

  const ethCostFloat = Number(formatEther(totalCostWei));
  const gasCostUsd = (ethCostFloat * 2500).toFixed(4);

  return {
    estimatedGasUnits: gasLimit.toString(),
    gasCostEth: formatEther(totalCostWei),
    gasCostUsd: `$${gasCostUsd}`,
    userEthBalance: formatEther(userBalance),
    ethShortfall: formatEther(shortfallWei),
    ethShortfallUnits: shortfallWei.toString(),
    canAfford: shortfallWei === 0n,
  };
}

