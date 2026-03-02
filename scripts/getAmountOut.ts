import { ethers } from "hardhat";

const main = async () => {
  const UNIRouter = "0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D";
  // USDC/DAI pair
  // token0 = DAI (lower addr), token1 = USDC (higher addr)
  const USDCDAIPair = "0xAE461cA67B15dc8dc81CE7615e0320dA1A9aB8D5";

  const routerContract = await ethers.getContractAt("IUniswapV2Router", UNIRouter);

  // Fetch live reserves from the pair (Dont need a signer — view function)
  const pairABI = ["function getReserves() view returns (uint112 reserve0, uint112 reserve1, uint32 blockTimestampLast)"];
  const pairContract = new ethers.Contract(USDCDAIPair, pairABI, ethers.provider);
  
  // reserve0 = DAI, reserve1 = USDC
  // tokens sorted by address
  const [reserve0, reserve1] = await pairContract.getReserves();


  console.log("USDC/DAI Pair Reserves:");
  console.log("  reserve0 (DAI):", ethers.formatUnits(reserve0, 18));
  console.log("  reserve1 (USDC):", ethers.formatUnits(reserve1, 6));

  // getAmountOut: given exactly 1000 USDC in, how much DAI out after the 0.3% fee?
  // reserveIn = USDC = reserve1, reserveOut = DAI = reserve0
  const amountUSDCIn = ethers.parseUnits("1000", 6);
  const amountDAIOut = await routerContract.getAmountOut(amountUSDCIn, reserve1, reserve0);

  console.log("\ngetAmountOut(1000 USDC in, reserveUSDC, reserveDAI):");
  console.log("  DAI out (after 0.3% fee):", ethers.formatUnits(amountDAIOut, 18));
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
