import { readFileSync } from "node:fs";
import { network } from "hardhat";

const connection = await network.create();
const { ethers } = connection;

const saved = JSON.parse(readFileSync(`deployments/${connection.networkName}.json`, "utf8"));
const registry = await ethers.getContractAt("ActorRegistry", saved.contracts.registry);

const [admin, miner, manufacturer, certifierA, certifierB, certifierC, transporter, builder, verifier] = await ethers.getSigners();

const grants: [string, any][] = [
  ["MINER_ROLE", miner],
  ["MANUFACTURER_ROLE", manufacturer],
  ["CERTIFIER_ROLE", certifierA],
  ["CERTIFIER_ROLE", certifierB],
  ["CERTIFIER_ROLE", certifierC],
  ["TRANSPORTER_ROLE", transporter],
  ["BUILDER_ROLE", builder],
  ["EPD_VERIFIER_ROLE", verifier],
  ["WAREHOUSE_ROLE", verifier],
];

console.log(`Network: ${connection.networkName}, admin: ${admin.address}`);
for (const [roleName, account] of grants) {
  const role = ethers.id(roleName);
  if (await registry.hasRole(role, account.address)) {
    console.log(`${roleName.padEnd(18)} ${account.address} already granted`);
    continue;
  }
  const receipt = await (await registry.connect(admin).grantRole(role, account.address)).wait();
  console.log(`${roleName.padEnd(18)} ${account.address} granted (tx ${receipt.hash})`);
}
console.log("Done. Now run check-signers.ts to verify.");