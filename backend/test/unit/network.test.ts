import { describe, it, expect } from "vitest";
import { assertRpcChains, rpcHost, rpcUrlsFor } from "../../src/lib/network.js";

/**
 * RPC list and the startup chain check (mainnet-launch A2):
 * | Case                                   | Outcome                                  |
 * |----------------------------------------|------------------------------------------|
 * | chain 8453                             | configured RPC, then Base mainnet public |
 * | chain 84532                            | configured RPC, then Sepolia public      |
 * | configured RPC equals a public one     | listed once                              |
 * | other chain                            | refused                                  |
 * | every RPC answers the expected chain   | starts                                   |
 * | any RPC answers another chain          | refused, host named, URL never shown     |
 * | some RPCs do not answer                | starts, those hosts reported             |
 * | no RPC answers                         | refused                                  |
 */
describe("rpcUrlsFor", () => {
  it("mainnet lists no Sepolia RPC", () => {
    const urls = rpcUrlsFor(8453, "https://base-mainnet.g.alchemy.com/v2/key");
    expect(urls).toEqual([
      "https://base-mainnet.g.alchemy.com/v2/key",
      "https://mainnet.base.org",
      "https://base-rpc.publicnode.com",
    ]);
    expect(urls.join(" ")).not.toMatch(/sepolia/i);
  });

  it("Sepolia lists only Sepolia public RPCs after the configured one", () => {
    expect(rpcUrlsFor(84532, "https://x.example")).toEqual([
      "https://x.example",
      "https://sepolia.base.org",
      "https://base-sepolia-rpc.publicnode.com",
    ]);
  });

  it("a configured public RPC is not listed twice", () => {
    expect(rpcUrlsFor(84532, "https://sepolia.base.org")).toEqual([
      "https://sepolia.base.org",
      "https://base-sepolia-rpc.publicnode.com",
    ]);
  });

  it("any other chain is refused", () => {
    expect(() => rpcUrlsFor(1, "https://x.example")).toThrow("Unsupported CHAIN_ID 1");
  });
});

describe("rpcHost", () => {
  it("keeps the host and drops the key in the path", () => {
    expect(rpcHost("https://base-mainnet.g.alchemy.com/v2/secretkey")).toBe("base-mainnet.g.alchemy.com");
  });
  it("never echoes an unparseable value", () => {
    expect(rpcHost("not a url secret")).toBe("(invalid URL)");
  });
});

describe("assertRpcChains", () => {
  const urls = ["https://a.example/v2/secret", "https://b.example", "https://c.example"];
  const answers = (map: Record<string, number | Error>) => async (url: string) => {
    const a = map[url];
    if (a instanceof Error || a === undefined) throw a ?? new Error("down");
    return a;
  };

  it("passes when every RPC is on the expected chain", async () => {
    const all = Object.fromEntries(urls.map((u) => [u, 8453]));
    await expect(assertRpcChains(urls, 8453, answers(all))).resolves.toEqual({ unreachable: [] });
  });

  it("stops when any RPC is on another chain, naming the host but not the URL", async () => {
    const error = await assertRpcChains(
      urls,
      8453,
      answers({ [urls[0]!]: 84532, [urls[1]!]: 8453, [urls[2]!]: 8453 })
    ).catch((e) => e);
    expect(error.message).toContain("a.example is on chain 84532, but CHAIN_ID is 8453");
    expect(error.message).not.toContain("secret");
  });

  it("starts with some RPCs down and reports them", async () => {
    await expect(
      assertRpcChains(urls, 8453, answers({ [urls[0]!]: 8453, [urls[1]!]: new Error("x") }))
    ).resolves.toEqual({ unreachable: ["b.example", "c.example"] });
  });

  it("a wrong chain stops startup even when another RPC is down", async () => {
    await expect(
      assertRpcChains(urls, 8453, answers({ [urls[0]!]: new Error("x"), [urls[1]!]: 1 }))
    ).rejects.toThrow("b.example is on chain 1");
  });

  it("stops when no RPC answers", async () => {
    await expect(assertRpcChains(urls, 8453, answers({}))).rejects.toThrow("No RPC answered");
  });
});
