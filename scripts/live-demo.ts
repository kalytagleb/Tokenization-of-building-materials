import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { network } from "hardhat";
import { deploySystem, roleId } from "./lib/deploySystem.js";

const connection = await network.create();
const { ethers } = connection;
const chainId = Number((await ethers.provider.getNetwork()).chainId);
const isLocal = chainId === 31337; 

const signers = await ethers.getSigners();
if (signers.length < 9) {
  throw new Error(`Need 9 accounts (admin + 8 companies), got ${signers.length}. See hardhat.config.ts`);
}
const [admin, miner, manufacturer, certifierA, certifierB, certifierC, transporter, builder, verifier] = signers;
const warehouse = signers[9] ?? verifier;

const HASH = ethers.id("some document"); 
const GWP = ethers.id("GWP_TOTAL"); 
const WATER = ethers.id("WATER_USE");

let registry: any, token: any, ledger: any, buildings: any, environment: any, orchestrator: any;

if (isLocal) {
  const system = await deploySystem(ethers, admin, { baseURI: "", requiredVotes: 2, acceptanceWindow: 3600 });
  ({ registry, token, ledger, buildings, environment, orchestrator } = system);
  const roles: Array<[string, any]> = [
    ["MINER_ROLE", miner], ["MANUFACTURER_ROLE", manufacturer], ["CERTIFIER_ROLE", certifierA],
    ["CERTIFIER_ROLE", certifierB], ["CERTIFIER_ROLE", certifierC], ["TRANSPORTER_ROLE", transporter],
    ["BUILDER_ROLE", builder], ["EPD_VERIFIER_ROLE", verifier], ["WAREHOUSE_ROLE", warehouse],
  ];
  for (const [role, account] of roles) await (await registry.grantRole(roleId(ethers, role), account.address)).wait();
} else {
  const file = `deployments/${connection.networkName}.json`;
  if (!existsSync(file)) throw new Error(`${file} not found. Run deploy.ts for this network first.`);
  const saved = JSON.parse(readFileSync(file, "utf8"));
  registry = await ethers.getContractAt("ActorRegistry", saved.contracts.registry);
  token = await ethers.getContractAt("MaterialBatchToken", saved.contracts.token);
  ledger = await ethers.getContractAt("BatchLedger", saved.contracts.ledger);
  buildings = await ethers.getContractAt("BuildingRegistry", saved.contracts.buildings);
  environment = await ethers.getContractAt("EnvironmentalRegistry", saved.contracts.environment);
  orchestrator = await ethers.getContractAt("SupplyChainOrchestrator", saved.contracts.orchestrator);
}

const expected: Array<[string, string, any]> = [
  ["miner", "MINER_ROLE", miner], ["manufacturer", "MANUFACTURER_ROLE", manufacturer],
  ["certifier A", "CERTIFIER_ROLE", certifierA], ["certifier B", "CERTIFIER_ROLE", certifierB],
  ["certifier C", "CERTIFIER_ROLE", certifierC], ["transporter", "TRANSPORTER_ROLE", transporter],
  ["builder", "BUILDER_ROLE", builder], ["verifier", "EPD_VERIFIER_ROLE", verifier],
  ["warehouse", "WAREHOUSE_ROLE", warehouse],
];
for (const [label, role, account] of expected) {
  if (!(await registry.hasRole(roleId(ethers, role), account.address))) {
    throw new Error(`${label} (${account.address}) has no ${role}. Run scripts/check-signers.ts`);
  }
  if ((await ethers.provider.getBalance(account.address)) === 0n) {
    throw new Error(`${label} (${account.address}) has no ETH. Run scripts/fund.ts`);
  }
}
const WINDOW = Number(await ledger.acceptanceWindow());
console.log(`Network: ${connection.networkName} (chain id ${chainId}), acceptance window: ${WINDOW} s\n`);

