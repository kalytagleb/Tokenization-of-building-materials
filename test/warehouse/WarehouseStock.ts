import assert from "node:assert/strict";
import { network } from "hardhat";
import { attestStock, deploySystem, roleId } from "../../scripts/lib/deploySystem.js";

const { ethers } = await network.create();
const HASH = ethers.id("document");
const DAY = 24 * 3600;

async function now() {
    return (await ethers.provider.getBlock("latest"))!.timestamp;
}
async function skip(seconds: number) {
    await ethers.provider.send("evm_increaseTime", [seconds]);
    await ethers.provider.send("evm_mine", []);
}

async function setup() {
    const [admin, miner, manufacturer, c1, c2, transporter, builder, warehouse, otherWarehouse, stranger] = await ethers.getSigners();
    const sys = await deploySystem(ethers, admin, {
        baseURI: "https://passport.example/", requiredVotes: 2, acceptanceWindow: 3600, attestorThreshold: 2,
    });
    const { registry, ledger, token, orchestrator } = sys;
    for (const [role, who] of [
        ["MINER_ROLE", miner], ["MANUFACTURER_ROLE", manufacturer], ["BUILDER_ROLE", builder],
        ["TRANSPORTER_ROLE", transporter], ["CERTIFIER_ROLE", c1], ["CERTIFIER_ROLE", c2],
        ["WAREHOUSE_ROLE", warehouse], ["WAREHOUSE_ROLE", otherWarehouse],
    ] as const) await (await registry.grantRole(roleId(ethers, role), who.address)).wait();
    await (await orchestrator.connect(builder).registerBuilding(HASH)).wait();
    await (await orchestrator.connect(miner).recordRawMaterial(HASH)).wait();
    await (await orchestrator.connect(manufacturer).proposeBatch(1, 100, HASH)).wait();
    const until = (await now()) + 3 * 365 * DAY;
    await (await orchestrator.connect(c1).approveBatch(1, 100, until, HASH)).wait();
    await (await orchestrator.connect(c2).approveBatch(1, 100, until, HASH)).wait();
    return { admin, manufacturer, transporter, builder, warehouse, otherWarehouse, stranger, registry, ledger, token, orchestrator };
}

async function rejects(promise: Promise<any>, contract: any, errorName: string) {
    await assert.rejects(promise, (e: any) => {
        const data = e?.data ?? e?.info?.error?.data ?? e?.error?.data;
        const parsed = typeof data === "string" ? contract.interface.parseError(data) : null;
        return parsed?.name === errorName || String(e?.message).includes(errorName);
    });
}

const send = (s: any, amount: number) => s.orchestrator.connect(s.manufacturer).dispatchPiece(1, amount, s.transporter.address, 1);

