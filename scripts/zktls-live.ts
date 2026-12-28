import {network} from "hardhat";
import { deploySystem, roleId } from "./lib/deploySystem.js";
import { assemble, attest, configFromEnv, indicatorId } from "./lib/attestor.js";

const {ethers} = await network.create();
const [admin, miner, manufacturer, certifier1, certifier2, certifier3, , builder, , att1, att2, att3] = await ethers.getSigners();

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

for (const [role, who] of [
    ["MINER_ROLE", miner], ["MANUFACTURER_ROLE", manufacturer], ["BUILDER_ROLE", builder],
    ["CERTIFIER_ROLE", certifier1], ["CERTIFIER_ROLE", certifier2], ["CERTIFIER_ROLE", certifier3],
] as const) await (await registry.grantRole(roleId(ethers, role), who.address)).wait();

const GWP = indicatorId("GWP_TOTAL");
const WATER = indicatorId("WATER_USE");
await (await orchestrator.connect(admin).defineIndicator("GWP_TOTAL", ethers.encodeBytes32String("gCO2e"))).wait();
await (await orchestrator.connect(admin).defineIndicator("WATER_USE", ethers.encodeBytes32String("l"))).wait();
await (await orchestrator.connect(miner).recordRawMaterial(HASH)).wait();
await (await orchestrator.connect(manufacturer).proposeBatch(1, 100, HASH)).wait();
const now = (await ethers.provider.getBlock("latest"))!.timestamp;
const until = now + 3 * 365 * 24 * 3600;
await (await orchestrator.connect(certifier1).approveBatch(1, 100, until, HASH)).wait();
await (await orchestrator.connect(certifier2).approveBatch(1, 100, until, HASH)).wait();
for (const a of [att1, att2, att3]) await (await webProof.connect(admin).addAttestor(a.address)).wait();

const cfg = configFromEnv();
const chain = {
    chainId: (await ethers.provider.getNetwork()).chainId,
    verifyingContract: await webProof.getAddress(),
};
const results = [];
for (const attestor of [att1, att2]) {
    results.push(await attest(cfg, attestor, 1, chain));
}
const { proof, signatures } = assemble(results);
const facts = results[0].facts;
console.log(`     source: https://${facts.serverName}/epd/${facts.declarationId}`);
console.log(`     GWP_TOTAL=${facts.gwpTotal}, WATER_USE=${facts.waterUse}`);

const receipt = await (await orchestrator.connect(manufacturer).recordAttestedEnvironmentalData(proof, signatures)).wait();
console.log(`     gas used: ${receipt!.gasUsed}`);

const gwp = await environment.measurements(1, GWP);
const water = await environment.measurements(1, WATER);
check("GWP_TOTAL on-chain equals the website value", gwp.recorded && gwp.value === facts.gwpTotal);
check("WATER_USE on-chain equals the website value", water.recorded && water.value === facts.waterUse);

const attested = await environment.queryFilter(environment.filters.MeasurementAttested());
check(
    "MeasurementAttested carries the source hash and the evidence hash digest",
    attested.length === 1 &&
        attested[0].args.sourceHash === facts.sourceHash &&
        attested[0].args.digest === results[0].digest,
);
check("the digest is marked as used", await webProof.used(results[0].digest));

console.log(failed === 0 ? "\nALL OK" : `\n${failed} CHECK(S) FAILED`);
process.exit(failed === 0 ? 0 : 1);