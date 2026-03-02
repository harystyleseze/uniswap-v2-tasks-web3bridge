const helpers = require("@nomicfoundation/hardhat-network-helpers");
import { ethers } from "hardhat";

const main = async () => {
  const DAIAddress = "0x6B175474E89094C44Da98b954EedeAC495271d0F";
  const UNIRouter = "0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D";
  const DAIWETHPair = "0xA478c2975Ab1Ea89e8196811F51A7B7Ade33eB11";
  const WhaleAddress = "0x28C6c06298d514Db089934071355E5743bf21d60";

  await helpers.impersonateAccount(WhaleAddress);
  const impersonatedSigner = await ethers.getSigner(WhaleAddress);

  const daiContract = await ethers.getContractAt("IERC20", DAIAddress, impersonatedSigner);
  const lpContract = await ethers.getContractAt("IERC20", DAIWETHPair, impersonatedSigner);
  const routerContract = await ethers.getContractAt("IUniswapV2Router", UNIRouter, impersonatedSigner);

  const amountDAI = ethers.parseUnits("1000", 18);
  const amountETH = ethers.parseEther("0.5");
  const deadline = Math.floor(Date.now() / 1000) + 60 * 10;
  const amountTokenMin = ethers.parseUnits("900", 18);
  const amountETHMin = ethers.parseEther("0.45");

  // --- BEFORE ADD ---
  const daiBefore = await daiContract.balanceOf(impersonatedSigner.address);
  const ethBefore = await ethers.provider.getBalance(impersonatedSigner.address);
  const lpBefore = await lpContract.balanceOf(impersonatedSigner.address);

  console.log("================BEFORE ADD=================");
  console.log("DAI balance:", ethers.formatUnits(daiBefore, 18));
  console.log("ETH balance:", ethers.formatEther(ethBefore));
  console.log("LP balance:", ethers.formatEther(lpBefore));

  // Approve DAI and add liquidity ETH to obtain LP tokens
  await (await daiContract.approve(UNIRouter, amountDAI)).wait();

  const addTx = await routerContract.addLiquidityETH(
    DAIAddress, amountDAI,
    amountTokenMin, amountETHMin,
    impersonatedSigner.address, deadline,
    { value: amountETH }
  );
  await addTx.wait();

  const lpAfterAdd = await lpContract.balanceOf(impersonatedSigner.address);
  const lpAmount = lpAfterAdd - lpBefore;
  const daiAfterAdd = await daiContract.balanceOf(impersonatedSigner.address);
  const ethAfterAdd = await ethers.provider.getBalance(impersonatedSigner.address);

  console.log("================AFTER ADD=================");
  console.log("DAI balance:", ethers.formatUnits(daiAfterAdd, 18));
  console.log("ETH balance:", ethers.formatEther(ethAfterAdd));
  console.log("LP balance:", ethers.formatEther(lpAfterAdd));
  console.log("LP tokens obtained:", ethers.formatEther(lpAmount));

  // Approve LP tokens for router, then remove liquidity ETH
  await (await lpContract.approve(UNIRouter, lpAmount)).wait();

  const removeTx = await routerContract.removeLiquidityETH(
    DAIAddress, lpAmount,
    amountTokenMin, amountETHMin,
    impersonatedSigner.address, deadline
  );
  await removeTx.wait();

  const daiAfterRemove = await daiContract.balanceOf(impersonatedSigner.address);
  const ethAfterRemove = await ethers.provider.getBalance(impersonatedSigner.address);
  const lpAfterRemove = await lpContract.balanceOf(impersonatedSigner.address);

  console.log("================AFTER REMOVE=================");
  console.log("DAI balance:", ethers.formatUnits(daiAfterRemove, 18));
  console.log("ETH balance:", ethers.formatEther(ethAfterRemove));
  console.log("LP balance:", ethers.formatEther(lpAfterRemove));

  console.log("=================DIFFERENCES (vs before add)====================");
  console.log("Net DAI change:", ethers.formatUnits(daiAfterRemove - daiBefore, 18));
  console.log("Net ETH change (incl gas):", ethers.formatEther(ethAfterRemove - ethBefore));
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