describe("Proof of physical inventory (warehouse attestation)", () => {
    it("a piece cannot be dispatched before any warehouse confirmed the stock", async () => {
        const s = await setup();
        await rejects(send(s, 10), s.ledger, "NoStockAttestation");
        assert.equal(await s.ledger.availableStock(1), 0n);
    });

    it("a confirmed stock allows dispatching, and the free quantity goes down", async () => {
        const s = await setup();
        const until = (await now()) + 7 * DAY;
        await (await s.orchestrator.connect(s.warehouse).attestStock(1, 60, until, HASH)).wait();
        assert.equal(await s.ledger.availableStock(1), 60n);
        await (await send(s, 25)).wait();
        assert.equal(await s.ledger.availableStock(1), 35n);
        await (await send(s, 35)).wait();
        assert.equal(await s.ledger.availableStock(1), 0n);
    });

    it("dispatching more than the confirmed stock is refused, even if the token has more", async () => {
        const s = await setup();
        await attestStock(ethers, s.orchestrator.connect(s.warehouse), 1, 30);
        await (await send(s, 20)).wait();
        assert.equal(await s.token["balanceOf(uint256)"]((await s.ledger.batches(1)).mainTokenId), 80n);
        await rejects(send(s, 11), s.ledger, "AmountAboveStock");
        await (await send(s, 10)).wait();
    });

    it("an old confirmation expires and cannot back new shipments", async () => {
        const s = await setup();
        await attestStock(ethers, s.orchestrator.connect(s.warehouse), 1, 100, 2 * DAY);
        await skip(3 * DAY);
        assert.equal(await s.ledger.availableStock(1), 0n);
        await rejects(send(s, 10), s.ledger, "StockAttestationExpired");
        await attestStock(ethers, s.orchestrator.connect(s.warehouse), 1, 100);
        await (await send(s, 10)).wait();
    });

    it("a new confirmation replaces the old one and restarts the count", async () => {
        const s = await setup();
        await attestStock(ethers, s.orchestrator.connect(s.warehouse), 1, 50);
        await (await send(s, 50)).wait();
        await rejects(send(s, 1), s.ledger, "AmountAboveStock");
        await attestStock(ethers, s.orchestrator.connect(s.otherWarehouse), 1, 50);
        assert.equal(await s.ledger.availableStock(1), 50n);
        assert.equal((await s.ledger.stock(1)).warehouse, s.otherWarehouse.address);
    });

    it("the warehouse cannot confirm more than the main token holds", async () => {
        const s = await setup();
        await attestStock(ethers, s.orchestrator.connect(s.warehouse), 1, 100);
        await (await send(s, 40)).wait();
        const until = (await now()) + DAY;
        await rejects(s.orchestrator.connect(s.warehouse).attestStock(1, 61, until, HASH), s.orchestrator, "StockAboveBalance");
        await (await s.orchestrator.connect(s.warehouse).attestStock(1, 60, until, HASH)).wait();
    });

    it("only an account with WAREHOUSE_ROLE can confirm stock", async () => {
        const s = await setup();
        const until = (await now()) + DAY;
        await rejects(s.orchestrator.connect(s.stranger).attestStock(1, 10, until, HASH), s.orchestrator, "MissingRole");
        await rejects(s.orchestrator.connect(s.manufacturer).attestStock(1, 10, until, HASH), s.orchestrator, "MissingRole");
    });

    it("the manufacturer cannot confirm its own stock, even with the role", async () => {
        const s = await setup();
        await (await s.registry.grantRole(roleId(ethers, "WAREHOUSE_ROLE"), s.manufacturer.address)).wait();
        const until = (await now()) + DAY;
        await rejects(s.orchestrator.connect(s.manufacturer).attestStock(1, 10, until, HASH), s.ledger, "WarehouseIsManufacturer");
    });

    it("the confirmation has limits: not zero, not in the past, not longer than 30 days", async () => {
        const s = await setup();
        const w = s.orchestrator.connect(s.warehouse);
        const t = await now();
        await rejects(w.attestStock(1, 0, t + DAY, HASH), s.ledger, "ZeroAmount");
        await rejects(w.attestStock(1, 10, t - 1, HASH), s.ledger, "ValidityInThePast");
        await rejects(w.attestStock(1, 10, t + 31 * DAY, HASH), s.ledger, "StockValidityTooLong");
        await (await w.attestStock(1, 10, t + 29 * DAY, HASH)).wait();
    });

    it("stock of a batch that is not certified cannot be confirmed", async () => {
        const s = await setup();
        const until = (await now()) + DAY;
        await rejects(s.orchestrator.connect(s.warehouse).attestStock(99, 10, until, HASH), s.ledger, "WrongBatchState");
        await (await s.orchestrator.connect(s.admin).revokeBatch(1, HASH)).wait();
        await rejects(s.orchestrator.connect(s.warehouse).attestStock(1, 10, until, HASH), s.ledger, "WrongBatchState");
    });

    it("an event records every confirmation (who, how many, until when, which evidence)", async () => {
        const s = await setup();
        const until = (await now()) + 5 * DAY;
        const evidence = ethers.id("count-sheet-2026-12-30");
        const receipt = await (await s.orchestrator.connect(s.warehouse).attestStock(1, 70, until, evidence)).wait();
        const events = receipt.logs
            .map((l: any) => { try { return s.ledger.interface.parseLog(l); } catch { return null; } })
            .filter((e: any) => e?.name === "StockAttested");
        assert.equal(events.length, 1);
        const a = events[0].args;
        assert.equal(a.batchId, 1n);
        assert.equal(a.warehouse, s.warehouse.address);
        assert.equal(a.quantity, 70n);
        assert.equal(a.validUntil, BigInt(until));
        assert.equal(a.evidenceHash, evidence);
    });

    it("the pause stops confirmations too", async () => {
        const s = await setup();
        await (await s.orchestrator.connect(s.admin).pause()).wait();
        const until = (await now()) + DAY;
        await assert.rejects(s.orchestrator.connect(s.warehouse).attestStock(1, 10, until, HASH), /Pausable|paused/i);
    });

    it("the ledger refuses confirmations that do not come from the orchestrator", async () => {
        const s = await setup();
        const until = (await now()) + DAY;
        await assert.rejects((s.ledger.connect(s.warehouse) as any).attestStock(1, s.warehouse.address, 10, until, HASH));
    });

    it("returned units need a new confirmation before they can be sent again", async () => {
        const s = await setup();
        await attestStock(ethers, s.orchestrator.connect(s.warehouse), 1, 100);
        const receipt = await (await send(s, 100)).wait();
        const pieceId = receipt.logs
            .map((l: any) => { try { return s.ledger.interface.parseLog(l); } catch { return null; } })
            .find((e: any) => e?.name === "PieceDispatched").args.pieceId;
        await (await s.orchestrator.connect(s.transporter).confirmDelivery(pieceId, HASH)).wait();
        await (await s.orchestrator.connect(s.builder).disputeDelivery(pieceId, HASH)).wait();
        await (await s.orchestrator.connect(s.admin).resolveDispute(pieceId, false, HASH)).wait();
        await (await s.orchestrator.connect(s.manufacturer).reclaimReturned(pieceId)).wait();
        await rejects(send(s, 10), s.ledger, "AmountAboveStock");
        await attestStock(ethers, s.orchestrator.connect(s.warehouse), 1, 100);
        await (await send(s, 10)).wait();
    });
});