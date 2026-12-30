import { expect } from "chai";
import { network } from "hardhat";
import { attestStock, deploySystem, roleId } from "../../scripts/lib/deploySystem.js";

const { ethers } = await network.create();
const ORCHESTRATOR_ROLE = ethers.id("ORCHESTRATOR_ROLE");
const HASH = ethers.id("some document");
const DAY = 24 * 3600;

async function now(): Promise<number> {
    return (await ethers.provider.getBlock("latest"))!.timestamp;
}

async function workers() {
    const [admin, orchestrator, builder, manufacturer, stranger, a1, a2, a3] = await ethers.getSigners();
    const registry = await ethers.deployContract("ActorRegistry", [admin.address]);
    await registry.grantRole(ORCHESTRATOR_ROLE, orchestrator.address);
    const r = await registry.getAddress();
    return { admin, orchestrator, builder, manufacturer, stranger, a1, a2, a3, registry, r };
}

describe("BuildingRegistry (error paths)", function () {
    it("does not accept the zero address as an owner", async function () {
        const w = await workers();
        const buildings = await ethers.deployContract("BuildingRegistry", [w.r]);

        await expect(
            buildings.connect(w.orchestrator).registerBuilding(ethers.ZeroAddress, HASH),
        ).to.be.revertedWithCustomError(buildings, "ZeroAddress");
    });

    it("reports an unknown building clearly, and exists() tells the truth", async function () {
        const w = await workers();
        const buildings = await ethers.deployContract("BuildingRegistry", [w.r]);

        await expect(buildings.ownerOf(99)).to.be.revertedWithCustomError(buildings, "BuildingNotFound");
        expect(await buildings.exists(1)).to.equal(false);

        await buildings.connect(w.orchestrator).registerBuilding(w.builder.address, HASH);
        expect(await buildings.ownerOf(1)).to.equal(w.builder.address);
        expect(await buildings.exists(1)).to.equal(true);
    });
});

describe("EnvironmentalRegistry (error paths)", function () {
    const GWP = ethers.id("GWP_TOTAL");
    const WATER = ethers.id("WATER_USE");
    const UNIT = ethers.encodeBytes32String("gCO2e");
    let w: any, env: any;

    beforeEach(async function () {
        w = await workers();
        env = await ethers.deployContract("EnvironmentalRegistry", [w.r]);
        await env.connect(w.orchestrator).defineIndicator("GWP_TOTAL", UNIT);
    });

    const record = (ids: string[], values: bigint[], until: number, batchId = 1) =>
        env.connect(w.orchestrator).recordMeasurements(batchId, ids, values, until, w.stranger.address, HASH);

    it("refuses an empty name, a zero unit and a second definition of the same indicator", async function () {
        await expect(env.connect(w.orchestrator).defineIndicator("", UNIT)).to.be.revertedWithCustomError(env, "EmptyName");
        await expect(
            env.connect(w.orchestrator).defineIndicator("X", ethers.ZeroHash),
        ).to.be.revertedWithCustomError(env, "ZeroUnit");
        await expect(
            env.connect(w.orchestrator).defineIndicator("GWP_TOTAL", UNIT),
        ).to.be.revertedWithCustomError(env, "IndicatorAlreadyDefined");
    });

    it("refuses an empty list, lists of different length and a validity in the past", async function () {
        const until = (await now()) + DAY;

        await expect(record([], [], until)).to.be.revertedWithCustomError(env, "EmptyList");
        await expect(record([GWP], [1n, 2n], until)).to.be.revertedWithCustomError(env, "ListsDoNotMatch");
        await expect(record([GWP], [1n], (await now()) - 10)).to.be.revertedWithCustomError(env, "ValidityInThePast");
    });

    it("refuses an indicator that is not in the catalog", async function () {
        await expect(record([WATER], [1n], (await now()) + DAY)).to.be.revertedWithCustomError(env, "UnknownIndicator");
    });

    it("refuses a second active measurement, but allows a new one after a revoke or after expiry", async function () {
        const until = (await now()) + DAY;
        await record([GWP], [100n], until);
        expect(await env.isValid(1, GWP)).to.equal(true);

        await expect(record([GWP], [200n], until)).to.be.revertedWithCustomError(env, "MeasurementAlreadyActive");

        // after a revoke a new measurement is possible
        await env.connect(w.orchestrator).revokeMeasurement(1, GWP, w.stranger.address, HASH);
        expect(await env.isValid(1, GWP)).to.equal(false);
        await record([GWP], [200n], (await now()) + DAY);
        expect((await env.measurements(1, GWP)).value).to.equal(200n);

        // after the expiry a new measurement is possible too
        await ethers.provider.send("evm_increaseTime", [2 * DAY]);
        await ethers.provider.send("evm_mine", []);
        expect(await env.isValid(1, GWP)).to.equal(false);
        await record([GWP], [300n], (await now()) + DAY);
        expect((await env.measurements(1, GWP)).value).to.equal(300n);
    });

    it("can not revoke a measurement that is not active", async function () {
        // never recorded
        await expect(
            env.connect(w.orchestrator).revokeMeasurement(1, GWP, w.stranger.address, HASH),
        ).to.be.revertedWithCustomError(env, "MeasurementNotActive");

        // already revoked
        await record([GWP], [100n], (await now()) + DAY);
        await env.connect(w.orchestrator).revokeMeasurement(1, GWP, w.stranger.address, HASH);
        await expect(
            env.connect(w.orchestrator).revokeMeasurement(1, GWP, w.stranger.address, HASH),
        ).to.be.revertedWithCustomError(env, "MeasurementNotActive");
    });
});

