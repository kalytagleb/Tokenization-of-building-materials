// Deterministic tests for the five fixes made after the teacher's review.
import assert from "node:assert/strict";
import { network } from "hardhat";
import { attestStock, deploySystem, roleId } from "../../scripts/lib/deploySystem.js";

const { ethers } = await network.create();
const HASH = ethers.id("document");
const DAY = 24 * 3600;

// Check that a call is rejected with a given custom error of the given contract.
async function rejects(promise: Promise<any>, contract: any, errorName: string) {
    await assert.rejects(promise, (e: any) => {
        const data = e?.data ?? e?.info?.error?.data ?? e?.error?.data;
        const parsed = typeof data === "string" ? contract.interface.parseError(data) : null;
        return parsed?.name === errorName || String(e?.message).includes(errorName);
    });
}
async function jump(seconds: number) {
    await ethers.provider.send("evm_increaseTime", [seconds]);
    await ethers.provider.send("evm_mine", []);
}

async function setup(validityDays = 3 * 365) {
    const [admin, miner, manufacturer, c1, c2, c3, transporter, builder, stranger, warehouse] = await ethers.getSigners();
    const sys = await deploySystem(ethers, admin, {
        baseURI: "https://passport.example/", requiredVotes: 2, acceptanceWindow: 3600, attestorThreshold: 2,
    });
    const { registry, ledger, token, orchestrator } = sys;
    for (const [role, who] of [
        ["MINER_ROLE", miner], ["MANUFACTURER_ROLE", manufacturer], ["BUILDER_ROLE", builder],
        ["TRANSPORTER_ROLE", transporter], ["CERTIFIER_ROLE", c1], ["CERTIFIER_ROLE", c2], ["CERTIFIER_ROLE", c3],
        ["WAREHOUSE_ROLE", warehouse]
    ] as const) await (await registry.grantRole(roleId(ethers, role), who.address)).wait();
    await (await orchestrator.connect(builder).registerBuilding(HASH)).wait();
    await (await orchestrator.connect(miner).recordRawMaterial(HASH)).wait();
    await (await orchestrator.connect(manufacturer).proposeBatch(1, 100, HASH)).wait();
    const now = (await ethers.provider.getBlock("latest"))!.timestamp;
    const until = now + validityDays * DAY;
    await (await orchestrator.connect(c1).approveBatch(1, 100, until, HASH)).wait();
    await (await orchestrator.connect(c2).approveBatch(1, 100, until, HASH)).wait();
    await attestStock(ethers, orchestrator.connect(warehouse), 1, 100);
    return { admin, miner, manufacturer, c1, c2, c3, transporter, builder, stranger, ledger, token, orchestrator, until, warehouse };
}

// Send a piece and read its id from the PieceDispatched event.
async function dispatch(s: any, amount: number): Promise<bigint> {
    const receipt = await (await s.orchestrator.connect(s.manufacturer).dispatchPiece(1, amount, s.transporter.address, 1)).wait();
    for (const log of receipt.logs) {
        const parsed = s.ledger.interface.parseLog(log);
        if (parsed?.name === "PieceDispatched") return parsed.args[0];
    }
    throw new Error("PieceDispatched not found");
}
// Dispatch a piece and bring it to the Delivered state.
async function delivered(s: any, amount = 30) {
    const id = await dispatch(s, amount);
    await (await s.orchestrator.connect(s.transporter).confirmDelivery(id, HASH)).wait();
    return id;
}

