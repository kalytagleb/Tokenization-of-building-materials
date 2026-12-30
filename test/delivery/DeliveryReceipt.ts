// Tests of the signed delivery receipt (EIP-712) and of the transport log.
import assert from "node:assert/strict";
import { network } from "hardhat";
import { attestStock, deploySystem, roleId } from "../../scripts/lib/deploySystem.js";

const { ethers } = await network.create();
const HASH = ethers.id("document");
const DAY = 24 * 3600;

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
async function now() {
    return (await ethers.provider.getBlock("latest"))!.timestamp;
}

async function setup() {
    const [admin, miner, manufacturer, c1, c2, transporter, otherTransporter, builder, stranger, warehouse] = await ethers.getSigners();
    const sys = await deploySystem(ethers, admin, {
        baseURI: "https://passport.example/", requiredVotes: 2, acceptanceWindow: 3600, attestorThreshold: 2,
    });
    const { registry, ledger, token, orchestrator, receipts } = sys;
    for (const [role, who] of [
        ["MINER_ROLE", miner], ["MANUFACTURER_ROLE", manufacturer], ["BUILDER_ROLE", builder],
        ["TRANSPORTER_ROLE", transporter], ["TRANSPORTER_ROLE", otherTransporter],
        ["CERTIFIER_ROLE", c1], ["CERTIFIER_ROLE", c2], ["WAREHOUSE_ROLE", warehouse]
    ] as const) await (await registry.grantRole(roleId(ethers, role), who.address)).wait();
    await (await orchestrator.connect(builder).registerBuilding(HASH)).wait();
    await (await orchestrator.connect(miner).recordRawMaterial(HASH)).wait();
    await (await orchestrator.connect(manufacturer).proposeBatch(1, 100, HASH)).wait();
    const until = (await now()) + 3 * 365 * DAY;
    await (await orchestrator.connect(c1).approveBatch(1, 100, until, HASH)).wait();
    await (await orchestrator.connect(c2).approveBatch(1, 100, until, HASH)).wait();
    await attestStock(ethers, orchestrator.connect(warehouse), 1, 100);

    const domain = {
        name: "MaterialPassportDelivery", version: "1",
        chainId: (await ethers.provider.getNetwork()).chainId,
        verifyingContract: await receipts.getAddress(),
    };
    return { admin, manufacturer, transporter, otherTransporter, builder, stranger, ledger, token, orchestrator, receipts, domain, warehouse };
}

const TYPES = { Receipt: [
    { name: "pieceId", type: "uint256" }, { name: "amount", type: "uint256" }, { name: "signedAt", type: "uint48" },
] };

async function dispatch(s: any, amount: number): Promise<bigint> {
    const receipt = await (await s.orchestrator.connect(s.manufacturer).dispatchPiece(1, amount, s.transporter.address, 1)).wait();
    for (const log of receipt.logs) {
        const parsed = s.ledger.interface.parseLog(log);
        if (parsed?.name === "PieceDispatched") return parsed.args[0];
    }
    throw new Error("PieceDispatched not found");
}
const sign = (s: any, signer: any, pieceId: bigint, amount: bigint, signedAt: number) =>
    signer.signTypedData(s.domain, TYPES, { pieceId, amount, signedAt });

