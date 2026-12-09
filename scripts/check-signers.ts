import { read, readFileSync } from "node:fs";
import { network } from "hardhat";

const connection = await network.create();
const {ethers} = connection;
const signers = await ethers.getSigners();

const EXPECTED: Array<[string, string | null]> = [
    ["admin", null],
    ["miner", "MINER_ROLE"],
    ["manufacturer", "MANUFACTURER_ROLE"],
    ["certifier A", "CERTIFIER_ROLE"],
    ["certifier B", "CERTIFIER_ROLE"],
    ["certifier C", "CERTIFIER_ROLE"],
    ["transporter", "TRANSPORTER_ROLE"],
    ["builder", "BUILDER_ROLE"],
    ["verifier", "EPD_VERIFIER_ROLE"],
];

if (signers.length !== EXPECTED.length) {
    throw new Error(`Expected ${EXPECTED.length} accounts, got ${signers.length}.`)
}

const saved = JSON.parse(readFileSync(`deployments/${connection.networkName}.json`, "utf8"));
const registry = await ethers.getContractAt("ActorRegistry", saved.contracts.registry);

console.log(`Network: ${connection.networkName}`);
let problems = 0;
for (let i=0; i<EXPECTED.length; i++) {
    const [label, role] = EXPECTED[i];
    const address = signers[i].address;
    const balance = ethers.formatEther(await ethers.provider.getBalance(address));
    const roleId = role === null ? ethers.ZeroHash : ethers.id(role);
    const ok = await registry.hasRole(roleId, address);
    if (!ok || Number(balance) === 0) problems++;
    console.log(`${label.padEnd(13)} ${address} ${balance.padStart(10)} ETH role ${ok ? "OK" : "MISSING"}`);
}

console.log(problems === 0 ? "\nAll accounts are ready." : `\n${problems} problem(s): fix them before the live scenario.`);