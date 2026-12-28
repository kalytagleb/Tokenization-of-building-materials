import assert from "node:assert/strict";
import { network } from "hardhat";
import { deploySystem, roleId } from "../../scripts/lib/deploySystem.js";

const { ethers } = await network.create();

const HASH = ethers.id("document");
const GWP = ethers.id("GWP_TOTAL");
const WATER = ethers.id("WATER_USE");

// Must match PROOF_TYPEHASH in WebProofVerifier.sol (same order of fields).
const TYPES = {
    EnvironmentalProof: [
        { name: "batchId", type: "uint32" },
        { name: "indicatorIds", type: "bytes32[]" },
        { name: "values", type: "uint128[]" },
        { name: "validUntil", type: "uint48" },
        { name: "sourceHash", type: "bytes32" },
        { name: "evidenceHash", type: "bytes32" },
        { name: "issuedAt", type: "uint48" },
        { name: "deadline", type: "uint48" },
    ],
};

// A fresh system with a certified batch #1 and three attestors (threshold 2).
async function setup() {
    const [admin, miner, manufacturer, certifier1, certifier2, certifier3, manufacturer2, builder, , att1, att2, att3, stranger] =
        await ethers.getSigners();

    const sys = await deploySystem(ethers, admin, {
        baseURI: "https://passport.example/",
        requiredVotes: 2,
        acceptanceWindow: 3600,
        attestorThreshold: 2,
    });
    const { registry, ledger, environment, orchestrator, webProof } = sys;

    for (const [role, who] of [
        ["MINER_ROLE", miner], ["MANUFACTURER_ROLE", manufacturer], ["MANUFACTURER_ROLE", manufacturer2],
        ["BUILDER_ROLE", builder], ["CERTIFIER_ROLE", certifier1], ["CERTIFIER_ROLE", certifier2],
        ["CERTIFIER_ROLE", certifier3],
    ] as const) await (await registry.grantRole(roleId(ethers, role), who.address)).wait();

    await (await orchestrator.connect(admin).defineIndicator("GWP_TOTAL", ethers.encodeBytes32String("gCO2e"))).wait();
    await (await orchestrator.connect(admin).defineIndicator("WATER_USE", ethers.encodeBytes32String("l"))).wait();
    await (await orchestrator.connect(miner).recordRawMaterial(HASH)).wait();
    await (await orchestrator.connect(manufacturer).proposeBatch(1, 100, HASH)).wait();
    const now = (await ethers.provider.getBlock("latest"))!.timestamp;
    const until = now + 3 * 365 * 24 * 3600;
    await (await orchestrator.connect(certifier1).approveBatch(1, 100, until, HASH)).wait();
    await (await orchestrator.connect(certifier2).approveBatch(1, 100, until, HASH)).wait();
    for (const a of [att1, att2, att3]) await (await webProof.connect(admin).addAttestor(a.address)).wait();

    const domain = {
        name: "MaterialPassportWebProof",
        version: "1",
        chainId: (await ethers.provider.getNetwork()).chainId,
        verifyingContract: await webProof.getAddress(),
    };

    const t = (await ethers.provider.getBlock("latest"))!.timestamp;
    const proofOf = (over: Partial<Record<string, any>> = {}) => ({
        batchId: 1,
        indicatorIds: [GWP, WATER],
        values: [120000n, 300n],
        validUntil: until,
        sourceHash: ethers.id("https://registry.example/epd/12345"),
        evidenceHash: ethers.id("presentation file"),
        issuedAt: t - 60,
        deadline: t + 3600,
        ...over,
    });

    // Signatures must be sorted by ascending signer address.
    const sign = (signers: any[], proof: any) =>
        Promise.all(
            [...signers]
                .sort((x, y) => (BigInt(x.address) < BigInt(y.address) ? -1 : 1))
                .map((s) => s.signTypedData(domain, TYPES, proof)),
        );

    const contracts = [webProof, orchestrator, environment, registry, ledger];
    return {
        admin, manufacturer, manufacturer2, builder, att1, att2, att3, stranger,
        webProof, orchestrator, environment, domain, proofOf, sign, contracts,
    };
}

type Ctx = Awaited<ReturnType<typeof setup>>;

// Hardhat shows errors of other contracts as "unrecognized custom error", so we match the 4-byte selector.
async function expectRevert(ctx: Ctx, promise: Promise<any>, errorName: string) {
    let selector: string | null = null;
    for (const c of ctx.contracts) {
        const fragment = c.interface.getError(errorName);
        if (fragment) { selector = fragment.selector; break; }
    }
    assert.ok(selector, `error ${errorName} is not known to any contract`);
    try {
        await (await promise).wait();
    } catch (error: any) {
        const text = String(error?.message ?? error) + String(error?.data ?? "");
        assert.ok(
            text.toLowerCase().includes(selector!.toLowerCase()),
            `expected ${errorName}, got: ${text.slice(0, 300)}`,
        );
        return;
    }
    assert.fail(`expected ${errorName}, but the call succeeded`);
}