describe("WebProofVerifier (the set of attestors and the threshold)", function () {
    let w: any, verifier: any;

    beforeEach(async function () {
        w = await workers();
        verifier = await ethers.deployContract("WebProofVerifier", [w.r, 2]);
    });

    it("the threshold can not be zero at deployment", async function () {
        await expect(ethers.deployContract("WebProofVerifier", [w.r, 0])).to.be.revertedWithCustomError(
            verifier,
            "BadThreshold",
        );
    });

    it("only the admin manages the attestors and the threshold", async function () {
        await expect(verifier.connect(w.stranger).addAttestor(w.a1.address)).to.be.revertedWithCustomError(verifier, "NotAdmin");
        await expect(verifier.connect(w.stranger).removeAttestor(w.a1.address)).to.be.revertedWithCustomError(verifier, "NotAdmin");
        await expect(verifier.connect(w.stranger).setThreshold(1)).to.be.revertedWithCustomError(verifier, "NotAdmin");
    });

    it("adds an attestor once, and emits events", async function () {
        await expect(verifier.connect(w.admin).addAttestor(w.a1.address))
            .to.emit(verifier, "AttestorAdded")
            .withArgs(w.a1.address);
        expect(await verifier.isAttestor(w.a1.address)).to.equal(true);
        expect(await verifier.attestorCount()).to.equal(1n);

        await expect(verifier.connect(w.admin).addAttestor(w.a1.address)).to.be.revertedWithCustomError(
            verifier,
            "AlreadyAttestor",
        );
    });

    it("removes only an attestor, and never below the threshold", async function () {
        await expect(verifier.connect(w.admin).removeAttestor(w.a1.address)).to.be.revertedWithCustomError(
            verifier,
            "NotAnAttestor",
        );

        await verifier.connect(w.admin).addAttestor(w.a1.address);
        await verifier.connect(w.admin).addAttestor(w.a2.address);
        // two attestors and the threshold is 2: removing one would leave 1 < 2
        await expect(verifier.connect(w.admin).removeAttestor(w.a1.address)).to.be.revertedWithCustomError(
            verifier,
            "BadThreshold",
        );

        await verifier.connect(w.admin).addAttestor(w.a3.address);
        await expect(verifier.connect(w.admin).removeAttestor(w.a1.address))
            .to.emit(verifier, "AttestorRemoved")
            .withArgs(w.a1.address);
        expect(await verifier.isAttestor(w.a1.address)).to.equal(false);
        expect(await verifier.attestorCount()).to.equal(2n);
    });

    it("the threshold is between 1 and the number of attestors", async function () {
        await verifier.connect(w.admin).addAttestor(w.a1.address);
        await verifier.connect(w.admin).addAttestor(w.a2.address);

        await expect(verifier.connect(w.admin).setThreshold(0)).to.be.revertedWithCustomError(verifier, "BadThreshold");
        await expect(verifier.connect(w.admin).setThreshold(3)).to.be.revertedWithCustomError(verifier, "BadThreshold");

        await expect(verifier.connect(w.admin).setThreshold(1)).to.emit(verifier, "ThresholdChanged").withArgs(1);
        expect(await verifier.threshold()).to.equal(1n);
    });
});

