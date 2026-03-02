const helpers = require("@nomicfoundation/hardhat-network-helpers");
import { ethers } from "hardhat";

const main = async () => {
  const USDCAddress = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
  const DAIAddress = "0x6B175474E89094C44Da98b954EedeAC495271d0F";
  const UNIRouter = "0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D";
  const USDCDAIPair = "0xAE461cA67B15dc8dc81CE7615e0320dA1A9aB8D5";
  const WhaleAddress = "0x28C6c06298d514Db089934071355E5743bf21d60"; // Binance 14 (has USDC + DAI)

  await helpers.impersonateAccount(WhaleAddress);
  const impersonatedSigner = await ethers.getSigner(WhaleAddress);

  const usdcContract = await ethers.getContractAt("IERC20", USDCAddress, impersonatedSigner);
  const daiContract = await ethers.getContractAt("IERC20", DAIAddress, impersonatedSigner);
  const lpContract = await ethers.getContractAt("IERC20", USDCDAIPair, impersonatedSigner);
  const routerContract = await ethers.getContractAt("IUniswapV2Router", UNIRouter, impersonatedSigner);

  // Let's set some parameters for adding liquidity
  const amountUSDC = ethers.parseUnits("1000", 6);
  const amountDAI = ethers.parseUnits("1000", 18);
  const deadline = Math.floor(Date.now() / 1000) + 60 * 10;
  // let's accept slippage of 10%
  const amountUSDCMin = ethers.parseUnits("900", 6);
  const amountDAIMin = ethers.parseUnits("900", 18); 

  const usdcBefore = await usdcContract.balanceOf(impersonatedSigner.address);
  const daiBefore = await daiContract.balanceOf(impersonatedSigner.address);
  const lpBefore = await lpContract.balanceOf(impersonatedSigner.address);

  console.log("================BEFORE=================");
  console.log("USDC balance before:", ethers.formatUnits(usdcBefore, 6));
  console.log("DAI balance before:", ethers.formatUnits(daiBefore, 18));
  console.log("LP balance before:", ethers.formatEther(lpBefore));

  // Approve router to spend USDC and DAI
  await (await usdcContract.approve(UNIRouter, amountUSDC)).wait();
  await (await daiContract.approve(UNIRouter, amountDAI)).wait();

  const tx = await routerContract.addLiquidity(
    USDCAddress,
    DAIAddress,
    amountUSDC,
    amountDAI,
    amountUSDCMin,
    amountDAIMin,
    impersonatedSigner.address,
    deadline
  );
  await tx.wait();

  const usdcAfter = await usdcContract.balanceOf(impersonatedSigner.address);
  const daiAfter = await daiContract.balanceOf(impersonatedSigner.address);
  const lpAfter = await lpContract.balanceOf(impersonatedSigner.address);

  console.log("================AFTER=================");
  console.log("USDC balance after:", ethers.formatUnits(usdcAfter, 6));
  console.log("DAI balance after:", ethers.formatUnits(daiAfter, 18));
  console.log("LP balance after:", ethers.formatEther(lpAfter));

  console.log("=================DIFFERENCES======================");
  console.log("USDC spent:", ethers.formatUnits(usdcBefore - usdcAfter, 6));
  console.log("DAI spent:", ethers.formatUnits(daiBefore - daiAfter, 18));
  console.log("LP received:", ethers.formatEther(lpAfter - lpBefore));
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
