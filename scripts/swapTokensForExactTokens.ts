const helpers = require("@nomicfoundation/hardhat-network-helpers");
import { ethers } from "hardhat";

const main = async () => {
  const USDCAddress = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
  const DAIAddress = "0x6B175474E89094C44Da98b954EedeAC495271d0F";
  const UNIRouter = "0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D";
  const WhaleAddress = "0xf584f8728b874a6a5c7a8d4d387c9aae9172d621"; // Has USDC + ETH

  await helpers.impersonateAccount(WhaleAddress);
  const impersonatedSigner = await ethers.getSigner(WhaleAddress);

  const usdcContract = await ethers.getContractAt("IERC20", USDCAddress, impersonatedSigner);
  const daiContract = await ethers.getContractAt("IERC20", DAIAddress, impersonatedSigner);
  const routerContract = await ethers.getContractAt("IUniswapV2Router", UNIRouter, impersonatedSigner);

  // Swap at most 1050 USDC for exactly 1000 DAI
  const amountDAIOut = ethers.parseUnits("1000", 18);
  const amountUSDCMax = ethers.parseUnits("1050", 6);
  const path = [USDCAddress, DAIAddress];
  const deadline = Math.floor(Date.now() / 1000) + 60 * 10;

  const usdcBefore = await usdcContract.balanceOf(impersonatedSigner.address);
  const daiBefore = await daiContract.balanceOf(impersonatedSigner.address);

  console.log("================BEFORE=================");
  console.log("USDC balance before:", ethers.formatUnits(usdcBefore, 6));
  console.log("DAI balance before:", ethers.formatUnits(daiBefore, 18));

  // Approve USDC for router (up to max)
  await (await usdcContract.approve(UNIRouter, amountUSDCMax)).wait();

  const tx = await routerContract.swapTokensForExactTokens(
    amountDAIOut,
    amountUSDCMax,
    path,
    impersonatedSigner.address,
    deadline
  );
  await tx.wait();

  const usdcAfter = await usdcContract.balanceOf(impersonatedSigner.address);
  const daiAfter = await daiContract.balanceOf(impersonatedSigner.address);

  console.log("================AFTER=================");
  console.log("USDC balance after:", ethers.formatUnits(usdcAfter, 6));
  console.log("DAI balance after:", ethers.formatUnits(daiAfter, 18));

  console.log("=================DIFFERENCES======================");
  console.log("USDC spent:", ethers.formatUnits(usdcBefore - usdcAfter, 6));
  console.log("DAI received:", ethers.formatUnits(daiAfter - daiBefore, 18));
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
