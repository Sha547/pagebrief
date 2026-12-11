import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import ipaddr from "ipaddr.js";
import { AppError } from "./errors";

const blocked = () =>
  new AppError(
    400,
    "BLOCKED_URL",
    "Please use a public webpage URL. Internal addresses and nonstandard ports are not supported.",
  );
export function normalizeUrl(input: unknown): URL {
  if (typeof input !== "string" || !input.trim() || input.length > 2048) {
    throw new AppError(
      400,
      "INVALID_URL",
      "Enter a valid webpage URL, such as https://example.com/article.",
    );
  }
  let url: URL;
  try {
    url = new URL(
      /^[a-z][a-z\d+.-]*:/i.test(input.trim())
        ? input.trim()
        : `https://${input.trim()}`,
    );
  } catch {
    throw new AppError(
      400,
      "INVALID_URL",
      "That URL doesn’t look right. Check it and try again.",
    );
  }
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.port
  )
    throw blocked();
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !host ||
    host.endsWith(".") ||
    (!isIP(host) &&
      (!host.includes(".") ||
        /(?:^|\.)(localhost|local|internal|lan|home|test|invalid|onion|arpa)$/.test(
          host,
        )))
  )
    throw blocked();
  if (isIP(host) && !isPublicAddress(host)) throw blocked();
  url.hash = "";
  return url;
}
export function isPublicAddress(address: string): boolean {
  try {
    const parsed = ipaddr.parse(address);
    // IPv4-mapped IPv6, transition networks, multicast and all special ranges fail closed.
    return (
      parsed.range() === "unicast" &&
      (parsed.kind() === "ipv4" || parsed.match(ipaddr.parse("2000::"), 3))
    );
  } catch {
    return false;
  }
}
export type Resolver = (
  host: string,
) => Promise<{ address: string; family: number }[]>;
const systemResolve: Resolver = (host) =>
  lookup(host, { all: true, verbatim: true });
export async function resolvePublicAddress(
  url: URL,
  signal: AbortSignal,
  resolver: Resolver = systemResolve,
) {
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host)) {
    if (!isPublicAddress(host)) throw blocked();
    return { address: host, family: isIP(host) };
  }
  let addresses: Awaited<ReturnType<Resolver>>;
  try {
    signal.throwIfAborted();
    addresses = await new Promise<Awaited<ReturnType<Resolver>>>(
      (resolve, reject) => {
        const abort = () => reject(signal.reason);
        signal.addEventListener("abort", abort, { once: true });
        resolver(host)
          .then(resolve, reject)
          .finally(() => signal.removeEventListener("abort", abort));
      },
    );
  } catch {
    throw new AppError(
      signal.aborted ? 504 : 422,
      "DNS_FAILED",
      signal.aborted
        ? "The website took too long to respond."
        : "We couldn’t find that website. Check the URL and try again.",
    );
  }
  if (
    !addresses.length ||
    addresses.some(({ address }) => !isPublicAddress(address))
  )
    throw blocked();
  return addresses[0];
}
