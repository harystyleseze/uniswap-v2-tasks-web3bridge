const helpers = require("@nomicfoundation/hardhat-network-helpers");
import { ethers } from "hardhat";

const main = async () => {
  const USDCAddress = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
  const WETHAddress = "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2";
  const UNIRouter = "0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D";
  const WhaleAddress = "0xf584f8728b874a6a5c7a8d4d387c9aae9172d621"; // Has USDC + ETH

  await helpers.impersonateAccount(WhaleAddress);
  const impersonatedSigner = await ethers.getSigner(WhaleAddress);

  const usdcContract = await ethers.getContractAt("IERC20", USDCAddress, impersonatedSigner);
  const routerContract = await ethers.getContractAt("IUniswapV2Router", UNIRouter, impersonatedSigner);

  // Swap at most 800 USDC for exactly 0.3 ETH
  const amountETHOut = ethers.parseEther("0.3");
  const amountUSDCMax = ethers.parseUnits("800", 6);
  const path = [USDCAddress, WETHAddress];
  const deadline = Math.floor(Date.now() / 1000) + 60 * 10;

  const usdcBefore = await usdcContract.balanceOf(impersonatedSigner.address);
  const ethBefore = await ethers.provider.getBalance(impersonatedSigner.address);

  console.log("================BEFORE=================");
  console.log("USDC balance before:", ethers.formatUnits(usdcBefore, 6));
  console.log("ETH balance before:", ethers.formatEther(ethBefore));

  // Approve USDC for router (up to max)
  await (await usdcContract.approve(UNIRouter, amountUSDCMax)).wait();

  const tx = await routerContract.swapTokensForExactETH(
    amountETHOut,
    amountUSDCMax,
    path,
    impersonatedSigner.address,
    deadline
  );
  await tx.wait();

  const usdcAfter = await usdcContract.balanceOf(impersonatedSigner.address);
  const ethAfter = await ethers.provider.getBalance(impersonatedSigner.address);

  console.log("================AFTER=================");
  console.log("USDC balance after:", ethers.formatUnits(usdcAfter, 6));
  console.log("ETH balance after:", ethers.formatEther(ethAfter));

  console.log("=================DIFFERENCES======================");
  console.log("USDC spent:", ethers.formatUnits(usdcBefore - usdcAfter, 6));
  console.log("ETH received (net of gas):", ethers.formatEther(ethAfter - ethBefore));
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
