const helpers = require("@nomicfoundation/hardhat-network-helpers");
import { ethers } from "hardhat";

const main = async () => {
  const DAIAddress = "0x6B175474E89094C44Da98b954EedeAC495271d0F";
  const UNIRouter = "0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D";
  const DAIWETHPair = "0xA478c2975Ab1Ea89e8196811F51A7B7Ade33eB11";
  // Can use token holder or actual whale like Binance 14 (this has DAI + ETH)
  const WhaleAddress = "0x28C6c06298d514Db089934071355E5743bf21d60";

  await helpers.impersonateAccount(WhaleAddress);
  const impersonatedSigner = await ethers.getSigner(WhaleAddress);

  const daiContract = await ethers.getContractAt("IERC20", DAIAddress, impersonatedSigner);
  const lpContract = await ethers.getContractAt("IERC20", DAIWETHPair, impersonatedSigner);
  const routerContract = await ethers.getContractAt("IUniswapV2Router", UNIRouter, impersonatedSigner);

  const amountDAI = ethers.parseUnits("1000", 18);
  const amountETH = ethers.parseEther("0.5");
  const deadline = Math.floor(Date.now() / 1000) + 60 * 10;

  // let's set slippage 10%
  const amountTokenMin = ethers.parseUnits("900", 18);
  const amountETHMin = ethers.parseEther("0.45");

  const daiBefore = await daiContract.balanceOf(impersonatedSigner.address);
  const ethBefore = await ethers.provider.getBalance(impersonatedSigner.address);
  const lpBefore = await lpContract.balanceOf(impersonatedSigner.address);

  console.log("================BEFORE=================");
  console.log("DAI balance before:", ethers.formatUnits(daiBefore, 18));
  console.log("ETH balance before:", ethers.formatEther(ethBefore));
  console.log("LP balance before:", ethers.formatEther(lpBefore));

  // Approve router to spend DAI
  await (await daiContract.approve(UNIRouter, amountDAI)).wait();

  const tx = await routerContract.addLiquidityETH(
    DAIAddress,
    amountDAI,
    amountTokenMin,
    amountETHMin,
    impersonatedSigner.address,
    deadline,
    { value: amountETH }
  );
  await tx.wait();

  const daiAfter = await daiContract.balanceOf(impersonatedSigner.address);
  const ethAfter = await ethers.provider.getBalance(impersonatedSigner.address);
  const lpAfter = await lpContract.balanceOf(impersonatedSigner.address);

  console.log("================AFTER=================");
  console.log("DAI balance after:", ethers.formatUnits(daiAfter, 18));
  console.log("ETH balance after:", ethers.formatEther(ethAfter));
  console.log("LP balance after:", ethers.formatEther(lpAfter));

  console.log("=================DIFFERENCES======================");
  console.log("DAI spent:", ethers.formatUnits(daiBefore - daiAfter, 18));
  console.log("ETH spent (incl gas):", ethers.formatEther(ethBefore - ethAfter));
  console.log("LP received:", ethers.formatEther(lpAfter - lpBefore));
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
