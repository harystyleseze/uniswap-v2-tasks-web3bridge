const helpers = require("@nomicfoundation/hardhat-network-helpers");
import { ethers } from "hardhat";

const main = async() => {
    const USDCAddress = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
    const WETHAddress = "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2";
    const UNIRouter = "0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D";
    // Whale address who provides the Eth (Weth)
    const WhaleAddress = "0xf584f8728b874a6a5c7a8d4d387c9aae9172d621";

    // Impersonate the whale's acoount
    await helpers.impersonateAccount(WhaleAddress);
    const impersonatedSigner = await ethers.getSigner(WhaleAddress);

    // Get the USDC contract instance
    const UsdcContractInstance = await ethers.getContractAt(
        "IERC20",
        USDCAddress,
        impersonatedSigner
    );

    // Get the Uniswap Router contract instance
    const UniRouterContractInstance = await ethers.getContractAt(
        "IUniswapV2Router",
        UNIRouter,
        impersonatedSigner
    );

    // 1000 USDC with 6 decimals is what we want to collect when we deposite eth
    const amountUsdcOut = ethers.parseUnits("1000", 6);
    
    // Path - [deposite, get]
    const path = [WETHAddress, USDCAddress];

    // Set 10 minutes deadline - if it does not execute before this time, cancel/revert
    const deadline = Math.floor(Date.now() / 1000) + 60 * 10

    // We can check the Whales assets balances before we swap
    // Check USDC Balance - we have the contract instance already, use balanceOf
    // ERC20 token stores balances on the contract - so use balance of
    const WhalesUsdcBalanceBefore = await UsdcContractInstance.balanceOf(impersonatedSigner.address);

    // Check Eth Balance - 
    // Eth is native, so check using ethers provider get balance
    const WhalesWethBalanceBefore = await ethers.provider.getBalance(impersonatedSigner.address);

    // let's show logs for audit trails
    console.log("================BEFORE=================");

    console.log("WETH balance before swap", ethers.formatEther(WhalesWethBalanceBefore));
    console.log("USDC balance before swap", ethers.formatUnits(WhalesUsdcBalanceBefore, 6));

    // Now let's work on the transaction objects

    const transaction = await UniRouterContractInstance.swapETHForExactTokens(
        amountUsdcOut,
        path,
        impersonatedSigner.address,
        deadline,
        {
            value: ethers.parseEther("0.8"),
        }
    );

    await transaction.wait();

    // const receipt = await transaction.wait();
    // const gasCost = receipt.gasUsed * receipt.gasPrice;
    
    // let's log it
    console.log("================AFTER=================");

    // Get them
    const WhalesUsdcBalanceAfter = await UsdcContractInstance.balanceOf(impersonatedSigner.address);
    const WhalesEthBalanceAfter = await ethers.provider.getBalance(impersonatedSigner.address);

    console.log("WETH balance after swap", ethers.formatEther(WhalesEthBalanceAfter));
    console.log("USDC balance after swap", ethers.formatUnits(WhalesUsdcBalanceAfter, 6));

    // let's log the differences
    console.log("=================DIFFERENCES======================");
    const WhalesEthBalanceDifferences = WhalesWethBalanceBefore - WhalesEthBalanceAfter;
    const WhalesUsdcBalanceDifferences = WhalesUsdcBalanceAfter - WhalesUsdcBalanceBefore;

    console.log("ETH DIFFERENCES", ethers.formatEther(WhalesEthBalanceDifferences));
    console.log("USDC DIFFERENCES", ethers.formatUnits(WhalesUsdcBalanceDifferences, 6));

};

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
})