describe("WebProofVerifier and the attested environmental path", () => {
    let c: Ctx;
    beforeEach(async () => { c = await setup(); });

    it("starts with three attestors and threshold 2", async () => {
        assert.equal(await c.webProof.attestorCount(), 3n);
        assert.equal(await c.webProof.threshold(), 2n);
    });

    it("only the admin can add an attestor", async () => {
        await expectRevert(c, c.webProof.connect(c.stranger).addAttestor(c.stranger.address), "NotAdmin");
    });

    it("the off-chain EIP-712 hash equals the contract hash", async () => {
        const proof = c.proofOf();
        assert.equal(ethers.TypedDataEncoder.hash(c.domain, TYPES, proof), await c.webProof.hashProof(proof));
    });

    it("rejects a single signature", async () => {
        const proof = c.proofOf();
        await expectRevert(c, c.orchestrator.connect(c.manufacturer)
            .recordAttestedEnvironmentalData(proof, await c.sign([c.att1], proof)), "NotEnoughSignatures");
    });

    it("rejects a signer that is not an attestor", async () => {
        const proof = c.proofOf();
        await expectRevert(c, c.orchestrator.connect(c.manufacturer)
            .recordAttestedEnvironmentalData(proof, await c.sign([c.att1, c.stranger], proof)), "SignerNotAttestor");
    });

    it("rejects the same attestor twice", async () => {
        const proof = c.proofOf();
        const two = await c.sign([c.att1, c.att2], proof);
        await expectRevert(c, c.orchestrator.connect(c.manufacturer)
            .recordAttestedEnvironmentalData(proof, [two[0], two[0]]), "SignersNotSorted");
    });

    it("rejects signatures in the wrong order", async () => {
        const proof = c.proofOf();
        const two = await c.sign([c.att1, c.att2], proof);
        await expectRevert(c, c.orchestrator.connect(c.manufacturer)
            .recordAttestedEnvironmentalData(proof, [two[1], two[0]]), "SignersNotSorted");
    });

    it("rejects a sender without the manufacturer role", async () => {
        const proof = c.proofOf();
        await expectRevert(c, c.orchestrator.connect(c.builder)
            .recordAttestedEnvironmentalData(proof, await c.sign([c.att1, c.att2], proof)), "MissingRole");
    });

    it("rejects another manufacturer's batch", async () => {
        const proof = c.proofOf();
        await expectRevert(c, c.orchestrator.connect(c.manufacturer2)
            .recordAttestedEnvironmentalData(proof, await c.sign([c.att1, c.att2], proof)), "NotBatchManufacturer");
    });

    it("rejects an unknown batch", async () => {
        const proof = c.proofOf({ batchId: 99 });
        await expectRevert(c, c.orchestrator.connect(c.manufacturer)
            .recordAttestedEnvironmentalData(proof, await c.sign([c.att1, c.att2], proof)), "BatchNotFound");
    });

    it("a changed number breaks the signatures", async () => {
        const proof = c.proofOf();
        const sigs = await c.sign([c.att1, c.att2], proof);
        const changed = { ...proof, values: [1n, 300n] };
        await expectRevert(c, c.orchestrator.connect(c.manufacturer)
            .recordAttestedEnvironmentalData(changed, sigs), "SignerNotAttestor");
    });

    it("rejects an expired statement", async () => {
        const t = (await ethers.provider.getBlock("latest"))!.timestamp;
        const proof = c.proofOf({ issuedAt: t - 7200, deadline: t - 3600 });
        await expectRevert(c, c.orchestrator.connect(c.manufacturer)
            .recordAttestedEnvironmentalData(proof, await c.sign([c.att1, c.att2], proof)), "ProofExpired");
    });

    it("rejects a statement issued in the future", async () => {
        const t = (await ethers.provider.getBlock("latest"))!.timestamp;
        const proof = c.proofOf({ issuedAt: t + 10_000, deadline: t + 20_000 });
        await expectRevert(c, c.orchestrator.connect(c.manufacturer)
            .recordAttestedEnvironmentalData(proof, await c.sign([c.att1, c.att2], proof)), "ProofFromTheFuture");
    });

    it("records the values, marks the statement used and emits both events", async () => {
        const proof = c.proofOf();
        const digest = await c.webProof.hashProof(proof);
        await (await c.orchestrator.connect(c.manufacturer)
            .recordAttestedEnvironmentalData(proof, await c.sign([c.att1, c.att2], proof))).wait();

        const gwp = await c.environment.measurements(1, GWP);
        assert.ok(gwp.recorded && !gwp.revoked);
        assert.equal(gwp.value, 120000n);
        assert.equal((await c.environment.measurements(1, WATER)).value, 300n);
        assert.ok(await c.webProof.used(digest));

        const attested = await c.environment.queryFilter(c.environment.filters.MeasurementAttested());
        assert.equal(attested.length, 1);
        assert.equal(attested[0].args.digest, digest);
        const recorded = await c.environment.queryFilter(c.environment.filters.MeasurementRecorded());
        assert.ok(recorded.every((e: any) => e.args.verifier === ethers.ZeroAddress));
    });

    it("the same statement cannot be replayed, even after the data is revoked", async () => {
        const proof = c.proofOf();
        const sigs = await c.sign([c.att1, c.att2], proof);
        await (await c.orchestrator.connect(c.manufacturer).recordAttestedEnvironmentalData(proof, sigs)).wait();
        await (await c.orchestrator.connect(c.admin).revokeEnvironmentalData(1, GWP, HASH)).wait();
        await (await c.orchestrator.connect(c.admin).revokeEnvironmentalData(1, WATER, HASH)).wait();
        await expectRevert(c, c.orchestrator.connect(c.manufacturer)
            .recordAttestedEnvironmentalData(proof, sigs), "ProofAlreadyUsed");
    });

    it("an attestor cannot be removed if the count would fall below the threshold", async () => {
        await (await c.webProof.connect(c.admin).removeAttestor(c.att3.address)).wait();
        await expectRevert(c, c.webProof.connect(c.admin).removeAttestor(c.att2.address), "BadThreshold");
    });
});