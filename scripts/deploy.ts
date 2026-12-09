import { mkdirSync, write, writeFileSync } from "node:fs";
import { network } from "hardhat";
import { deploySystem } from "./lib/deploySystem.js";

const connection = await network.create();
const {ethers} = connection;

const [deployer] = await ethers.getSigners();
const chainId = (await ethers.provider.getNetwork()).chainId;

const options = {
    baseURI: process.env.BASE_URI ?? "",
    requiredVotes: Number(process.env.REQUIRED_VOTES ?? 2),
    acceptanceWindow: Number(process.env.ACCEPTANCE_WINDOW ?? 7 * 24 * 3600),
};

console.log(`Network: ${connection.networkName} (chain id ${chainId})`);
console.log(`Deployer: ${deployer.address} (it becomes the ADMIN of the platform)`);
console.log(`Settings: ${JSON.stringify(options)}\n`);

const system = await deploySystem(ethers, deployer, options);

const contracts: Record<string, string> = {};
for (const [name, contract] of Object.entries(system)) {
    contracts[name] = await (contract as any).getAddress();
    console.log(`${name.padEnd(13)} ${contracts[name]}`);
}

mkdirSync("deployments", {recursive: true});
const file = `deployments/${connection.networkName}.json`;
writeFileSync(
    file,
    JSON.stringify(
        {
            network: connection.networkName,
            chainId: Number(chainId),
            deployer: deployer.address,
            settings: options,
            blockNumber: await ethers.provider.getBlockNumber(),
            contracts,
        },
        null,
        2,
    ),
);
console.log(`\nSaved to ${file}`)