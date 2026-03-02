const helpers = require("@nomicfoundation/hardhat-network-helpers");
import { ethers } from "hardhat";

// Strategy: use hardhat account[0] (known private key → can sign typed data).
// The whale transfers DAI to account[0]; account[0] calls addLiquidityETH (it already has ETH),
// then signs an EIP-2612 permit for the LP token, and calls removeLiquidityETHWithPermit
// — no explicit LP approve() needed.
const main = async () => {
  const DAIAddress = "0x6B175474E89094C44Da98b954EedeAC495271d0F";
  const UNIRouter = "0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D";
  const DAIWETHPair = "0xA478c2975Ab1Ea89e8196811F51A7B7Ade33eB11";
  const WhaleAddress = "0x28C6c06298d514Db089934071355E5743bf21d60"; // Binance 14 (has DAI)

  // hardhat account[0] has a known private key → signTypedData works
  const [testSigner] = await ethers.getSigners();

  // Impersonate whale to fund test account with DAI
  await helpers.impersonateAccount(WhaleAddress);
  const whaleSigner = await ethers.getSigner(WhaleAddress);
  const daiAsWhale = await ethers.getContractAt("IERC20", DAIAddress, whaleSigner);

  const amountDAI = ethers.parseUnits("1000", 18);
  await (await daiAsWhale.transfer(testSigner.address, amountDAI)).wait();

  // Now operate as the test signer (has DAI from whale + ETH from hardhat defaults)
  const daiContract = await ethers.getContractAt("IERC20", DAIAddress, testSigner);
  const lpContract = await ethers.getContractAt("IERC20", DAIWETHPair, testSigner);
  const routerContract = await ethers.getContractAt("IUniswapV2Router", UNIRouter, testSigner);

  const deadline = Math.floor(Date.now() / 1000) + 60 * 10;
  const amountTokenMin = ethers.parseUnits("900", 18);
  const amountETHMin = ethers.parseEther("0.45");

  // --- BEFORE ---
  const daiBefore = await daiContract.balanceOf(testSigner.address);
  const ethBefore = await ethers.provider.getBalance(testSigner.address);
  const lpBefore = await lpContract.balanceOf(testSigner.address);

  console.log("================BEFORE=================");
  console.log("DAI balance:", ethers.formatUnits(daiBefore, 18));
  console.log("ETH balance:", ethers.formatEther(ethBefore));
  console.log("LP balance:", ethers.formatEther(lpBefore));

  // Approve DAI and add liquidity ETH to obtain LP tokens
  await (await daiContract.approve(UNIRouter, amountDAI)).wait();

  const addTx = await routerContract.addLiquidityETH(
    DAIAddress, amountDAI,
    amountTokenMin, amountETHMin,
    testSigner.address, deadline,
    { value: ethers.parseEther("0.5") }
  );
  await addTx.wait();

  const lpAfterAdd = await lpContract.balanceOf(testSigner.address);
  const lpAmount = lpAfterAdd - lpBefore;

  console.log("LP tokens obtained from addLiquidityETH:", ethers.formatEther(lpAmount));

  // Build EIP-2612 permit signature — no LP approve() needed
  // The pair's DOMAIN_SEPARATOR was computed on mainnet (chainId = 1) at deployment.
  // We sign with chainId 1 to match the stored DOMAIN_SEPARATOR on the forked chain.
  const pairABI = ["function nonces(address owner) view returns (uint256)"];
  const pairWithNonces = new ethers.Contract(DAIWETHPair, pairABI, ethers.provider);
  const nonce = await pairWithNonces.nonces(testSigner.address);

  const domain = {
    name: "Uniswap V2",
    version: "1",
    chainId: 1, // mainnet chainId stored in the pair's DOMAIN_SEPARATOR
    verifyingContract: DAIWETHPair,
  };

  const types = {
    Permit: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
      { name: "value", type: "uint256" },
      { name: "nonce", type: "uint256" },
      { name: "deadline", type: "uint256" },
    ],
  };

  const permitValues = {
    owner: testSigner.address,
    spender: UNIRouter,
    value: lpAmount,
    nonce: nonce,
    deadline: BigInt(deadline),
  };

  const sig = await testSigner.signTypedData(domain, types, permitValues);
  const { v, r, s } = ethers.Signature.from(sig);

  // Remove liquidity using the permit — router calls permit() internally, no prior approve needed
  const removeTx = await routerContract.removeLiquidityETHWithPermit(
    DAIAddress, lpAmount,
    amountTokenMin, amountETHMin,
    testSigner.address, deadline,
    false, // approveMax
    v, r, s
  );
  await removeTx.wait();

  const daiAfter = await daiContract.balanceOf(testSigner.address);
  const ethAfter = await ethers.provider.getBalance(testSigner.address);
  const lpAfterRemove = await lpContract.balanceOf(testSigner.address);

  console.log("================AFTER REMOVE=================");
  console.log("DAI balance:", ethers.formatUnits(daiAfter, 18));
  console.log("ETH balance:", ethers.formatEther(ethAfter));
  console.log("LP balance:", ethers.formatEther(lpAfterRemove));

  console.log("=================DIFFERENCES (vs before add)====================");
  console.log("Net DAI change:", ethers.formatUnits(daiAfter - daiBefore, 18));
  console.log("Net ETH change (incl gas):", ethers.formatEther(ethAfter - ethBefore));
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
