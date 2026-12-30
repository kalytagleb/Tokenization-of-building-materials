// Randomized stateful test ("random walk"): a seeded generator performs thousands of random calls
// by random actors against the whole platform. After EVERY step the invariants are checked.
// A failed run prints its seed, so the exact same walk can be replayed.
import assert from "node:assert/strict";
import { network } from "hardhat";
import { attestStock, deploySystem, roleId } from "../../scripts/lib/deploySystem.js";

const { ethers } = await network.create();
const HASH = ethers.id("document");

const RECEIPT_TYPES = {Receipt: [
    { name: "pieceId", type: "uint256" }, { name: "amount", type: "uint256" }, { name: "signedAt", type: "uint48" },
]};

// PieceState of BatchLedger: 0 None, 1 InTransit, 2 Delivered, 3 Accepted, 4 Installed, 5 Disputed, 6 Returned.
const NEXT: Record<number, number[]> = { 1: [2, 3], 2: [3, 5], 5: [3, 6], 3: [4], 4: [], 6: [7], 7: [] };
const WITH_MANUFACTURER = [1, 2, 5, 6, 7]; // the token still belongs to the manufacturer
const WITH_BUILDER = [3, 4]; // the token belongs to the owner of the building

// A small deterministic random generator (mulberry32): the same seed gives the same walk.
function generator(seed: number) {
    return () => {
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

async function setup() {
    const [admin, miner, manufacturer, c1, c2, , transporter, builder, stranger, warehouse] = await ethers.getSigners();
    const sys = await deploySystem(ethers, admin, {
        baseURI: "https://passport.example/",
        requiredVotes: 2,
        acceptanceWindow: 3600,
        attestorThreshold: 2,
    });
    const { registry, ledger, token, orchestrator } = sys;
    for (const [role, who] of [
        ["MINER_ROLE", miner], ["MANUFACTURER_ROLE", manufacturer], ["BUILDER_ROLE", builder],
        ["TRANSPORTER_ROLE", transporter], ["CERTIFIER_ROLE", c1], ["CERTIFIER_ROLE", c2],
        ["WAREHOUSE_ROLE", warehouse]
    ] as const) await (await registry.grantRole(roleId(ethers, role), who.address)).wait();

    await (await orchestrator.connect(builder).registerBuilding(HASH)).wait();
    await (await orchestrator.connect(miner).recordRawMaterial(HASH)).wait();
    await (await orchestrator.connect(manufacturer).proposeBatch(1, 100, HASH)).wait();
    const until = (await ethers.provider.getBlock("latest"))!.timestamp + 3 * 365 * 24 * 3600;
    await (await orchestrator.connect(c1).approveBatch(1, 100, until, HASH)).wait();
    await (await orchestrator.connect(c2).approveBatch(1, 100, until, HASH)).wait();
    await attestStock(ethers, orchestrator.connect(warehouse), 1, 100);

    const domain = {
        name: "MaterialPassportDelivery", version: "1",
        chainId: (await ethers.provider.getNetwork()).chainId,
        verifyingContract: await sys.receipts.getAddress(),
    }

    return { admin, miner, manufacturer, c1, transporter, builder, stranger, ledger, token, orchestrator, domain, warehouse };
}

// The names of the actions that happened at least once (to prove that the walk really explores).
const reached = new Set<string>();
const counts = new Map<string, number>();

async function walk(seed: number, steps: number) {
    const rnd = generator(seed);
    const pick = <T>(list: T[]): T => list[Math.floor(rnd() * list.length)];
    const s = await setup();
    const everyone = [s.admin, s.miner, s.manufacturer, s.c1, s.transporter, s.builder, s.stranger];

    const pieces: bigint[] = [];
    const lastState = new Map<bigint, number>();
    const lockedAt = new Map<bigint, { owner: string; balance: bigint }>();
    const trail: string[] = [];

    // The right actor most of the time, a random one sometimes (it must be refused or harmless).
    const who = (right: any) => (rnd() < 0.75 ? right : pick(everyone));

    async function attempt(name: string, send: () => Promise<any>) {
        try {
            const receipt = await (await send()).wait();
            reached.add(name);
            counts.set(name, (counts.get(name) ?? 0) + 1);
            trail.push(`ok   ${name}`);
            return receipt;
        } catch {
            trail.push(`fail ${name}`);
            return null;
        }
    }

    async function checkInvariants(step: number) {
        const where = `seed ${seed}, step ${step}; last actions: ${trail.slice(-6).join(" | ")}`;
        const batch = await s.ledger.batches(1);

        // 1. Value is conserved: the main token plus all pieces always hold exactly the attested amount.
        let sum: bigint = await s.token["balanceOf(uint256)"](batch.mainTokenId);
        for (const id of pieces) sum += await s.token["balanceOf(uint256)"](id);
        assert.equal(sum, batch.attestedAmount, `value is not conserved (${where})`);

        for (const id of pieces) {
            const state = Number((await s.ledger.pieces(id)).state);
            const locked: boolean = await s.token.locked(id);
            const owner: string = await s.token.ownerOf(id);
            const balance: bigint = await s.token["balanceOf(uint256)"](id);

            // 2. A piece moves only along the allowed path of states.
            const before = lastState.get(id)!;
            assert.ok(before === state || NEXT[before].includes(state), `illegal state change ${before} -> ${state} of piece ${id} (${where})`);
            lastState.set(id, state);

            // 3. Locked if and only if installed.
            assert.equal(locked, state === 4, `lock does not match the state ${state} of piece ${id} (${where})`);

            // 4. The token is with the manufacturer or with the builder, depending on the state.
            if (WITH_MANUFACTURER.includes(state)) assert.equal(owner, s.manufacturer.address, `piece ${id} in state ${state} is not with the manufacturer (${where})`);
            if (WITH_BUILDER.includes(state)) assert.equal(owner, s.builder.address, `piece ${id} in state ${state} is not with the builder (${where})`);

            // 5. A locked piece never changes: same owner, same amount, still locked.
            if (locked) {
                const snapshot = lockedAt.get(id);
                if (!snapshot) lockedAt.set(id, { owner, balance });
                else assert.deepEqual(snapshot, { owner, balance }, `locked piece ${id} changed (${where})`);
            }
        }

        const stock = await s.ledger.stock(1);
        assert.ok(stock.dispatched <= stock.quantity, `dispatched more than the warehouse confirmed (${where})`);
    }

    for (let step = 1; step <= steps; step++) {
        // Time passes: the acceptance window is 3600 seconds.
        const jump = pick([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 300, 1200, 3700, 1_300_000]);
        if (jump > 0) {
            await ethers.provider.send("evm_increaseTime", [jump]);
            await ethers.provider.send("evm_mine", []);
        }

        const kind = pick(["dispatch", "dispatch", "confirm", "confirm", "receipt", "log", "accept", "dispute", "dispute", "dispute", "resolve", "resolve", "resolve", "timeout", "install", "install", "reclaim", "expire", "revoke_rare", "attest", "attest"]);
        // Most of the time the target is a piece that is in the right state for the action (so the walk
        // goes deep); sometimes a random piece (the call must then be refused).
        const wanted: Record<string, number[]> = { confirm: [1], receipt: [1], log: [1], accept: [2], dispute: [2], resolve: [5], timeout: [2], install: [3], reclaim: [6], expire: [5] };
        const fitting = pieces.filter((p) => wanted[kind]?.includes(lastState.get(p)!));
        const id = pieces.length === 0 ? 0n : fitting.length > 0 && rnd() < 0.8 ? pick(fitting) : pick(pieces);

        if (kind === "attest") {
            const mainBalance: bigint = await s.token["balanceOf(uint256)"]((await s.ledger.batches(1)).mainTokenId);
            const quantity = mainBalance === 0n ? 1n : 1n + BigInt(Math.floor(rnd() * Number(mainBalance)));
            const now = (await ethers.provider.getBlock("latest"))!.timestamp;
            const validFor = pick([3600, 5 * 86400, 29 * 86400]);
            await attempt("attest", () => s.orchestrator.connect(who(s.warehouse)).attestStock(1, quantity, now + validFor, HASH));
        } else if (kind === "dispatch") {
            const amount = 1 + Math.floor(rnd() * 20);
            const receipt = await attempt("dispatch", () => s.orchestrator.connect(who(s.manufacturer)).dispatchPiece(1, amount, s.transporter.address, 1));
            if (receipt) {
                for (const log of receipt.logs) {
                    try {
                        const parsed = s.ledger.interface.parseLog(log);
                        if (parsed?.name === "PieceDispatched") {
                            pieces.push(BigInt(parsed.args.pieceId));
                            lastState.set(BigInt(parsed.args.pieceId), 1);
                        }
                    } catch { /* a log of another contract */ }
                }
            }
        } else if (kind === "revoke_rare") {
            if (rnd() < 0.04) await attempt("revoke", () => s.orchestrator.connect(who(s.c1)).revokeBatch(1, HASH));
        } else if (pieces.length > 0) {
            if (kind === "confirm") await attempt("confirm", () => s.orchestrator.connect(who(s.transporter)).confirmDelivery(id, HASH));
            if (kind === "receipt") {
                const signedAt = (await ethers.provider.getBlock("latest"))!.timestamp;
                const amount: bigint = await s.token["balanceOf(uint256)"](id);
                const signer = rnd() < 0.85 ? s.builder : s.stranger;
                const signature = await signer.signTypedData(s.domain, RECEIPT_TYPES, { pieceId: id, amount, signedAt });
                await attempt("receipt", () => s.orchestrator.connect(who(s.transporter)).confirmDeliveryWithReceipt(id, signedAt, signature));
            }
            if (kind === "log") await attempt("log", () => s.orchestrator.connect(who(s.transporter)).logTransport(id, HASH));
            if (kind === "accept") await attempt("accept", () => s.orchestrator.connect(who(s.builder)).acceptDelivery(id, HASH));
            if (kind === "dispute") await attempt("dispute", () => s.orchestrator.connect(who(s.builder)).disputeDelivery(id, HASH));
            if (kind === "resolve") {
                const accept = rnd() < 0.5;
                await attempt(accept ? "resolve-accept" : "resolve-return", () => s.orchestrator.connect(who(s.admin)).resolveDispute(id, accept, HASH));
            }
            if (kind === "timeout") await attempt("timeout", () => s.orchestrator.connect(who(rnd() < 0.5 ? s.manufacturer : s.transporter)).acceptByTimeout(id));
            if (kind === "install") await attempt("install", () => s.orchestrator.connect(who(s.builder)).installPiece(id, HASH));
            if (kind === "reclaim") await attempt("reclaim", () => s.orchestrator.connect(who(s.manufacturer)).reclaimReturned(id));
            if (kind === "expire") await attempt("expire", () => s.orchestrator.connect(pick(everyone)).expireDispute(id));
        }

        await checkInvariants(step);
    }
}

describe("Random walk over the whole platform", function () {
    this.timeout(600_000);

    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
        it(`keeps all invariants (seed ${seed}, 250 steps)`, async () => {
            await walk(seed, 250);
        });
    }

    after(() => console.log("     successful actions:", Object.fromEntries(counts)));

    it("really explores the main paths (otherwise the walks above would prove little)", () => {
        for (const name of ["dispatch", "confirm", "accept", "dispute", "resolve-accept", "resolve-return", "timeout", "install", "reclaim", "expire", "receipt", "log"]) {
            assert.ok(reached.has(name), `the walks never performed: ${name}`);
        }
    });
});