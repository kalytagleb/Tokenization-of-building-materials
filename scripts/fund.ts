import { network } from "hardhat";

const connection = await network.create();
const { ethers } = connection;
const [admin, ...companies] = await ethers.getSigners();

const amount = ethers.parseEther(process.env.AMOUNT ?? "0.02");

console.log(`Network: ${connection.networkName}`);
console.log(`Admin balance: ${ethers.formatEther(await ethers.provider.getBalance(admin.address))} ETH`);
console.log(`Sending ${ethers.formatEther(amount)} ETH to each of ${companies.length} accounts\n`);

for (const company of companies) {
  const balance = await ethers.provider.getBalance(company.address);
  if (balance >= amount) {
    console.log(`skip ${company.address} (already has ${ethers.formatEther(balance)} ETH)`);
    continue;
  }
  const receipt = await (await admin.sendTransaction({ to: company.address, value: amount - balance })).wait();
  console.log(`sent ${company.address}  tx ${receipt!.hash}`);
}
console.log("\nDone. Run scripts/check-signers.ts to check.");