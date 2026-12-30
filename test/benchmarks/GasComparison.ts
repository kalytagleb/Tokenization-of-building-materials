import assert from "node:assert/strict";
import { network } from "hardhat";
import { deploySystem, roleId } from "../../scripts/lib/deploySystem.js";

const { ethers } = await network.create();
const HASH = ethers.id("document");

type Samples = number[];
const gasOf = async (tx: Promise<any>): Promise<number> => Number((await (await tx).wait()).gasUsed);
const fmt = (n: number) => Math.round(n).toLocaleString("en-US").padStart(9);
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

describe("Gas comparison", () => {
    it("token layer: ERC-3525 against ERC-1155 and ERC-6909", async () => {
        const [admin, orchestrator, manufacturer, escrow, builder] = await ethers.getSigners();
        const registry = await ethers.deployContract("ActorRegistry", [admin.address]);
        await (await registry.grantRole(roleId(ethers, "ORCHESTRATOR_ROLE"), orchestrator.address)).wait();
        const regAddress = await registry.getAddress();

        const t3525 = await ethers.deployContract("MaterialBatchToken", [regAddress, ""]);
        const t1155 = await ethers.deployContract("Erc1155Variant", [regAddress]);
        const t6909 = await ethers.deployContract("Erc6909Variant", [regAddress]);

        const PIECES = 10; 
        const PER = 10n;
        const BATCH = 1n;
        const FULL = 8; 

        const r: Record<string, Record<string, Samples>> = { "ERC-3525": {}, "ERC-1155": {}, "ERC-6909": {} };
        const add = (d: string, op: string, gas: number) => ((r[d][op] ??= []).push(gas));

        {
            const t = t3525.connect(orchestrator) as any;
            add("ERC-3525", "mint the batch", await gasOf(t.mintBatch(manufacturer.address, BATCH, 100n)));
            const mainId = 1n;
            const pieceIds: bigint[] = [];
            for (let i = 0; i < PIECES; i++) {
                const id = await t.splitBatch.staticCall(mainId, manufacturer.address, PER);
                add("ERC-3525", "dispatch a piece", await gasOf(t.splitBatch(mainId, manufacturer.address, PER)));
                pieceIds.push(id);
            }
            for (let i = 0; i < FULL; i++) add("ERC-3525", "deliver to the builder", await gasOf(t.moveToken(manufacturer.address, builder.address, pieceIds[i])));
            for (let i = 0; i < FULL; i++) add("ERC-3525", "lock (install)", await gasOf(t.lockToken(pieceIds[i])));
            for (let i = FULL; i < PIECES; i++) add("ERC-3525", "return units to stock", await gasOf(t.returnValue(pieceIds[i], mainId)));
            assert.equal(await t3525["balanceOf(uint256)"](mainId), 100n - PER * BigInt(FULL));
            await assert.rejects(t.moveToken(builder.address, manufacturer.address, pieceIds[0]));
        }

        for (const [name, contract] of [["ERC-1155", t1155], ["ERC-6909", t6909]] as const) {
            const t = contract.connect(orchestrator) as any;
            add(name, "mint the batch", await gasOf(t.mintBatch(manufacturer.address, BATCH, 100n)));
            for (let i = 0; i < PIECES; i++) add(name, "dispatch a piece", await gasOf(t.reserve(manufacturer.address, escrow.address, BATCH, PER)));
            for (let i = 0; i < FULL; i++) add(name, "deliver to the builder", await gasOf(t.deliver(escrow.address, builder.address, BATCH, PER)));
            for (let i = 0; i < FULL; i++) add(name, "lock (install)", await gasOf(t.lock(builder.address, BATCH, PER)));
            for (let i = FULL; i < PIECES; i++) add(name, "return units to stock", await gasOf(t.returnToStock(escrow.address, manufacturer.address, BATCH, PER)));
            const bal = (who: string) => (contract as any).balanceOf(who, BATCH);
            assert.equal(await bal(builder.address), PER * BigInt(FULL));
            assert.equal(await bal(manufacturer.address), 100n - PER * BigInt(PIECES) + PER * BigInt(PIECES - FULL));
            await assert.rejects(t.deliver(builder.address, escrow.address, BATCH, PER)); 
        }

        const ops = ["mint the batch", "dispatch a piece", "deliver to the builder", "lock (install)", "return units to stock"];
        console.log("\nPART 1. Token layer, gas per call (first call / median of the next calls)\n");
        console.log("operation".padEnd(26) + "ERC-3525 (real)".padStart(22) + "ERC-1155".padStart(22) + "ERC-6909".padStart(22));
        for (const op of ops) {
            const cell = (d: string) => {
                const xs = r[d][op];
                return xs.length === 1 ? fmt(xs[0]) + "          " : `${fmt(xs[0])} /${fmt(median(xs.slice(1).length ? xs.slice(1) : xs))}`;
            };
            console.log(op.padEnd(26) + cell("ERC-3525").padStart(22) + cell("ERC-1155").padStart(22) + cell("ERC-6909").padStart(22));
        }
        const life = (d: string) => median(r[d]["dispatch a piece"].slice(1)) + median(r[d]["deliver to the builder"].slice(1)) + median(r[d]["lock (install)"].slice(1));
        console.log("\nOne installed piece = dispatch + deliver + lock (median values, not the first):");
        for (const d of Object.keys(r)) console.log(`  ${d.padEnd(10)} ${fmt(life(d))} gas   ${(life(d) / life("ERC-3525") * 100).toFixed(0)}% of ERC-3525`);
        console.log("");
    });

    it("the real system: gas of every operation", async () => {
        const [admin, miner, manufacturer, c1, c2, warehouse, transporter, builder] = await ethers.getSigners();
        const sys = await deploySystem(ethers, admin, { baseURI: "https://passport.example/", requiredVotes: 2, acceptanceWindow: 3600, attestorThreshold: 2 });
        const { registry, ledger, orchestrator, receipts } = sys;
        for (const [role, who] of [["MINER_ROLE", miner], ["MANUFACTURER_ROLE", manufacturer], ["BUILDER_ROLE", builder], ["CERTIFIER_ROLE", c1], ["CERTIFIER_ROLE", c2], ["WAREHOUSE_ROLE", warehouse], ["TRANSPORTER_ROLE", transporter]] as const)
            await (await registry.grantRole(roleId(ethers, role), who.address)).wait();
        const o = orchestrator as any;

        const rows: [string, number][] = [];
        const rec = async (name: string, tx: Promise<any>) => rows.push([name, await gasOf(tx)]);

        await rec("registerBuilding", o.connect(builder).registerBuilding(HASH));
        await rec("recordRawMaterial", o.connect(miner).recordRawMaterial(HASH));
        await rec("proposeBatch", o.connect(manufacturer).proposeBatch(1, 100, HASH));
        const until = (await ethers.provider.getBlock("latest"))!.timestamp + 3 * 365 * 86400;
        await rec("approveBatch (1st vote)", o.connect(c1).approveBatch(1, 100, until, HASH));
        await rec("approveBatch (2nd vote: certifies and mints)", o.connect(c2).approveBatch(1, 100, until, HASH));

        const stockUntil = (await ethers.provider.getBlock("latest"))!.timestamp + 7 * 86400;
        await rec("attestStock (warehouse confirms the stock)", o.connect(warehouse).attestStock(1, 100, stockUntil, HASH));

        const dispatch = async (name: string, amount: number) => {
            const receipt = await (await o.connect(manufacturer).dispatchPiece(1, amount, transporter.address, 1)).wait();
            rows.push([name, Number(receipt.gasUsed)]);
            for (const log of receipt.logs) { try { const p = ledger.interface.parseLog(log); if (p?.name === "PieceDispatched") return p.args[0] as bigint; } catch {} }
            throw new Error("no piece id");
        };
        const typed = { name: "MaterialPassportDelivery", version: "1", chainId: (await ethers.provider.getNetwork()).chainId, verifyingContract: await receipts.getAddress() };
        const TYPES = { Receipt: [{ name: "pieceId", type: "uint256" }, { name: "amount", type: "uint256" }, { name: "signedAt", type: "uint48" }] };

        const a = await dispatch("dispatchPiece (1st piece)", 10);
        const a2 = await dispatch("dispatchPiece (next piece)", 10);
        await rec("logTransport", o.connect(transporter).logTransport(a, HASH));
        await rec("confirmDelivery", o.connect(transporter).confirmDelivery(a, HASH));
        await rec("acceptDelivery", o.connect(builder).acceptDelivery(a, HASH));
        await rec("installPiece", o.connect(builder).installPiece(a, HASH));
        const signedAt = (await ethers.provider.getBlock("latest"))!.timestamp;
        const sig = await builder.signTypedData(typed, TYPES, { pieceId: a2, amount: 10n, signedAt });
        await rec("confirmDeliveryWithReceipt (delivery + acceptance)", o.connect(transporter).confirmDeliveryWithReceipt(a2, signedAt, sig));
        await rec("installPiece (after receipt)", o.connect(builder).installPiece(a2, HASH));
        const b = await dispatch("dispatchPiece (for dispute)", 10);
        await (await o.connect(transporter).confirmDelivery(b, HASH)).wait();
        await rec("disputeDelivery", o.connect(builder).disputeDelivery(b, HASH));
        await rec("resolveDispute (return)", o.connect(admin).resolveDispute(b, false, HASH));
        await rec("reclaimReturned", o.connect(manufacturer).reclaimReturned(b));
        const c = await dispatch("dispatchPiece (for timeout)", 10);
        await (await o.connect(transporter).confirmDelivery(c, HASH)).wait();
        await ethers.provider.send("evm_increaseTime", [3700]); await ethers.provider.send("evm_mine", []);
        await rec("acceptByTimeout", o.connect(transporter).acceptByTimeout(c));
        const d = await dispatch("dispatchPiece (for expiry)", 10);
        await (await o.connect(transporter).confirmDelivery(d, HASH)).wait();
        await (await o.connect(builder).disputeDelivery(d, HASH)).wait();
        await ethers.provider.send("evm_increaseTime", [15 * 86400]); await ethers.provider.send("evm_mine", []);
        await rec("expireDispute", o.connect(admin).expireDispute(d));
        await rec("revokeBatch", o.connect(admin).revokeBatch(1, HASH));

        console.log("\nPART 2. The real system (ERC-3525 token + ledger + orchestrator), gas per operation\n");
        for (const [name, gas] of rows) console.log(name.padEnd(54) + fmt(gas));
        console.log("");
    });
});