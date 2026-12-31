import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { network } from "hardhat";
import { assemble, attest, configFromEnv, indicatorId, verifyPresentation } from "./lib/attestor.js";

const connection = await network.create();
const { ethers } = connection;
const chainId = Number((await ethers.provider.getNetwork()).chainId);

const saved = JSON.parse(readFileSync(`deployments/${connection.networkName}.json`, "utf8"));
const ledger = await ethers.getContractAt("BatchLedger", saved.contracts.ledger);
const token = await ethers.getContractAt("MaterialBatchToken", saved.contracts.token);
const environment = await ethers.getContractAt("EnvironmentalRegistry", saved.contracts.environment);
const orchestrator = await ethers.getContractAt("SupplyChainOrchestrator", saved.contracts.orchestrator);
const webProof = await ethers.getContractAt("WebProofVerifier", saved.contracts.webProof);

const signers = await ethers.getSigners();
if (signers.length < 13) throw new Error(`Need 13 accounts, got ${signers.length}. Run scripts/setup-zktls-sepolia.ts first`);
const [, miner, manufacturer, certifierA, certifierB, , transporter, , , warehouse, attestor1, attestor2] = signers;

const buildingId = Number(process.env.BUILDING ?? "1");
const pieceAmount = BigInt(process.env.AMOUNT ?? "25");
const HASH = ethers.id("some document");
const GWP = indicatorId("GWP_TOTAL");
const WATER = indicatorId("WATER_USE");

const cfg = configFromEnv();
const facts = await verifyPresentation(cfg);
const age = Math.floor(Date.now() / 1000) - facts.sessionTime;
console.log(`Presentation is valid: ${facts.serverName}, declaration ${facts.declarationId}`);
console.log(`     GWP_TOTAL=${facts.gwpTotal}, WATER_USE=${facts.waterUse}, the TLS session is ${Math.round(age / 60)} min old`);
if (age > 20 * 3600) {
  throw new Error("The presentation is older than 20 hours. Make a fresh one: the signed statement is valid for 24 hours only");
}

const rows: Array<{ step: string; gasUsed: bigint; fee: bigint; hash: string }> = [];
mkdirSync("deployments", { recursive: true });
const out = `deployments/live-run-${connection.networkName}-zktls-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
const meta: Record<string, unknown> = {};
function saveRun() {
  writeFileSync(
    out,
    JSON.stringify(
      { network: connection.networkName, chainId, ...meta,
        steps: rows.map((r) => ({ step: r.step, gasUsed: r.gasUsed, fee: ethers.formatEther(r.fee), tx: r.hash })) },
      (_key, value) => (typeof value === "bigint" ? value.toString() : value),
      2,
    ),
  );
}
async function step(name: string, transaction: Promise<any>) {
  const receipt = await (await transaction).wait();
  rows.push({ step: name, gasUsed: receipt.gasUsed, fee: receipt.fee, hash: receipt.hash });
  saveRun();
  console.log(`  ok  ${name}`);
  return receipt;
}
function eventArg(receipt: any, contract: any, eventName: string, argName: string): bigint {
  for (const log of receipt.logs) {
    try {
      const parsed = contract.interface.parseLog(log);
      if (parsed && parsed.name === eventName) return BigInt(parsed.args[argName]);
    } catch {
      // a log of another contract
    }
  }
  throw new Error(`Event ${eventName} not found in transaction ${receipt.hash}`);
}

console.log("\n2. Raw material, batch, votes, stock");
const rawReceipt = await step("recordRawMaterial", orchestrator.connect(miner).recordRawMaterial(HASH));
const rawMaterialId = eventArg(rawReceipt, ledger, "RawMaterialRecorded", "rawMaterialId");
const batchReceipt = await step("proposeBatch (100 units)", orchestrator.connect(manufacturer).proposeBatch(rawMaterialId, 100, HASH));
const batchId = Number(eventArg(batchReceipt, ledger, "BatchProposed", "batchId"));
console.log(`     raw material ${rawMaterialId}, batch ${batchId}`);

const now = (await ethers.provider.getBlock("latest"))!.timestamp;
const validUntil = now + 3 * 365 * 24 * 3600;
await step("approveBatch, certifier A says 100", orchestrator.connect(certifierA).approveBatch(batchId, 100, validUntil, HASH));
await step("approveBatch, certifier B says 100 (decides, token minted)", orchestrator.connect(certifierB).approveBatch(batchId, 100, validUntil, HASH));

const mainTokenId = (await ledger.batches(batchId)).mainTokenId;
const held = await token["balanceOf(uint256)"](mainTokenId);
const stockUntil = (await ethers.provider.getBlock("latest"))!.timestamp + 7 * 24 * 3600;
await step(`attestStock (warehouse confirms ${held} units)`, orchestrator.connect(warehouse).attestStock(batchId, held, stockUntil, ethers.id("stock count sheet")));

console.log("\n3. Two attestors sign the statement from the web page");
const chain = { chainId, verifyingContract: saved.contracts.webProof };
const results = [await attest(cfg, attestor1, batchId, chain), await attest(cfg, attestor2, batchId, chain)];
const { proof, signatures } = assemble(results);
const sent = await step("recordAttestedEnvironmentalData (2 attestors)", orchestrator.connect(manufacturer).recordAttestedEnvironmentalData(proof, signatures));
console.log(`     gas used: ${sent.gasUsed}`);

const gwp = await environment.measurements(batchId, GWP);
const water = await environment.measurements(batchId, WATER);
if (!(gwp.recorded && gwp.value === facts.gwpTotal && water.recorded && water.value === facts.waterUse)) {
  throw new Error("The values on the chain differ from the values of the web page");
}
console.log(`     on-chain GWP_TOTAL=${gwp.value}, WATER_USE=${water.value}: equal to the web page`);
console.log(`     the statement is marked as used: ${await webProof.used(results[0].digest)}`);

console.log("\n4. A piece is dispatched");
const dispatched = await step(`dispatchPiece ${pieceAmount}`, orchestrator.connect(manufacturer).dispatchPiece(batchId, pieceAmount, transporter.address, buildingId));
const pieceId = eventArg(dispatched, ledger, "PieceDispatched", "pieceId");
console.log(`     piece ${pieceId}`);

meta.batchId = batchId;
meta.buildingId = buildingId;
meta.pieces = { attested: pieceId };
saveRun();
console.log(`\nSaved to ${out}`);
console.log(`The passport page of the piece: /piece/${connection.networkName}/${saved.contracts.token}/${pieceId}`);