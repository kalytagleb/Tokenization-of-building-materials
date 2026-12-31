import hardhatToolboxMochaEthersPlugin from "@nomicfoundation/hardhat-toolbox-mocha-ethers";
import { configVariable, defineConfig } from "hardhat/config";

const SEPOLIA_KEYS = [
  "SEPOLIA_PRIVATE_KEY", 
  "SEPOLIA_KEY_MINER", 
  "SEPOLIA_KEY_MANUFACTURER", 
  "SEPOLIA_KEY_CERTIFIER_A", 
  "SEPOLIA_KEY_CERTIFIER_B", 
  "SEPOLIA_KEY_CERTIFIER_C", 
  "SEPOLIA_KEY_TRANSPORTER", 
  "SEPOLIA_KEY_BUILDER", 
  "SEPOLIA_KEY_VERIFIER", 
  "SEPOLIA_KEY_WAREHOUSE",
  "SEPOLIA_KEY_ATT1",
  "SEPOLIA_KEY_ATT2",
  "SEPOLIA_KEY_ATT3",
]

export default defineConfig({
  plugins: [hardhatToolboxMochaEthersPlugin],
  solidity: {
    profiles: {
      default: {
        version: "0.8.34",
        settings: {optimizer: {enabled: true, runs: 200}},
      },
      production: {
        version: "0.8.34",
        settings: {
          optimizer: {
            enabled: true,
            runs: 200,
          },
        },
      },
    },
  },
  networks: {
    hardhatMainnet: {
      type: "edr-simulated",
      chainType: "l1",
    },
    hardhatOp: {
      type: "edr-simulated",
      chainType: "op",
    },
    sepolia: {
      type: "http",
      chainType: "l1",
      url: configVariable("SEPOLIA_RPC_URL"),
      accounts: SEPOLIA_KEYS.map((name) => configVariable(name)),
      gasMultiplier: 1.3,
    },
  },
});
