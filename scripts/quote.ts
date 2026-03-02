import { ethers } from "hardhat";

const main = async () => {
  const USDCAddress = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
  const DAIAddress = "0x6B175474E89094C44Da98b954EedeAC495271d0F";
  const UNIRouter = "0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D";
  // USDC/DAI pair: token0 = DAI (lower addr), token1 = USDC (higher addr)
  const USDCDAIPair = "0xAE461cA67B15dc8dc81CE7615e0320dA1A9aB8D5";

  const routerContract = await ethers.getContractAt("IUniswapV2Router", UNIRouter);

  // Fetch live reserves from the pair (no signer needed — view function)
  const pairABI = ["function getReserves() view returns (uint112 reserve0, uint112 reserve1, uint32 blockTimestampLast)"];
  const pairContract = new ethers.Contract(USDCDAIPair, pairABI, ethers.provider);
  const [reserve0, reserve1] = await pairContract.getReserves();
  // reserve0 = DAI, reserve1 = USDC (tokens sorted by address)

  console.log("USDC/DAI Pair Reserves:");
  console.log("  reserve0 (DAI):", ethers.formatUnits(reserve0, 18));
  console.log("  reserve1 (USDC):", ethers.formatUnits(reserve1, 6));

  // quote: given 1000 USDC in (tokenA = USDC), how much DAI proportionally?
  // Uses reserveA = USDC = reserve1, reserveB = DAI = reserve0
  const amountUSDCIn = ethers.parseUnits("1000", 6);
  const amountDAIOut = await routerContract.quote(amountUSDCIn, reserve1, reserve0);

  console.log("\nquote(1000 USDC, reserveUSDC, reserveDAI):");
  console.log("  DAI equivalent (no fee):", ethers.formatUnits(amountDAIOut, 18));
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