describe("Signed delivery receipt", () => {
    it("moves the piece from InTransit straight to Accepted and gives the token to the receiver", async () => {
        const s = await setup();
        const id = await dispatch(s, 40);
        const signedAt = await now();
        const sig = await sign(s, s.builder, id, 40n, signedAt);

        const receipt = await (await s.orchestrator.connect(s.transporter).confirmDeliveryWithReceipt(id, signedAt, sig)).wait();
        assert.equal(Number((await s.ledger.pieces(id)).state), 3);
        assert.equal(await s.token.ownerOf(id), s.builder.address);

        // both events, with the same evidence (the receipt digest)
        const names = receipt.logs.map((l: any) => { try { return s.ledger.interface.parseLog(l)?.name; } catch { return null; } });
        assert.ok(names.includes("PieceDelivered") && names.includes("PieceAccepted"));
        const digest = await s.receipts.hashReceipt(id, 40n, signedAt);
        const accepted = receipt.logs.map((l: any) => s.ledger.interface.parseLog(l)).find((p: any) => p?.name === "PieceAccepted");
        assert.equal(accepted.args.evidenceHash, digest);
        assert.equal(accepted.args.actor, s.builder.address);
    });

    it("the piece can be installed afterwards (the normal path continues)", async () => {
        const s = await setup();
        const id = await dispatch(s, 40);
        const signedAt = await now();
        await (await s.orchestrator.connect(s.transporter).confirmDeliveryWithReceipt(id, signedAt, await sign(s, s.builder, id, 40n, signedAt))).wait();
        await (await s.orchestrator.connect(s.builder).installPiece(id, HASH)).wait();
        assert.equal(await s.token.locked(id), true);
    });

    it("refuses a receipt signed by somebody else", async () => {
        const s = await setup();
        const id = await dispatch(s, 40);
        const signedAt = await now();
        const sig = await sign(s, s.stranger, id, 40n, signedAt);
        await rejects(s.orchestrator.connect(s.transporter).confirmDeliveryWithReceipt(id, signedAt, sig), s.receipts, "InvalidReceiptSignature");
    });

    it("refuses a receipt for another amount than the real value of the piece", async () => {
        const s = await setup();
        const id = await dispatch(s, 40);
        const signedAt = await now();
        const sig = await sign(s, s.builder, id, 39n, signedAt);
        await rejects(s.orchestrator.connect(s.transporter).confirmDeliveryWithReceipt(id, signedAt, sig), s.receipts, "InvalidReceiptSignature");
    });

    it("refuses a receipt for another piece", async () => {
        const s = await setup();
        const a = await dispatch(s, 10);
        const b = await dispatch(s, 10);
        const signedAt = await now();
        const sig = await sign(s, s.builder, a, 10n, signedAt);
        await rejects(s.orchestrator.connect(s.transporter).confirmDeliveryWithReceipt(b, signedAt, sig), s.receipts, "InvalidReceiptSignature");
    });

    it("refuses a receipt that is older than one day", async () => {
        const s = await setup();
        const id = await dispatch(s, 40);
        const signedAt = await now();
        const sig = await sign(s, s.builder, id, 40n, signedAt);
        await jump(DAY + 60);
        await rejects(s.orchestrator.connect(s.transporter).confirmDeliveryWithReceipt(id, signedAt, sig), s.receipts, "ReceiptExpired");
    });

    it("refuses a receipt from the future", async () => {
        const s = await setup();
        const id = await dispatch(s, 40);
        const signedAt = (await now()) + 3600;
        const sig = await sign(s, s.builder, id, 40n, signedAt);
        await rejects(s.orchestrator.connect(s.transporter).confirmDeliveryWithReceipt(id, signedAt, sig), s.receipts, "ReceiptFromTheFuture");
    });

    it("only the assigned transporter can bring the receipt", async () => {
        const s = await setup();
        const id = await dispatch(s, 40);
        const signedAt = await now();
        const sig = await sign(s, s.builder, id, 40n, signedAt);
        await rejects(s.orchestrator.connect(s.otherTransporter).confirmDeliveryWithReceipt(id, signedAt, sig), s.orchestrator, "NotAssignedTransporter");
        await rejects(s.orchestrator.connect(s.stranger).confirmDeliveryWithReceipt(id, signedAt, sig), s.orchestrator, "MissingRole");
    });

    it("a receipt cannot be used twice", async () => {
        const s = await setup();
        const id = await dispatch(s, 40);
        const signedAt = await now();
        const sig = await sign(s, s.builder, id, 40n, signedAt);
        await (await s.orchestrator.connect(s.transporter).confirmDeliveryWithReceipt(id, signedAt, sig)).wait();
        await rejects(s.orchestrator.connect(s.transporter).confirmDeliveryWithReceipt(id, signedAt, sig), s.ledger, "WrongPieceState");
    });

    it("does not work after the normal confirmation (the piece is no longer InTransit)", async () => {
        const s = await setup();
        const id = await dispatch(s, 40);
        await (await s.orchestrator.connect(s.transporter).confirmDelivery(id, HASH)).wait();
        const signedAt = await now();
        const sig = await sign(s, s.builder, id, 40n, signedAt);
        await rejects(s.orchestrator.connect(s.transporter).confirmDeliveryWithReceipt(id, signedAt, sig), s.ledger, "WrongPieceState");
    });

    it("does not work for a revoked batch", async () => {
        const s = await setup();
        const id = await dispatch(s, 40);
        await (await s.orchestrator.connect(s.admin).revokeBatch(1, HASH)).wait();
        const signedAt = await now();
        const sig = await sign(s, s.builder, id, 40n, signedAt);
        await rejects(s.orchestrator.connect(s.transporter).confirmDeliveryWithReceipt(id, signedAt, sig), s.ledger, "WrongBatchState");
    });

    it("the off-chain digest equals the contract digest", async () => {
        const s = await setup();
        const signedAt = await now();
        const offChain = ethers.TypedDataEncoder.hash(s.domain, TYPES, { pieceId: 7n, amount: 5n, signedAt });
        assert.equal(offChain, await s.receipts.hashReceipt(7n, 5n, signedAt));
    });
});

describe("Transport log", () => {
    it("the assigned transporter can log while the piece is on the road", async () => {
        const s = await setup();
        const id = await dispatch(s, 40);
        const note = ethers.id("temperature 4C, humidity 55%");
        const receipt = await (await s.orchestrator.connect(s.transporter).logTransport(id, note)).wait();
        const parsed = receipt.logs.map((l: any) => s.ledger.interface.parseLog(l)).find((p: any) => p?.name === "TransportLogged");
        assert.equal(parsed.args.pieceId, id);
        assert.equal(parsed.args.actor, s.transporter.address);
        assert.equal(parsed.args.dataHash, note);
    });

    it("another transporter or a stranger can not log", async () => {
        const s = await setup();
        const id = await dispatch(s, 40);
        await rejects(s.orchestrator.connect(s.otherTransporter).logTransport(id, HASH), s.orchestrator, "NotAssignedTransporter");
        await rejects(s.orchestrator.connect(s.stranger).logTransport(id, HASH), s.orchestrator, "MissingRole");
    });

    it("no log after the delivery", async () => {
        const s = await setup();
        const id = await dispatch(s, 40);
        await (await s.orchestrator.connect(s.transporter).confirmDelivery(id, HASH)).wait();
        await rejects(s.orchestrator.connect(s.transporter).logTransport(id, HASH), s.ledger, "WrongPieceState");
    });
});