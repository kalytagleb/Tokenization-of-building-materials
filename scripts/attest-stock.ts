import { readFileSync } from "node:fs";
import { network } from "hardhat";

const batchId = Number(process.env.BATCH);
const quantity = BigInt(process.env.QUANTITY ?? "0");
const days = Number(process.env.DAYS ?? "7");
if (!Number.isInteger(batchId) || batchId < 1) throw new Error("Set BATCH to the id of the batch, for example BATCH=1");
if (quantity <= 0n) throw new Error("Set QUANTITY to the number of units that you counted, for example QUANTITY=90");
if (!Number.isInteger(days) || days < 1 || days > 30) throw new Error("DAYS must be a whole number from 1 to 30");

const connection = await network.create();
const { ethers } = connection;

const saved = JSON.parse(readFileSync(`deployments/${connection.networkName}.json`, "utf8"));
const registry = await ethers.getContractAt("ActorRegistry", saved.contracts.registry);
const ledger = await ethers.getContractAt("BatchLedger", saved.contracts.ledger);
const token = await ethers.getContractAt("MaterialBatchToken", saved.contracts.token);
const orchestrator = await ethers.getContractAt("SupplyChainOrchestrator", saved.contracts.orchestrator);

const roleHash = ethers.id("WAREHOUSE_ROLE");
let warehouse: any = null;
for (const signer of await ethers.getSigners()) {
  if (await registry.hasRole(roleHash, signer.address)) {
    warehouse = signer;
    break;
  }
}
if (!warehouse) {
  throw new Error("None of the configured accounts has WAREHOUSE_ROLE. Give it with: ROLE=WAREHOUSE_ROLE ACCOUNT=0x... scripts/grant-role.ts");
}

const batch = await ledger.batches(batchId);
const held = await token["balanceOf(uint256)"](batch.mainTokenId);
console.log(`Network: ${connection.networkName}`);
console.log(`Warehouse: ${warehouse.address}`);
console.log(`Batch ${batchId}: the main token holds ${held} units, you confirm ${quantity} units for ${days} days`);
if (quantity > held) throw new Error(`You cannot confirm more than the main token holds (${held} units)`);

const validUntil = (await ethers.provider.getBlock("latest"))!.timestamp + days * 24 * 3600;
const evidenceHash = ethers.id(process.env.EVIDENCE ?? "stock count");

const receipt = await (await orchestrator.connect(warehouse).attestStock(batchId, quantity, validUntil, evidenceHash)).wait();
console.log(`Confirmed. Transaction: ${receipt.hash}`);
console.log(`Free stock for dispatching now: ${await ledger.availableStock(batchId)} units`);