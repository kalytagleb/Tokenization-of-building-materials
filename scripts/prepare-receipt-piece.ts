import { readFileSync } from "node:fs";
import { network } from "hardhat";

const returnedId = BigInt(process.env.RETURNED ?? "3");
const amount = BigInt(process.env.AMOUNT ?? "20");

const connection = await network.create();
const { ethers } = connection;
const saved = JSON.parse(readFileSync(`deployments/${connection.networkName}.json`, "utf8"));
const ledger = await ethers.getContractAt("BatchLedger", saved.contracts.ledger);
const token = await ethers.getContractAt("MaterialBatchToken", saved.contracts.token);
const buildings = await ethers.getContractAt("BuildingRegistry", saved.contracts.buildings);
const orchestrator = await ethers.getContractAt("SupplyChainOrchestrator", saved.contracts.orchestrator);

const signers = await ethers.getSigners();
const manufacturer = signers[2];
const transporter = signers[6];
const builder = signers[7];
const verifier = signers[8];
const warehouse = signers[9] ?? verifier; 

const [, batchId, buildingId, state] = await ledger.pieces(returnedId);
console.log(`Piece ${returnedId}: batch ${batchId}, building ${buildingId}, state ${state} (6 = returned, 7 = reclaimed)`);

if (state === 6n) {
  await (await orchestrator.connect(manufacturer).reclaimReturned(returnedId)).wait();
  console.log("1. The returned piece is back in the batch (reclaimReturned)");
} else if (state === 7n) {
  console.log("1. The piece is already reclaimed, skipping");
} else {
  throw new Error(`The piece ${returnedId} is neither returned nor reclaimed (state ${state})`);
}

const batch = await ledger.batches(batchId);
const held = await token["balanceOf(uint256)"](batch.mainTokenId);
console.log(`   the main token holds ${held} units`);
if (held < amount) throw new Error(`The main token holds only ${held} units, but AMOUNT is ${amount}`);

const stockUntil = (await ethers.provider.getBlock("latest"))!.timestamp + 7 * 24 * 3600;
await (await orchestrator.connect(warehouse).attestStock(batchId, held, stockUntil, ethers.id("stock count after the return"))).wait();
console.log(`2. The warehouse confirmed ${held} units`);

const receipt = await (await orchestrator.connect(manufacturer).dispatchPiece(batchId, amount, transporter.address, buildingId)).wait();
let pieceId: bigint | null = null;
for (const log of receipt.logs) {
  try {
    const parsed = ledger.interface.parseLog(log);
    if (parsed?.name === "PieceDispatched") pieceId = BigInt(parsed.args.pieceId);
  } catch {
    // a log of another contract
  }
}
if (pieceId === null) throw new Error("PieceDispatched was not found in the transaction");
console.log(`3. A new piece ${pieceId} (${amount} units) is on the road`);

console.log("\nThe receipt page (add it to the address of your site):");
console.log(`  /receipt/${connection.networkName}/${saved.contracts.token}/${pieceId}`);
console.log(`The receiver (the builder, the owner of building ${buildingId}): ${await buildings.ownerOf(buildingId)}`);
console.log(`The transporter: ${transporter.address}`);