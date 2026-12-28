import { network } from "hardhat";
import { deploySystem, roleId } from "./lib/deploySystem.js";

const {ethers} = await network.create();
const [admin, miner, manufacturer, certifier1, certifier2, certifier3, , builder, , att1, att2, att3, stranger] = await ethers.getSigners();

const HASH = ethers.id("document");
const {registry, environment, orchestrator, webProof} = await deploySystem(ethers, admin, {
    baseURI: "https://passport.example/",
    requiredVotes: 2,
    acceptanceWindow: 3600,
    attestorThreshold: 2,
});

let failed = 0;
function check(name: string, ok: boolean) {
    if (!ok) failed++;
    console.log(`${ok ? "ok " : "FAIL"} ${name}`);
}

function selectorOf(errorName: string): string | null {
    for (const c of [webProof, orchestrator, environment, registry]) {
        const fragment = c.interface.getError(errorName);
        if (fragment) return fragment.selector;
    }
    return null;
}

async function reverts(name: string, promise: Promise<any>, errorName: string) {
    const selector = selectorOf(errorName);
    try {
        await (await promise).wait();
        check(`${name} (expected ${errorName}, but it succeeded)`, false);
    } catch (error: any) {
        const text = String(error?.message ?? error) + String(error?.data ?? "");
        check(`${name} -> ${errorName}`, selector !== null && text.toLowerCase().includes(selector.toLowerCase()));
    }
}

for (const [role, who] of [
    ["MINER_ROLE", miner], ["MANUFACTURER_ROLE", manufacturer], ["BUILDER_ROLE", builder],
    ["CERTIFIER_ROLE", certifier1], ["CERTIFIER_ROLE", certifier2], ["CERTIFIER_ROLE", certifier3],
] as const) await (await registry.grantRole(roleId(ethers, role), who.address)).wait();

const GWP = ethers.id("GWP_TOTAL");
const WATER = ethers.id("WATER_USE");
await (await orchestrator.connect(admin).defineIndicator("GWP_TOTAL", ethers.encodeBytes32String("gCO2e"))).wait();
await (await orchestrator.connect(admin).defineIndicator("WATER_USE", ethers.encodeBytes32String("l"))).wait();
await (await orchestrator.connect(miner).recordRawMaterial(HASH)).wait();
await (await orchestrator.connect(manufacturer).proposeBatch(1, 100, HASH)).wait();
const now = (await ethers.provider.getBlock("latest"))!.timestamp;
const until = now + 365 * 24 * 3600;
await (await orchestrator.connect(certifier1).approveBatch(1, 100, until, HASH)).wait();
await (await orchestrator.connect(certifier2).approveBatch(1, 100, until, HASH)).wait();

for (const a of [att1, att2, att3]) await (await webProof.connect(admin).addAttestor(a.address)).wait();
check("3 attestors, threshold 2", (await webProof.attestorCount()) === 3n && (await webProof.threshold()) === 2n);
await reverts("a stranger cannot add an attestor", webProof.connect(stranger).addAttestor(stranger.address), "NotAdmin");

const domain = {
    name: "MaterialPassportWebProof",
    version: "1",
    chainId: (await ethers.provider.getNetwork()).chainId,
    verifyingContract: await webProof.getAddress(),
};
const types = {
    EnvironmentalProof: [
        {name: "batchId", type: "uint32"},
        { name: "indicatorIds", type: "bytes32[]" },
        { name: "values", type: "uint128[]" },
        { name: "validUntil", type: "uint48" },
        { name: "sourceHash", type: "bytes32" },
        { name: "evidenceHash", type: "bytes32" },
        { name: "issuedAt", type: "uint48" },
        { name: "deadline", type: "uint48" },
    ]
};
const proofOf = (batchId: number, issuedAt: number, deadline: number) => ({
    batchId,
    indicatorIds: [GWP, WATER],
    values: [120000n, 300n],
    validUntil: until,
    sourceHash: ethers.id("https://registry.example/epd/12345"),
    evidenceHash: ethers.id("presentation file"),
    issuedAt,
    deadline
});
const t = (await ethers.provider.getBlock("latest"))!.timestamp;
const proof = proofOf(1, t-60, t+3600);

const offChainDigest = ethers.TypedDataEncoder.hash(domain, types, proof);
check("off-chain EIP-712 hash equals the contract hash", offChainDigest === (await webProof.hashProof(proof)));

const sign = async (signers: any[]) => 
    Promise.all(
        [...signers].sort((x, y) => (BigInt(x.address) < BigInt(y.address) ? -1 : 1)).map((s) => s.signTypedData(domain, types, proof)),
    );

await reverts("one signature is not enough", orchestrator.connect(manufacturer).recordAttestedEnvironmentalData(proof, await sign([att1])), "NotEnoughSignatures");
await reverts("a signer that is not an attestor", orchestrator.connect(manufacturer).recordAttestedEnvironmentalData(proof, await sign([att1, stranger])), "SignerNotAttestor");
const two = await sign([att1, att2]);
await reverts("the same attestor twice", orchestrator.connect(manufacturer).recordAttestedEnvironmentalData(proof, [two[0], two[0]]), "SignersNotSorted");
await reverts("signatures in the wrong order", orchestrator.connect(manufacturer).recordAttestedEnvironmentalData(proof, [two[1], two[0]]), "SignersNotSorted");
await reverts("another company cannot send it", orchestrator.connect(builder).recordAttestedEnvironmentalData(proof, two), "MissingRole");
const changed = { ...proof, values: [1n, 300n] }; 
await reverts("a changed number breaks the signatures", orchestrator.connect(manufacturer).recordAttestedEnvironmentalData(changed, two), "SignerNotAttestor");
const expired = proofOf(1, t - 7200, t - 3600);
await reverts("an expired statement", orchestrator.connect(manufacturer).recordAttestedEnvironmentalData(expired, await sign([att1, att2])), "ProofExpired");

const receipt = await (await orchestrator.connect(manufacturer).recordAttestedEnvironmentalData(proof, two)).wait();
console.log(`     gas used: ${receipt!.gasUsed}`);
const m = await environment.measurements(1, GWP);
check("GWP is recorded", m.value === 120000n && m.recorded && !m.revoked);
check("WATER is recorded", (await environment.measurements(1, WATER)).value === 300n);
check("statement is marked as used", await webProof.used(offChainDigest));
const events = await environment.queryFilter(environment.filters.MeasurementAttested());
check("MeasurementAttested event is emitted", events.length === 1 && events[0].args.digest === offChainDigest);
const recorded = await environment.queryFilter(environment.filters.MeasurementRecorded());
check("MeasurementRecorded has verifier = 0", recorded.every((e: any) => e.args.verifier === ethers.ZeroAddress));

await (await orchestrator.connect(admin).revokeEnvironmentalData(1, GWP, HASH)).wait();
await (await orchestrator.connect(admin).revokeEnvironmentalData(1, WATER, HASH)).wait();
await reverts("replay of used signatures after revoke", orchestrator.connect(manufacturer).recordAttestedEnvironmentalData(proof, two), "ProofAlreadyUsed");

await (await webProof.connect(admin).removeAttestor(att3.address)).wait();
await reverts("cannot remove below the threshold", webProof.connect(admin).removeAttestor(att2.address), "BadThreshold");

console.log(failed === 0 ? "\nALL OK" : `\n${failed} CHECK(S) FAILED`);
process.exit(failed === 0 ? 0 : 1);