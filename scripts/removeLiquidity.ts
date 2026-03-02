const helpers = require("@nomicfoundation/hardhat-network-helpers");
import { ethers } from "hardhat";

const main = async () => {
  const USDCAddress = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
  const DAIAddress = "0x6B175474E89094C44Da98b954EedeAC495271d0F";
  const UNIRouter = "0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D";
  const USDCDAIPair = "0xAE461cA67B15dc8dc81CE7615e0320dA1A9aB8D5";
  const WhaleAddress = "0x28C6c06298d514Db089934071355E5743bf21d60";

  await helpers.impersonateAccount(WhaleAddress);
  const impersonatedSigner = await ethers.getSigner(WhaleAddress);

  const usdcContract = await ethers.getContractAt("IERC20", USDCAddress, impersonatedSigner);
  const daiContract = await ethers.getContractAt("IERC20", DAIAddress, impersonatedSigner);
  const lpContract = await ethers.getContractAt("IERC20", USDCDAIPair, impersonatedSigner);
  const routerContract = await ethers.getContractAt("IUniswapV2Router", UNIRouter, impersonatedSigner);

  const amountUSDC = ethers.parseUnits("1000", 6);
  const amountDAI = ethers.parseUnits("1000", 18);
  const deadline = Math.floor(Date.now() / 1000) + 60 * 10;

  // --- BEFORE ADD ---
  const usdcBefore = await usdcContract.balanceOf(impersonatedSigner.address);
  const daiBefore = await daiContract.balanceOf(impersonatedSigner.address);
  const lpBefore = await lpContract.balanceOf(impersonatedSigner.address);

  const amountMinUSDC = ethers.parseUnits("900", 6);
  const amountMinDAI = ethers.parseUnits("900", 18);

  console.log("================BEFORE ADD===================");
  console.log("USDC balance:", ethers.formatUnits(usdcBefore, 6));
  console.log("DAI balance:", ethers.formatUnits(daiBefore, 18));
  console.log("LP balance:", ethers.formatEther(lpBefore));

  // Approve and add liquidity to obtain LP tokens
  await (await usdcContract.approve(UNIRouter, amountUSDC)).wait();
  await (await daiContract.approve(UNIRouter, amountDAI)).wait();

  const addTx = await routerContract.addLiquidity(
    USDCAddress, DAIAddress, amountUSDC, amountDAI,
    amountMinUSDC, amountMinDAI,
    impersonatedSigner.address, deadline
  );
  await addTx.wait();

  const lpAfterAdd = await lpContract.balanceOf(impersonatedSigner.address);
  const lpAmount = lpAfterAdd - lpBefore;

  console.log("===================AFTER ADD=================");
  console.log("USDC balance:", ethers.formatUnits(await usdcContract.balanceOf(impersonatedSigner.address), 6));
  console.log("DAI balance:", ethers.formatUnits(await daiContract.balanceOf(impersonatedSigner.address), 18));
  console.log("LP balance:", ethers.formatEther(lpAfterAdd));
  console.log("LP tokens obtained:", ethers.formatEther(lpAmount));

  // Approve LP tokens for router, then remove liquidity
  await (await lpContract.approve(UNIRouter, lpAmount)).wait();

  const removeTx = await routerContract.removeLiquidity(
    USDCAddress, DAIAddress, lpAmount,
    amountMinUSDC, amountMinDAI,
    impersonatedSigner.address, deadline
  );
  await removeTx.wait();

  const usdcAfterRemove = await usdcContract.balanceOf(impersonatedSigner.address);
  const daiAfterRemove = await daiContract.balanceOf(impersonatedSigner.address);
  const lpAfterRemove = await lpContract.balanceOf(impersonatedSigner.address);

  console.log("================AFTER REMOVE=================");
  console.log("USDC balance:", ethers.formatUnits(usdcAfterRemove, 6));
  console.log("DAI balance:", ethers.formatUnits(daiAfterRemove, 18));
  console.log("LP balance:", ethers.formatEther(lpAfterRemove));

  console.log("=================DIFFERENCES (vs before add)====================");
  console.log("Net USDC change:", ethers.formatUnits(usdcAfterRemove - usdcBefore, 6));
  console.log("Net DAI change:", ethers.formatUnits(daiAfterRemove - daiBefore, 18));
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
