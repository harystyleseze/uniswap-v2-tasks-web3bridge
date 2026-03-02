import { ethers } from "hardhat";

const main = async () => {
  const UNIRouter = "0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D";
  // USDC/DAI pair
  // token0 = DAI (lower addr), token1 = USDC (higher addr)
  const USDCDAIPair = "0xAE461cA67B15dc8dc81CE7615e0320dA1A9aB8D5";

  const routerContract = await ethers.getContractAt("IUniswapV2Router", UNIRouter);

  // Fetch live reserves from the pair (No need for signer — view function)
  const pairABI = ["function getReserves() view returns (uint112 reserve0, uint112 reserve1, uint32 blockTimestampLast)"];
  const pairContract = new ethers.Contract(USDCDAIPair, pairABI, ethers.provider);

  // reserve0 = DAI, reserve1 = USDC
  // tokens sorted by address
  const [reserve0, reserve1] = await pairContract.getReserves();

  console.log("USDC/DAI Pair Reserves:");
  console.log("  reserve0 (DAI):", ethers.formatUnits(reserve0, 18));
  console.log("  reserve1 (USDC):", ethers.formatUnits(reserve1, 6));

  // getAmountIn: to receive exactly 1000 DAI out, how much USDC must be put in?
  // reserveIn = USDC = reserve1, reserveOut = DAI = reserve0
  const amountDAIOut = ethers.parseUnits("1000", 18);
  const amountUSDCIn = await routerContract.getAmountIn(amountDAIOut, reserve1, reserve0);

  console.log("\ngetAmountIn(1000 DAI out, reserveUSDC, reserveDAI):");
  console.log("  USDC needed (incl 0.3% fee):", ethers.formatUnits(amountUSDCIn, 6));
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
