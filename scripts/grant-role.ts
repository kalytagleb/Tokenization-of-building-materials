import { readFileSync } from "node:fs";
import { network } from "hardhat";

const KNOWN_ROLES = [
    "MINER_ROLE",
    "MANUFACTURER_ROLE",
    "CERTIFIER_ROLE",
    "TRANSPORTER_ROLE",
    "BUILDER_ROLE",
    "EPD_VERIFIER_ROLE",
    "WAREHOUSE_ROLE",
];

const role = process.env.ROLE;
const account = process.env.ACCOUNT;
if (!role || !KNOWN_ROLES.includes(role)) {
    throw new Error(`Set ROLE to one of: ${KNOWN_ROLES.join(", ")}`);
}
if (!account) {
    throw new Error("Set Account to the address of the company");
}

const connection = await network.create();
const {ethers} = connection;
const [admin] = await ethers.getSigners();

const saved = JSON.parse(readFileSync(`deployments/${connection.networkName}.json`, "utf8"));
const registry = await ethers.getContractAt("ActorRegistry", saved.contracts.registry, admin);

await (await registry.grantRole(ethers.id(role), account)).wait();
console.log(`${role} given to ${account} on ${connection.networkName}`);