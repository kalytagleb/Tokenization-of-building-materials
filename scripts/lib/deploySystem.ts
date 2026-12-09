import { ethers } from "ethers";

export const roleId = (ethers: any, name: string) => ethers.id(name);

export interface DeployOptions {
    baseURI: string;
    requiredVotes: number;
    acceptanceWindow: number;
}

export async function deploySystem(ethers: any, admin: any, options: DeployOptions) {
    const deploy = async (name: string, args: any[]) => {
        const contract = await ethers.deployContract(name, args, admin);
        await contract.waitForDeployment();
        return contract;
    }

    const registry = await deploy("ActorRegistry", [admin.address]);
    const registryAddress = await registry.getAddress();

    const token = await deploy("MaterialBatchToken", [registryAddress, options.baseURI]);
    const ledger = await deploy("BatchLedger", [registryAddress, options.requiredVotes, options.acceptanceWindow]);
    const buildings = await deploy("BuildingRegistry", [registryAddress]);
    const environment = await deploy("EnvironmentalRegistry", [registryAddress]);

    const orchestrator = await deploy("SupplyChainOrchestrator", [
        registryAddress,
        await token.getAddress(),
        await ledger.getAddress(),
        await buildings.getAddress(),
        await environment.getAddress(),
    ]);

    await (await registry.grantRole(roleId(ethers, "ORCHESTRATOR_ROLE"), await orchestrator.getAddress())).wait();

    return {
        registry,
        token,
        ledger,
        buildings,
        environment,
        orchestrator
    };
}