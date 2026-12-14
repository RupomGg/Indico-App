/**
 * Which network the backend talks to, kept apart from `env` so it can be tested on its own
 * (mainnet-launch A2). Mainnet and testnet values are never mixed.
 */
export const BASE_MAINNET = 8453;
export const BASE_SEPOLIA = 84532;
export const SUPPORTED_CHAINS = [BASE_MAINNET, BASE_SEPOLIA] as const;

/** Circle's native USDC per chain (checked on Circle's page, 2026-10-09). */
export const CIRCLE_USDC: Record<number, string> = {
  [BASE_MAINNET]: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
  [BASE_SEPOLIA]: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
};

/** Public RPCs used only if the configured one fails, per chain. */
const PUBLIC_RPCS: Record<number, string[]> = {
  [BASE_MAINNET]: ["https://mainnet.base.org", "https://base-rpc.publicnode.com"],
  [BASE_SEPOLIA]: ["https://sepolia.base.org", "https://base-sepolia-rpc.publicnode.com"],
};

/** The configured RPC first, then that chain's public ones, without repeats. */
export function rpcUrlsFor(chainId: number, rpcUrl: string): string[] {
  const fallbacks = PUBLIC_RPCS[chainId];
  if (!fallbacks) throw new Error(`Unsupported CHAIN_ID ${chainId}`);
  return [...new Set([rpcUrl, ...fallbacks])];
}

/** The host only: an RPC URL often carries an API key in its path, which must never be logged. */
export function rpcHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "(invalid URL)";
  }
}

/**
 * Asks every RPC for its chain id. Any answer other than `expected` stops startup, since the
 * backend would otherwise read one network and hand users calldata for another. An RPC that does
 * not answer is only reported; at least one must answer.
 */
export async function assertRpcChains(
  urls: string[],
  expected: number,
  getChainId: (url: string) => Promise<number>
): Promise<{ unreachable: string[] }> {
  const answers = await Promise.allSettled(urls.map((u) => getChainId(u)));
  const unreachable: string[] = [];
  answers.forEach((answer, i) => {
    const host = rpcHost(urls[i]!);
    if (answer.status === "rejected") {
      unreachable.push(host);
    } else if (answer.value !== expected) {
      throw new Error(
        `RPC ${host} is on chain ${answer.value}, but CHAIN_ID is ${expected}. Refusing to start.`
      );
    }
  });
  if (unreachable.length === urls.length) {
    throw new Error(`No RPC answered (${unreachable.join(", ")}). Refusing to start.`);
  }
  return { unreachable };
}
