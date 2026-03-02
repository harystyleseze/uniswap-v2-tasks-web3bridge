import { ethers } from "hardhat";

const main = async () => {
  const USDCAddress = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
  const DAIAddress = "0x6B175474E89094C44Da98b954EedeAC495271d0F";
  const UNIRouter = "0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D";

  const routerContract = await ethers.getContractAt("IUniswapV2Router", UNIRouter);

  // getAmountsOut: given 1000 USDC in, what are the amounts at each hop along [USDC → DAI]?
  const amountUSDCIn = ethers.parseUnits("1000", 6);
  const path = [USDCAddress, DAIAddress];

  const amounts = await routerContract.getAmountsOut(amountUSDCIn, path);

  console.log("getAmountsOut(1000 USDC, [USDC, DAI]):");
  console.log("  amounts[0] USDC in:", ethers.formatUnits(amounts[0], 6));
  console.log("  amounts[1] DAI out:", ethers.formatUnits(amounts[1], 18));
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
