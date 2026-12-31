// Temporary diagnostic: why does disputeDelivery of piece 3 revert on Sepolia? Nothing is sent to the chain.
import { readFileSync } from "node:fs";
import { network } from "hardhat";

const PIECE_ID = 3n;

const connection = await network.create();
const { ethers } = connection;
const saved = JSON.parse(readFileSync(`deployments/${connection.networkName}.json`, "utf8"));
const orchestrator = await ethers.getContractAt("SupplyChainOrchestrator", saved.contracts.orchestrator);
const ledger = await ethers.getContractAt("BatchLedger", saved.contracts.ledger);
const signers = await ethers.getSigners();
const builder = signers[7];

const block = await ethers.provider.getBlock("latest");
const piece = await ledger.pieces(PIECE_ID);
console.log(`Latest block time: ${block!.timestamp}`);
console.log(`Piece ${PIECE_ID}: transporter ${piece[0]}, batch ${piece[1]}, building ${piece[2]}, state ${piece[3]}, deliveredAt ${piece[4]}`);
console.log(`Builder: ${builder.address}`);

try {
  await orchestrator.connect(builder).disputeDelivery.staticCall(PIECE_ID, ethers.id("diag"));
  console.log("The dry run SUCCEEDED: the call itself is fine now.");
} catch (error: any) {
  console.log("The dry run FAILED.");
  console.log("short message:", error.shortMessage);
  console.log("revert name:", error.revert?.name, error.revert?.args);
  console.log("raw data:", error.data);
  if (error.data && error.data !== "0x") {
    for (const [label, contract] of [["orchestrator", orchestrator], ["ledger", ledger]] as const) {
      const parsed = contract.interface.parseError(error.data);
      if (parsed) console.log(`decoded by ${label}:`, parsed.name, parsed.args);
    }
  }
}