describe("Fixes after the teacher's review", () => {
    it("1. markInstalled refuses an expired certificate", async () => {
        const s = await setup(30); // valid for 30 days
        const id = await delivered(s);
        await (await s.orchestrator.connect(s.builder).acceptDelivery(id, HASH)).wait();
        await jump(31 * DAY);
        await rejects(s.orchestrator.connect(s.builder).installPiece(id, HASH), s.ledger, "CertificateExpired");
        assert.equal(await s.token.locked(id), false);
    });

    it("2. revokeBatch: a certifier who never voted is refused, a voter is allowed", async () => {
        const s = await setup();
        await rejects(s.orchestrator.connect(s.c3).revokeBatch(1, HASH), s.orchestrator, "NotAllowedToRevoke");
        await rejects(s.orchestrator.connect(s.stranger).revokeBatch(1, HASH), s.orchestrator, "MissingRole");
        await (await s.orchestrator.connect(s.c1).revokeBatch(1, HASH)).wait(); // c1 voted
    });

    it("2b. the admin can always revoke", async () => {
        const s = await setup();
        await (await s.orchestrator.connect(s.admin).revokeBatch(1, HASH)).wait();
    });

    it("3. the main token matches the batch (slot, owner, value)", async () => {
        const s = await setup();
        const batch = await s.ledger.batches(1);
        assert.equal(await s.token.slotOf(batch.mainTokenId), 1n);
        assert.equal(await s.token["balanceOf(uint256)"](batch.mainTokenId), batch.attestedAmount);
        assert.equal(await s.token.ownerOf(batch.mainTokenId), s.manufacturer.address);
    });

    it("4. dispute: too early to expire, then anyone closes it and the piece is Returned", async () => {
        const s = await setup();
        const id = await delivered(s);
        await (await s.orchestrator.connect(s.builder).disputeDelivery(id, HASH)).wait();
        await rejects(s.orchestrator.connect(s.stranger).expireDispute(id), s.ledger, "DisputeDecisionPending");
        await jump(13 * DAY);
        await rejects(s.orchestrator.connect(s.stranger).expireDispute(id), s.ledger, "DisputeDecisionPending");
        await jump(2 * DAY);
        await (await s.orchestrator.connect(s.stranger).expireDispute(id)).wait();
        assert.equal(Number((await s.ledger.pieces(id)).state), 6);
        // the judge can no longer decide: the dispute is closed
        await rejects(s.orchestrator.connect(s.admin).resolveDispute(id, true, HASH), s.ledger, "WrongPieceState");
    });

    it("4b. the decision window is counted from the dispute, not from the delivery", async () => {
        const s = await setup();
        const id = await delivered(s);
        await jump(3000); // late in the acceptance window (3600 s)
        await (await s.orchestrator.connect(s.builder).disputeDelivery(id, HASH)).wait();
        await jump(13 * DAY);
        await rejects(s.orchestrator.connect(s.stranger).expireDispute(id), s.ledger, "DisputeDecisionPending");
    });

    it("5. a returned piece goes back into the batch and can be sent again", async () => {
        const s = await setup();
        const id = await delivered(s, 30);
        await (await s.orchestrator.connect(s.builder).disputeDelivery(id, HASH)).wait();
        await (await s.orchestrator.connect(s.admin).resolveDispute(id, false, HASH)).wait();
        const batch = await s.ledger.batches(1);
        const bal = (t: bigint) => s.token["balanceOf(uint256)"](t);
        assert.equal(await bal(batch.mainTokenId), 70n);

        await rejects(s.orchestrator.connect(s.stranger).reclaimReturned(id), s.orchestrator, "MissingRole");
        await (await s.orchestrator.connect(s.manufacturer).reclaimReturned(id)).wait();
        assert.equal(await bal(batch.mainTokenId), 100n);
        assert.equal(await bal(id), 0n);
        assert.equal(Number((await s.ledger.pieces(id)).state), 7);
        // once only
        await rejects(s.orchestrator.connect(s.manufacturer).dispatchPiece(1, 100, s.transporter.address, 1), s.ledger, "AmountAboveStock");
        // the full amount can be dispatched again
        await attestStock(ethers, s.orchestrator.connect(s.warehouse), 1, 100);
        await dispatch(s, 100);
    });

    it("5b. a piece that is not Returned cannot be reclaimed", async () => {
        const s = await setup();
        const id = await delivered(s);
        await rejects(s.orchestrator.connect(s.manufacturer).reclaimReturned(id), s.ledger, "WrongPieceState");
    });
});