import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { network } from "hardhat";

const connection = await network.create();
const { ethers } = connection;
const name = connection.networkName;
const chainId = Number((await ethers.provider.getNetwork()).chainId);

const deploymentFile = `deployments/${name}.json`;
if (!existsSync(deploymentFile)) throw new Error(`${deploymentFile} not found: deploy first`);
const { contracts } = JSON.parse(readFileSync(deploymentFile, "utf8"));

const watched = new Set([contracts.ledger, contracts.environment].map((a: string) => a.toLowerCase()));

const hashes = new Set<string>();
for (const file of readdirSync("deployments")) {
  if (!file.startsWith(`live-run-${name}-`) || !file.endsWith(".json")) continue;
  for (const step of JSON.parse(readFileSync(`deployments/${file}`, "utf8")).steps) hashes.add(step.tx);
}
if (hashes.size === 0) throw new Error(`No deployments/live-run-${name}-*.json files: run live-demo.ts first`);
console.log(`Transactions to read: ${hashes.size}`);

const logs: object[] = [];
const times = new Map<number, number>(); 
for (const hash of hashes) {
  const receipt = await ethers.provider.getTransactionReceipt(hash);
  if (!receipt) throw new Error(`The node does not know the transaction ${hash}. Is this the right network?`);
  if (!times.has(receipt.blockNumber)) {
    const block = await ethers.provider.getBlock(receipt.blockNumber);
    times.set(receipt.blockNumber, block!.timestamp);
  }
  for (const log of receipt.logs) {
    if (!watched.has(log.address.toLowerCase())) continue;
    logs.push({
      address: log.address,
      topics: [...log.topics],
      data: log.data,
      blockNumber: log.blockNumber,
      logIndex: log.index,
      transactionHash: log.transactionHash,
      timestamp: times.get(receipt.blockNumber),
    });
  }
}
(logs as any[]).sort((a, b) => a.blockNumber - b.blockNumber || a.logIndex - b.logIndex);

const out = {
  version: 1,
  chainId,
  token: contracts.token, 
  toBlock: await ethers.provider.getBlockNumber(), 
  generatedAt: new Date().toISOString(),
  logs,
};

const folder = process.env.HISTORY_OUT ?? "web/public/history";
mkdirSync(folder, { recursive: true });
const file = `${folder}/${name}.json`;
writeFileSync(file, JSON.stringify(out, null, 1));
console.log(`Saved ${logs.length} events of ${hashes.size} transactions to ${file} (up to block ${out.toBlock})`);