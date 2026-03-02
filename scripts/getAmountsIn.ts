import { ethers } from "hardhat";

const main = async () => {
  const USDCAddress = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
  const DAIAddress = "0x6B175474E89094C44Da98b954EedeAC495271d0F";
  const UNIRouter = "0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D";

  const routerContract = await ethers.getContractAt("IUniswapV2Router", UNIRouter);

  // getAmountsIn: to receive exactly 1000 DAI out, what input is needed at each hop along [USDC → DAI]?
  const amountDAIOut = ethers.parseUnits("1000", 18);
  const path = [USDCAddress, DAIAddress];

  const amounts = await routerContract.getAmountsIn(amountDAIOut, path);

  console.log("getAmountsIn(1000 DAI out, [USDC, DAI]):");
  console.log("  amounts[0] USDC needed:", ethers.formatUnits(amounts[0], 6));
  console.log("  amounts[1] DAI out:", ethers.formatUnits(amounts[1], 18));
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
