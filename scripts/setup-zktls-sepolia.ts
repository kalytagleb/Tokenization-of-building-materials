import { readFileSync } from "node:fs";
import { network } from "hardhat";

const connection = await network.create();
const { ethers } = connection;
const saved = JSON.parse(readFileSync(`deployments/${connection.networkName}.json`, "utf8"));
const registry = await ethers.getContractAt("ActorRegistry", saved.contracts.registry);
const webProof = await ethers.getContractAt("WebProofVerifier", saved.contracts.webProof);

const signers = await ethers.getSigners();
if (signers.length < 13) throw new Error(`Need 13 accounts (9 + warehouse + 3 attestors), got ${signers.length}. See hardhat.config.ts`);
const admin = signers[0];
const warehouse = signers[9];
const attestors = signers.slice(10, 13);

console.log(`Network: ${connection.networkName}`);
console.log(`Warehouse:  ${warehouse.address}`);
attestors.forEach((a, i) => console.log(`Attestor ${i + 1}: ${a.address}`));

const role = ethers.id("WAREHOUSE_ROLE");
if (!(await registry.hasRole(role, warehouse.address))) {
  await (await registry.connect(admin).grantRole(role, warehouse.address)).wait();
  console.log("WAREHOUSE_ROLE granted");
} else {
  console.log("WAREHOUSE_ROLE already granted");
}

if ((await ethers.provider.getBalance(warehouse.address)) < ethers.parseEther("0.005")) {
  await (await admin.sendTransaction({ to: warehouse.address, value: ethers.parseEther("0.01") })).wait();
  console.log("Sent 0.01 ETH to the warehouse");
}

for (const attestor of attestors) {
  if (await webProof.isAttestor(attestor.address)) {
    console.log(`${attestor.address} is already an attestor`);
    continue;
  }
  await (await webProof.connect(admin).addAttestor(attestor.address)).wait();
  console.log(`${attestor.address} added as an attestor`);
}

console.log(`Attestors: ${await webProof.attestorCount()}, threshold: ${await webProof.threshold()}`);