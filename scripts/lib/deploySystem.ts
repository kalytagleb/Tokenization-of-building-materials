import { ethers } from "ethers";

export const roleId = (ethers: any, name: string) => ethers.id(name);

export interface DeployOptions {
    baseURI: string;
    requiredVotes: number;
    acceptanceWindow: number;
    attestorThreshold?: number;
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

    const webProof = await deploy("WebProofVerifier", [registryAddress, options.attestorThreshold ?? 2]);
    const receipts = await deploy("DeliveryReceiptVerifier", []);

    const orchestrator = await deploy("SupplyChainOrchestrator", [
        registryAddress,
        await token.getAddress(),
        await ledger.getAddress(),
        await buildings.getAddress(),
        await environment.getAddress(),
        await webProof.getAddress(),
        await receipts.getAddress(),
    ]);

    await (await registry.grantRole(roleId(ethers, "ORCHESTRATOR_ROLE"), await orchestrator.getAddress())).wait();

    return {
        registry,
        token,
        ledger,
        buildings,
        environment,
        webProof,
        receipts,
        orchestrator
    };
}

export async function attestStock(
    ethers: any,
    orchestratorAsWarehouse: any,
    batchId: number,
    quantity: number | bigint,
    validForSeconds = 7 * 24 * 3600,
) {
    const now = (await ethers.provider.getBlock("latest"))!.timestamp;
    const tx = await orchestratorAsWarehouse.attestStock(batchId, quantity, now + validForSeconds, ethers.id("stock-count"));
    return tx.wait();
}