describe("BatchLedger.createBatch and the orchestrator (extra refusals)", function () {
    it("the ledger does not accept the zero address as a manufacturer", async function () {
        const w = await workers();
        const ledger = await ethers.deployContract("BatchLedger", [w.r, 2, 500]);
        await ledger.connect(w.orchestrator).recordRawMaterial(w.a1.address, HASH);

        await expect(
            ledger.connect(w.orchestrator).createBatch(ethers.ZeroAddress, 1, 100n, HASH),
        ).to.be.revertedWithCustomError(ledger, "ZeroAddress");
    });

    async function system() {
        const [admin, miner, manufacturer, c1, c2, transporter, builder, warehouse, otherManufacturer] = await ethers.getSigners();
        const sys = await deploySystem(ethers, admin, {
            baseURI: "https://passport.example/", requiredVotes: 2, acceptanceWindow: 3600, attestorThreshold: 2,
        });
        const { registry, orchestrator } = sys;
        for (const [role, who] of [
            ["MINER_ROLE", miner], ["MANUFACTURER_ROLE", manufacturer], ["MANUFACTURER_ROLE", otherManufacturer],
            ["BUILDER_ROLE", builder], ["TRANSPORTER_ROLE", transporter], ["CERTIFIER_ROLE", c1],
            ["CERTIFIER_ROLE", c2], ["WAREHOUSE_ROLE", warehouse],
        ] as const) await (await registry.grantRole(roleId(ethers, role), who.address)).wait();
        await (await orchestrator.connect(builder).registerBuilding(HASH)).wait();
        await (await orchestrator.connect(miner).recordRawMaterial(HASH)).wait();
        await (await orchestrator.connect(manufacturer).proposeBatch(1, 100, HASH)).wait();
        return { ...sys, admin, manufacturer, otherManufacturer, c1, c2, transporter, builder, warehouse };
    }

    it("only the manufacturer of the batch can take back a returned piece", async function () {
        const s = await system();
        const o = s.orchestrator;
        const until = (await now()) + 3 * 365 * DAY;
        await (await o.connect(s.c1).approveBatch(1, 100, until, HASH)).wait();
        await (await o.connect(s.c2).approveBatch(1, 100, until, HASH)).wait();
        await attestStock(ethers, o.connect(s.warehouse), 1, 100);

        const receipt = await (await o.connect(s.manufacturer).dispatchPiece(1, 30, s.transporter.address, 1)).wait();
        const pieceId = receipt.logs
            .map((l: any) => { try { return s.ledger.interface.parseLog(l); } catch { return null; } })
            .find((e: any) => e?.name === "PieceDispatched").args.pieceId;
        await (await o.connect(s.transporter).confirmDelivery(pieceId, HASH)).wait();
        await (await o.connect(s.builder).disputeDelivery(pieceId, HASH)).wait();
        await (await o.connect(s.admin).resolveDispute(pieceId, false, HASH)).wait();

        // another manufacturer (with the right role) is not the manufacturer of this batch
        await expect(o.connect(s.otherManufacturer).reclaimReturned(pieceId)).to.be.revertedWithCustomError(
            o,
            "NotBatchManufacturer",
        );
        await o.connect(s.manufacturer).reclaimReturned(pieceId); // the right one can
    });

    it("web-proof data needs a certified batch", async function () {
        const s = await system(); // the batch exists, but it is only Proposed
        const proof = {
            batchId: 1, indicatorIds: [ethers.id("GWP_TOTAL")], values: [1n], validUntil: (await now()) + DAY,
            sourceHash: HASH, evidenceHash: HASH, issuedAt: await now(), deadline: (await now()) + DAY,
        };

        await expect(
            s.orchestrator.connect(s.manufacturer).recordAttestedEnvironmentalData(proof, []),
        ).to.be.revertedWithCustomError(s.orchestrator, "BatchNotCertified");
    });
});