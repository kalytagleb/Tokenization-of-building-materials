import { Wallet, verifyTypedData } from "ethers";
import { PROOF_TYPES, assemble, attest, configFromEnv, domainOf } from "./lib/attestor.js";

const cfg = configFromEnv();
const chain = { chainId: 31337, verifyingContract: "0x00000000000000000000000000000000000000AA" };

const attestors = [Wallet.createRandom(), Wallet.createRandom()];

const results = [];
for (const a of attestors) {
  results.push(await attest(cfg, a, 1, chain)); 
}

const { proof, signatures } = assemble(results);
console.log("Facts:", {
  ...results[0].facts,
  gwpTotal: results[0].facts.gwpTotal.toString(),
  waterUse: results[0].facts.waterUse.toString(),
});
console.log("Digest:", results[0].digest);

for (const s of signatures) {
  const who = verifyTypedData(domainOf(chain), PROOF_TYPES, proof, s);
  console.log("Signature recovers to:", who);
}
console.log("Expected signers:", attestors.map((a) => a.address).sort());
console.log("OK");