const explorer = chainId === 11155111 ? "https://sepolia.etherscan.io/tx/" : "";
const rows: Array<{ step: string; gasUsed: bigint; fee: bigint; hash: string }> = [];

mkdirSync("deployments", { recursive: true });
const out = `deployments/live-run-${connection.networkName}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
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
    }
  }
  throw new Error(`Event ${eventName} not found in transaction ${receipt.hash}`);
}

async function latestTime(): Promise<number> {
  return (await ethers.provider.getBlock("latest"))!.timestamp;
}

async function waitUntilAfter(deadline: number) {
  if (isLocal) {
    await ethers.provider.send("evm_increaseTime", [Math.max(deadline - (await latestTime()) + 1, 1)]);
    await ethers.provider.send("evm_mine", []);
    return;
  }
  let left = deadline - (await latestTime());
  while (left >= 0) {
    console.log(`  ... waiting for the acceptance window to close: about ${Math.ceil(left / 60)} min left`);
    await new Promise((resolve) => setTimeout(resolve, Math.min(left + 15, 60) * 1000));
    left = deadline - (await latestTime());
  }
}

console.log("1. Catalog of indicators");
for (const [name, unit, id] of [["GWP_TOTAL", "gCO2e", GWP], ["WATER_USE", "l", WATER]] as const) {
  if ((await environment.unitOf(id)) === ethers.ZeroHash) {
    await step(`defineIndicator ${name}`, orchestrator.connect(admin).defineIndicator(name, ethers.encodeBytes32String(unit)));
  } else {
    console.log(`  skip ${name} (already defined)`); 
  }
}

console.log("2. Raw material, building, batch");
const rawReceipt = await step("recordRawMaterial", orchestrator.connect(miner).recordRawMaterial(HASH));
const rawMaterialId = eventArg(rawReceipt, ledger, "RawMaterialRecorded", "rawMaterialId");
const buildingReceipt = await step("registerBuilding", orchestrator.connect(builder).registerBuilding(HASH));
const buildingId = eventArg(buildingReceipt, buildings, "BuildingRegistered", "buildingId");
const batchReceipt = await step("proposeBatch (100 units)", orchestrator.connect(manufacturer).proposeBatch(rawMaterialId, 100, HASH));
const batchId = eventArg(batchReceipt, ledger, "BatchProposed", "batchId");
console.log(`     raw material ${rawMaterialId}, building ${buildingId}, batch ${batchId}`);

console.log("3. Voting of certifiers (2 of 3)");
const validUntil = (await latestTime()) + 365 * 24 * 3600;
await step("approveBatch, certifier A says 95", orchestrator.connect(certifierA).approveBatch(batchId, 95, validUntil, HASH));
await step("rejectBatch,  certifier B says no", orchestrator.connect(certifierB).rejectBatch(batchId, HASH));
await step("approveBatch, certifier C says 90 (decides, token minted)", orchestrator.connect(certifierC).approveBatch(batchId, 90, validUntil, HASH));
const mainTokenId = (await ledger.batches(batchId)).mainTokenId;
console.log(`     token ${mainTokenId} holds ${await token["balanceOf(uint256)"](mainTokenId)} units (the smallest named amount)`);

console.log("4. Environmental declaration");

console.log("4b. The warehouse counts the stock and confirms it (proof of physical inventory)");
const stockUntil = (await latestTime()) + 7 * 24 * 3600;
const stockQuantity = await token["balanceOf(uint256)"](mainTokenId);
await step(
  `attestStock (warehouse confirms ${stockQuantity} units)`,
  orchestrator.connect(warehouse).attestStock(batchId, stockQuantity, stockUntil, ethers.id("stock count sheet")),
);
console.log(`     free stock: ${await ledger.availableStock(batchId)} units`);

await step("recordEnvironmentalData (2 indicators)", orchestrator.connect(verifier).recordEnvironmentalData(batchId, [GWP, WATER], [120000n, 300n], validUntil, HASH));

console.log("5. Three pieces are sent (40 + 30 + 20 units)");
const pieces: bigint[] = [];
for (const amount of [40, 30, 20]) {
  const receipt = await step(`dispatchPiece ${amount}`, orchestrator.connect(manufacturer).dispatchPiece(batchId, amount, transporter.address, buildingId));
  pieces.push(eventArg(receipt, ledger, "PieceDispatched", "pieceId"));
}
const [pieceOk, pieceDisputed, pieceSilent] = pieces;
console.log(`     pieces ${pieceOk}, ${pieceDisputed}, ${pieceSilent}`);

console.log("6. Piece C is delivered, and then nobody reacts to it");
await step("confirmDelivery (silent piece)", orchestrator.connect(transporter).confirmDelivery(pieceSilent, HASH));
const silentDeadline = (await ledger.pieces(pieceSilent)).deliveredAt + BigInt(WINDOW);

console.log("7. Piece A: delivered, accepted, installed");
await step("confirmDelivery (piece A)", orchestrator.connect(transporter).confirmDelivery(pieceOk, HASH));
await step("acceptDelivery (piece A)", orchestrator.connect(builder).acceptDelivery(pieceOk, HASH));
await step("installPiece (piece A)", orchestrator.connect(builder).installPiece(pieceOk, HASH));

console.log("8. Piece B: delivered, disputed, returned by the judge");
await step("confirmDelivery (piece B)", orchestrator.connect(transporter).confirmDelivery(pieceDisputed, HASH));
await step("disputeDelivery (piece B)", orchestrator.connect(builder).disputeDelivery(pieceDisputed, HASH));
await step("resolveDispute: return (piece B)", orchestrator.connect(admin).resolveDispute(pieceDisputed, false, HASH));

console.log("9. Piece C: the window closes, accepted by timeout, installed");
await waitUntilAfter(Number(silentDeadline));
await step("acceptByTimeout (piece C)", orchestrator.connect(manufacturer).acceptByTimeout(pieceSilent));
await step("installPiece (piece C)", orchestrator.connect(builder).installPiece(pieceSilent, HASH));

console.log("\n=== PASSPORT of the building ===");
const installed: Array<[bigint, bigint]> = [[pieceOk, 40n], [pieceSilent, 20n]];
const gwpPerUnit = (await environment.measurements(batchId, GWP)).value as bigint;
let totalUnits = 0n;
for (const [pieceId, units] of installed) {
  totalUnits += units;
  const owner = (await token.ownerOf(pieceId)) === builder.address ? "builder" : "?";
  console.log(`piece ${pieceId}: ${units} units, locked=${await token.locked(pieceId)}, owner=${owner}`);
}
console.log(`installed material: ${totalUnits} units`);
console.log(`carbon footprint:   ${totalUnits} x ${gwpPerUnit} = ${totalUnits * gwpPerUnit} gCO2e`);
console.log(`piece ${pieceDisputed} was returned: it stays with the manufacturer (${(await token.ownerOf(pieceDisputed)) === manufacturer.address})`);

console.log("\n=== GAS and FEE per step ===");
let totalGas = 0n, totalFee = 0n;
for (const row of rows) {
  totalGas += row.gasUsed; totalFee += row.fee;
  console.log(`${row.gasUsed.toString().padStart(9)}  ${ethers.formatEther(row.fee).padStart(22)} ETH  ${row.step}`);
  if (explorer) console.log(`${"".padStart(9)}  ${explorer}${row.hash}`);
}
console.log(`${totalGas.toString().padStart(9)}  ${ethers.formatEther(totalFee).padStart(22)} ETH  TOTAL (${rows.length} transactions)`);

meta.batchId = batchId;
meta.buildingId = buildingId;
meta.pieces = { ok: pieceOk, disputed: pieceDisputed, silent: pieceSilent };
saveRun();
console.log(`\nSaved to ${out}`);