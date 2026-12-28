import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import {
  TypedDataEncoder,
  id,
  keccak256,
  toUtf8Bytes,
  type Signer,
} from "ethers";

const execFileAsync = promisify(execFile);

export interface AttestorConfig {
  tlsnDir: string;
  trustedNotaryKeys: string[];
  allowedServers: string[];
  maxSessionAgeSec: number;
}

const DEFAULT_NOTARY_KEY = "031b84c5567b126440995d3ed5aaba0565d71e1834604819ff9c17f5e9d5dd078f";

export function configFromEnv(): AttestorConfig {
  const home = process.env.HOME ?? ".";
  return {
    tlsnDir: process.env.TLSN_DIR ?? join(home, "tools/tlsn"),
    trustedNotaryKeys: (process.env.TRUSTED_NOTARY_KEYS ?? DEFAULT_NOTARY_KEY)
      .split(",")
      .map((k) => k.trim().toLowerCase()),
    allowedServers: ["test-server.io"],
    maxSessionAgeSec: Number(process.env.MAX_AGE_SEC ?? 24 * 3600),
  };
}

export const SIGNATURE_WINDOW_SEC = 24 * 3600;

export const PROOF_TYPES = {
  EnvironmentalProof: [
    {name: "batchId", type: "uint32"},
    {name: "indicatorIds", type: "bytes32[]"},
    {name: "values", type: "uint128[]"},
    {name: "validUntil", type: "uint48"},
    {name: "sourceHash", type: "bytes32"},
    {name: "evidenceHash", type: "bytes32"},
    {name: "issuedAt", type: "uint48"},
    {name: "deadline", type: "uint48"},
  ],
};

export function indicatorId(name: string): string {
  return id(name);
}

interface RawVerifierOutput {
  notaryKeyAlg: string;
  notaryKey: string;
  serverName: string;
  sessionTime: number;
  requestLine: string;
  body: string;
}

export interface VerifiedFacts {
  serverName: string;
  declarationId: string;
  gwpTotal: bigint;
  waterUse: bigint;
  validUntil: number;
  sessionTime: number;
  sourceHash: string;
  evidenceHash: string;
}

function isUint(v: unknown): v is number {
  return typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
}

export async function verifyPresentation(
  cfg: AttestorConfig,
  nowSec: number = Math.floor(Date.now() / 1000),
): Promise<VerifiedFacts> {
  const bin = join(cfg.tlsnDir, "target/release/examples/attestation_verify");
  const file = join(cfg.tlsnDir, "example-json.presentation.tlsn");

  let stdout: string;
  try {
    ({stdout} = await execFileAsync(bin, [], {cwd: cfg.tlsnDir, maxBuffer: 4 * 1024 * 1024}));
  } catch (e) {
    throw new Error(`TLSNotary verification failed: ${(e as Error).message.split("\n")[0]}`);
  }

  const line = stdout.split("\n").find((l) => l.startsWith("ATTEST_JSON "));
  if (!line) throw new Error("verifier printed no ATTEST_JSON line");
  const raw = JSON.parse(line.slice("ATTEST_JSON ".length)) as RawVerifierOutput;

  if (raw.notaryKeyAlg !== "k256") throw new Error(`unexpected notary key type: ${raw.notaryKeyAlg}`);
  if (!cfg.trustedNotaryKeys.includes(raw.notaryKey.toLowerCase())) {
    throw new Error(`notary key is not trusted: ${raw.notaryKey}`);
  }

  if (!cfg.allowedServers.includes(raw.serverName)) {
    throw new Error(`server is not an accepted registry: ${raw.serverName}`);
  }

  const m = /^GET \/epd\/([a-z0-9-]{1,32}) HTTP\/1\.1$/.exec(raw.requestLine);
  if (!m) throw new Error(`unexpected request line: ${raw.requestLine}`);
  const declarationId = m[1];

  if (raw.body.includes("X")) throw new Error("response body is not fully disclosed");

  const body = JSON.parse(raw.body) as {
    declaration?: unknown;
    indicators?: { GWP_TOTAL?: unknown; WATER_USE?: unknown };
    valid_until?: unknown;
  };
  if (body.declaration !== declarationId) throw new Error("declaration in body differs from request");

  const gwp = body.indicators?.GWP_TOTAL;
  const water = body.indicators?.WATER_USE;
  const validUntil = body.valid_until;
  if (!isUint(gwp) || !isUint(water) || !isUint(validUntil)) throw new Error("indicators are not valid integers");
  if (validUntil <= nowSec) throw new Error("declaration has already expired");

  if (raw.sessionTime > nowSec + 60) throw new Error("session time is in the future");
  if (nowSec - raw.sessionTime > cfg.maxSessionAgeSec) throw new Error("TLS session is too old");

  const evidence = await readFile(file);
  return {
    serverName: raw.serverName,
    declarationId,
    gwpTotal: BigInt(gwp),
    waterUse: BigInt(water),
    validUntil,
    sessionTime: raw.sessionTime,
    sourceHash: keccak256(toUtf8Bytes(`https://${raw.serverName}/epd/${declarationId}`)),
    evidenceHash: keccak256(evidence),
  };
}

export interface ChainInfo {
  chainId: number | bigint;
  verifyingContract: string;
}

export function domainOf(chain: ChainInfo) {
  return {
    name: "MaterialPassportWebProof",
    version: "1",
    chainId: chain.chainId,
    verifyingContract: chain.verifyingContract,
  };
}

export function buildProof(f: VerifiedFacts, batchId: number) {
  return {
    batchId,
    indicatorIds: [indicatorId("GWP_TOTAL"), indicatorId("WATER_USE")],
    values: [f.gwpTotal, f.waterUse],
    validUntil: f.validUntil,
    sourceHash: f.sourceHash,
    evidenceHash: f.evidenceHash,
    issuedAt: f.sessionTime,
    deadline: f.sessionTime + SIGNATURE_WINDOW_SEC,
  };
}

export type Proof = ReturnType<typeof buildProof>;

export interface Attestation {
  facts: VerifiedFacts;
  proof: Proof;
  digest: string;
  signer: string;
  signature: string;
}

export async function attest(
  cfg: AttestorConfig,
  signer: Signer,
  batchId: number,
  chain: ChainInfo,
): Promise<Attestation> {
  const facts = await verifyPresentation(cfg);
  const proof = buildProof(facts, batchId);
  const domain = domainOf(chain);
  const digest = TypedDataEncoder.hash(domain, PROOF_TYPES, proof);
  const signature = await signer.signTypedData(domain, PROOF_TYPES, proof);
  return { facts, proof, digest, signer: await signer.getAddress(), signature };
}

export function assemble(results: Attestation[]): { proof: Proof; signatures: string[] } {
  if (results.length === 0) throw new Error("no attestations");
  if (results.some((r) => r.digest !== results[0].digest)) {
    throw new Error("attestors disagree about the statement");
  }
  const sorted = [...results].sort((a, b) =>
    a.signer.toLowerCase() < b.signer.toLowerCase() ? -1 : 1,
  );
  return { proof: results[0].proof, signatures: sorted.map((r) => r.signature) };
}