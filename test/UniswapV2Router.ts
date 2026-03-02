import * as helpers from "@nomicfoundation/hardhat-network-helpers";
import { loadFixture } from "@nomicfoundation/hardhat-toolbox/network-helpers";
import { expect } from "chai";
import { ethers } from "hardhat";

// ─── Addresses ───────────────────────────────────────────────────────────────
const USDC         = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48"; // 6 decimals
const DAI          = "0x6B175474E89094C44Da98b954EedeAC495271d0F"; // 18 decimals
const WETH         = "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2";
const ROUTER       = "0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D";
const WHALE        = "0x28C6c06298d514Db089934071355E5743bf21d60"; // Binance 14
const USDC_DAI_PAIR = "0xAE461cA67B15dc8dc81CE7615e0320dA1A9aB8D5"; // token0=DAI, token1=USDC
const DAI_WETH_PAIR = "0xA478c2975Ab1Ea89e8196811F51A7B7Ade33eB11";

// ─── Fixtures ─────────────────────────────────────────────────────────────────

async function baseFixture() {
  await helpers.impersonateAccount(WHALE);
  const whale = await ethers.getSigner(WHALE);
  const [signer] = await ethers.getSigners();

  const router    = await ethers.getContractAt("IUniswapV2Router", ROUTER, whale);
  const usdc      = await ethers.getContractAt("IERC20", USDC, whale);
  const dai       = await ethers.getContractAt("IERC20", DAI, whale);
  const lpUsdcDai = await ethers.getContractAt("IERC20", USDC_DAI_PAIR, whale);
  const lpDaiWeth = await ethers.getContractAt("IERC20", DAI_WETH_PAIR, whale);

  return { router, usdc, dai, lpUsdcDai, lpDaiWeth, whale, signer };
}

// Extends baseFixture: whale adds 1000 USDC + 1000 DAI liquidity → gets lpUsdcDai
async function withUsdcDaiLpFixture() {
  const base = await baseFixture();
  const { router, usdc, dai, lpUsdcDai, whale } = base;

  const amountUSDC = ethers.parseUnits("1000", 6);
  const amountDAI  = ethers.parseUnits("1000", 18);
  const deadline   = Math.floor(Date.now() / 1000) + 60 * 10;

  const lpBefore = await lpUsdcDai.balanceOf(whale.address);

  await (await usdc.approve(ROUTER, amountUSDC)).wait();
  await (await dai.approve(ROUTER, amountDAI)).wait();
  await (await router.addLiquidity(
    USDC, DAI, amountUSDC, amountDAI, 0, 0, whale.address, deadline
  )).wait();

  const lpAfter = await lpUsdcDai.balanceOf(whale.address);
  const lpAmount = lpAfter - lpBefore;

  return { ...base, lpAmount };
}

// Extends baseFixture: whale adds 1000 DAI + 0.5 ETH liquidity → gets lpDaiWeth
async function withDaiWethLpFixture() {
  const base = await baseFixture();
  const { router, dai, lpDaiWeth, whale } = base;

  const amountDAI = ethers.parseUnits("1000", 18);
  const deadline  = Math.floor(Date.now() / 1000) + 60 * 10;

  const lpBefore = await lpDaiWeth.balanceOf(whale.address);

  await (await dai.approve(ROUTER, amountDAI)).wait();
  await (await router.addLiquidityETH(
    DAI, amountDAI, 0, 0, whale.address, deadline,
    { value: ethers.parseEther("0.5") }
  )).wait();

  const lpAfter = await lpDaiWeth.balanceOf(whale.address);
  const lpAmount = lpAfter - lpBefore;

  return { ...base, lpAmount };
}

// Extends baseFixture: whale funds signer with DAI; signer adds 1000 DAI + 0.5 ETH liquidity.
// Uses signer (hardhat account[0]) because permit signing requires a known private key.
async function withSignerDaiWethLpFixture() {
  const base = await baseFixture();
  const { dai, whale, signer } = base;

  const amountDAI = ethers.parseUnits("1000", 18);
  const deadline  = Math.floor(Date.now() / 1000) + 60 * 10;

  // Whale funds signer with DAI
  await (await dai.transfer(signer.address, amountDAI)).wait();

  // Signer contract instances
  const daiAsSigner    = await ethers.getContractAt("IERC20", DAI, signer);
  const lpAsSigner     = await ethers.getContractAt("IERC20", DAI_WETH_PAIR, signer);
  const routerAsSigner = await ethers.getContractAt("IUniswapV2Router", ROUTER, signer);

  const lpBefore = await lpAsSigner.balanceOf(signer.address);

  await (await daiAsSigner.approve(ROUTER, amountDAI)).wait();
  await (await routerAsSigner.addLiquidityETH(
    DAI, amountDAI, 0, 0, signer.address, deadline,
    { value: ethers.parseEther("0.5") }
  )).wait();

  const lpAfter = await lpAsSigner.balanceOf(signer.address);
  const lpAmount = lpAfter - lpBefore;

  return { ...base, lpAmount, lpAsSigner, routerAsSigner };
}

// Extends baseFixture: fetches live USDC/DAI reserves for view-function tests
async function viewFixture() {
  const base = await baseFixture();
  const pair = new ethers.Contract(
    USDC_DAI_PAIR,
    ["function getReserves() view returns (uint112, uint112, uint32)"],
    ethers.provider
  );
  const [reserve0, reserve1] = await pair.getReserves();
  // token0=DAI → reserve0=DAI, token1=USDC → reserve1=USDC
  return { ...base, reserve0, reserve1 };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("IUniswapV2Router", function () {

  // ── Group A: Swaps ──────────────────────────────────────────────────────────

  describe("swapExactTokensForTokens", function () {
    it("happy: swaps exact 1000 USDC → DAI", async function () {
      const { router, usdc, dai, whale } = await loadFixture(baseFixture);
      const amountIn = ethers.parseUnits("1000", 6);
      const deadline = Math.floor(Date.now() / 1000) + 60 * 10;

      await (await usdc.approve(ROUTER, amountIn)).wait();

      const usdcBefore = await usdc.balanceOf(whale.address);
      const daiBefore  = await dai.balanceOf(whale.address);

      await (await router.swapExactTokensForTokens(
        amountIn, 0, [USDC, DAI], whale.address, deadline
      )).wait();

      expect(await dai.balanceOf(whale.address)).to.be.gt(daiBefore);
      expect(await usdc.balanceOf(whale.address)).to.be.lt(usdcBefore);
    });

    it("edge: expired deadline reverts", async function () {
      const { router, usdc, whale } = await loadFixture(baseFixture);
      const amountIn = ethers.parseUnits("1000", 6);
      await (await usdc.approve(ROUTER, amountIn)).wait();
      const expired = (await helpers.time.latest()) - 1;

      await expect(
        router.swapExactTokensForTokens(amountIn, 0, [USDC, DAI], whale.address, expired)
      ).to.be.revertedWith("UniswapV2Router: EXPIRED");
    });

    it("edge: amountOutMin impossibly high reverts", async function () {
      const { router, usdc, whale } = await loadFixture(baseFixture);
      const amountIn     = ethers.parseUnits("1000", 6);
      const amountOutMin = ethers.parseUnits("9999", 18);
      const deadline     = Math.floor(Date.now() / 1000) + 60 * 10;
      await (await usdc.approve(ROUTER, amountIn)).wait();

      await expect(
        router.swapExactTokensForTokens(amountIn, amountOutMin, [USDC, DAI], whale.address, deadline)
      ).to.be.revertedWith("UniswapV2Router: INSUFFICIENT_OUTPUT_AMOUNT");
    });
  });

  describe("swapTokensForExactTokens", function () {
    it("happy: receives exactly 1000 DAI", async function () {
      const { router, usdc, dai, whale } = await loadFixture(baseFixture);
      const amountOut  = ethers.parseUnits("1000", 18);
      const amountInMax = ethers.parseUnits("1100", 6);
      const deadline   = Math.floor(Date.now() / 1000) + 60 * 10;

      await (await usdc.approve(ROUTER, amountInMax)).wait();

      const daiBefore = await dai.balanceOf(whale.address);

      await (await router.swapTokensForExactTokens(
        amountOut, amountInMax, [USDC, DAI], whale.address, deadline
      )).wait();

      expect(await dai.balanceOf(whale.address) - daiBefore).to.equal(amountOut);
    });

    it("edge: expired deadline reverts", async function () {
      const { router, usdc, whale } = await loadFixture(baseFixture);
      const amountInMax = ethers.parseUnits("1100", 6);
      await (await usdc.approve(ROUTER, amountInMax)).wait();
      const expired = (await helpers.time.latest()) - 1;

      await expect(
        router.swapTokensForExactTokens(
          ethers.parseUnits("1000", 18), amountInMax, [USDC, DAI], whale.address, expired
        )
      ).to.be.revertedWith("UniswapV2Router: EXPIRED");
    });

    it("edge: amountInMax too low reverts", async function () {
      const { router, usdc, whale } = await loadFixture(baseFixture);
      const amountInMax = ethers.parseUnits("1", 6); // 1 USDC is far too little for 1000 DAI
      const deadline    = Math.floor(Date.now() / 1000) + 60 * 10;
      await (await usdc.approve(ROUTER, amountInMax)).wait();

      await expect(
        router.swapTokensForExactTokens(
          ethers.parseUnits("1000", 18), amountInMax, [USDC, DAI], whale.address, deadline
        )
      ).to.be.revertedWith("UniswapV2Router: EXCESSIVE_INPUT_AMOUNT");
    });
  });

  describe("swapTokensForExactETH", function () {
    it("happy: swaps USDC for exactly 0.3 ETH", async function () {
      const { router, usdc, whale } = await loadFixture(baseFixture);
      const amountOut  = ethers.parseEther("0.3");
      const amountInMax = ethers.parseUnits("800", 6);
      const deadline   = Math.floor(Date.now() / 1000) + 60 * 10;

      await (await usdc.approve(ROUTER, amountInMax)).wait();

      const ethBefore = await ethers.provider.getBalance(whale.address);

      await (await router.swapTokensForExactETH(
        amountOut, amountInMax, [USDC, WETH], whale.address, deadline
      )).wait();

      // gas cost ≈ 0 with initialBaseFeePerGas: 0, so net ETH increases
      expect(await ethers.provider.getBalance(whale.address)).to.be.gt(ethBefore);
    });

    it("edge: expired deadline reverts", async function () {
      const { router, usdc, whale } = await loadFixture(baseFixture);
      const amountInMax = ethers.parseUnits("800", 6);
      await (await usdc.approve(ROUTER, amountInMax)).wait();
      const expired = (await helpers.time.latest()) - 1;

      await expect(
        router.swapTokensForExactETH(
          ethers.parseEther("0.3"), amountInMax, [USDC, WETH], whale.address, expired
        )
      ).to.be.revertedWith("UniswapV2Router: EXPIRED");
    });
  });

  describe("swapETHForExactTokens", function () {
    it("happy: sends ETH and receives exactly 1000 USDC", async function () {
      const { router, usdc, whale } = await loadFixture(baseFixture);
      const amountOut = ethers.parseUnits("1000", 6);
      const deadline  = Math.floor(Date.now() / 1000) + 60 * 10;

      const usdcBefore = await usdc.balanceOf(whale.address);

      await (await router.swapETHForExactTokens(
        amountOut, [WETH, USDC], whale.address, deadline,
        { value: ethers.parseEther("0.8") }
      )).wait();

      expect(await usdc.balanceOf(whale.address) - usdcBefore).to.equal(amountOut);
    });

    it("edge: expired deadline reverts", async function () {
      const { router, whale } = await loadFixture(baseFixture);
      const expired = (await helpers.time.latest()) - 1;

      await expect(
        router.swapETHForExactTokens(
          ethers.parseUnits("1000", 6), [WETH, USDC], whale.address, expired,
          { value: ethers.parseEther("0.8") }
        )
      ).to.be.revertedWith("UniswapV2Router: EXPIRED");
    });
  });

  describe("swapExactETHForTokens", function () {
    it("happy: sends 0.5 ETH and receives DAI", async function () {
      const { router, dai, whale } = await loadFixture(baseFixture);
      const deadline  = Math.floor(Date.now() / 1000) + 60 * 10;
      const daiBefore = await dai.balanceOf(whale.address);

      await (await router.swapExactETHForTokens(
        0, [WETH, DAI], whale.address, deadline,
        { value: ethers.parseEther("0.5") }
      )).wait();

      expect(await dai.balanceOf(whale.address)).to.be.gt(daiBefore);
    });

    it("edge: expired deadline reverts", async function () {
      const { router, whale } = await loadFixture(baseFixture);
      const expired = (await helpers.time.latest()) - 1;

      await expect(
        router.swapExactETHForTokens(
          0, [WETH, DAI], whale.address, expired,
          { value: ethers.parseEther("0.5") }
        )
      ).to.be.revertedWith("UniswapV2Router: EXPIRED");
    });
  });

  // ── Group B: Add Liquidity ──────────────────────────────────────────────────

  describe("addLiquidity", function () {
    it("happy: LP balance increases and token balances decrease", async function () {
      const { router, usdc, dai, lpUsdcDai, whale } = await loadFixture(baseFixture);
      const amountUSDC = ethers.parseUnits("1000", 6);
      const amountDAI  = ethers.parseUnits("1000", 18);
      const deadline   = Math.floor(Date.now() / 1000) + 60 * 10;

      await (await usdc.approve(ROUTER, amountUSDC)).wait();
      await (await dai.approve(ROUTER, amountDAI)).wait();

      const lpBefore   = await lpUsdcDai.balanceOf(whale.address);
      const usdcBefore = await usdc.balanceOf(whale.address);
      const daiBefore  = await dai.balanceOf(whale.address);

      await (await router.addLiquidity(
        USDC, DAI, amountUSDC, amountDAI, 0, 0, whale.address, deadline
      )).wait();

      expect(await lpUsdcDai.balanceOf(whale.address)).to.be.gt(lpBefore);
      expect(await usdc.balanceOf(whale.address)).to.be.lt(usdcBefore);
      expect(await dai.balanceOf(whale.address)).to.be.lt(daiBefore);
    });

    it("edge: expired deadline reverts", async function () {
      const { router, usdc, dai, whale } = await loadFixture(baseFixture);
      const amountUSDC = ethers.parseUnits("1000", 6);
      const amountDAI  = ethers.parseUnits("1000", 18);
      await (await usdc.approve(ROUTER, amountUSDC)).wait();
      await (await dai.approve(ROUTER, amountDAI)).wait();
      const expired = (await helpers.time.latest()) - 1;

      await expect(
        router.addLiquidity(USDC, DAI, amountUSDC, amountDAI, 0, 0, whale.address, expired)
      ).to.be.revertedWith("UniswapV2Router: EXPIRED");
    });
  });

  describe("addLiquidityETH", function () {
    it("happy: LP balance increases", async function () {
      const { router, dai, lpDaiWeth, whale } = await loadFixture(baseFixture);
      const amountDAI = ethers.parseUnits("1000", 18);
      const deadline  = Math.floor(Date.now() / 1000) + 60 * 10;

      await (await dai.approve(ROUTER, amountDAI)).wait();

      const lpBefore = await lpDaiWeth.balanceOf(whale.address);

      await (await router.addLiquidityETH(
        DAI, amountDAI, 0, 0, whale.address, deadline,
        { value: ethers.parseEther("0.5") }
      )).wait();

      expect(await lpDaiWeth.balanceOf(whale.address)).to.be.gt(lpBefore);
    });

    it("edge: expired deadline reverts", async function () {
      const { router, dai, whale } = await loadFixture(baseFixture);
      const amountDAI = ethers.parseUnits("1000", 18);
      await (await dai.approve(ROUTER, amountDAI)).wait();
      const expired = (await helpers.time.latest()) - 1;

      await expect(
        router.addLiquidityETH(
          DAI, amountDAI, 0, 0, whale.address, expired,
          { value: ethers.parseEther("0.5") }
        )
      ).to.be.revertedWith("UniswapV2Router: EXPIRED");
    });
  });

  // ── Group C: Remove Liquidity ───────────────────────────────────────────────

  describe("removeLiquidity", function () {
    it("happy: USDC and DAI increase, LP goes to 0", async function () {
      const { router, usdc, dai, lpUsdcDai, whale, lpAmount } =
        await loadFixture(withUsdcDaiLpFixture);
      const deadline = Math.floor(Date.now() / 1000) + 60 * 10;

      await (await lpUsdcDai.approve(ROUTER, lpAmount)).wait();

      const usdcBefore = await usdc.balanceOf(whale.address);
      const daiBefore  = await dai.balanceOf(whale.address);

      await (await router.removeLiquidity(
        USDC, DAI, lpAmount, 0, 0, whale.address, deadline
      )).wait();

      expect(await usdc.balanceOf(whale.address)).to.be.gt(usdcBefore);
      expect(await dai.balanceOf(whale.address)).to.be.gt(daiBefore);
      expect(await lpUsdcDai.balanceOf(whale.address)).to.equal(0n);
    });

    it("edge: expired deadline reverts", async function () {
      const { router, lpUsdcDai, whale, lpAmount } =
        await loadFixture(withUsdcDaiLpFixture);
      await (await lpUsdcDai.approve(ROUTER, lpAmount)).wait();
      const expired = (await helpers.time.latest()) - 1;

      await expect(
        router.removeLiquidity(USDC, DAI, lpAmount, 0, 0, whale.address, expired)
      ).to.be.revertedWith("UniswapV2Router: EXPIRED");
    });

    it("edge: amountAMin too high reverts", async function () {
      const { router, lpUsdcDai, whale, lpAmount } =
        await loadFixture(withUsdcDaiLpFixture);
      const deadline   = Math.floor(Date.now() / 1000) + 60 * 10;
      const amountAMin = ethers.parseUnits("9999", 6); // impossible: far more than LP is worth

      await (await lpUsdcDai.approve(ROUTER, lpAmount)).wait();

      await expect(
        router.removeLiquidity(USDC, DAI, lpAmount, amountAMin, 0, whale.address, deadline)
      ).to.be.revertedWith("UniswapV2Router: INSUFFICIENT_A_AMOUNT");
    });
  });

  describe("removeLiquidityETH", function () {
    it("happy: DAI balance increases and LP goes to 0", async function () {
      const { router, dai, lpDaiWeth, whale, lpAmount } =
        await loadFixture(withDaiWethLpFixture);
      const deadline = Math.floor(Date.now() / 1000) + 60 * 10;

      await (await lpDaiWeth.approve(ROUTER, lpAmount)).wait();

      const daiBefore = await dai.balanceOf(whale.address);

      await (await router.removeLiquidityETH(
        DAI, lpAmount, 0, 0, whale.address, deadline
      )).wait();

      expect(await dai.balanceOf(whale.address)).to.be.gt(daiBefore);
      expect(await lpDaiWeth.balanceOf(whale.address)).to.equal(0n);
    });

    it("edge: expired deadline reverts", async function () {
      const { router, lpDaiWeth, whale, lpAmount } =
        await loadFixture(withDaiWethLpFixture);
      await (await lpDaiWeth.approve(ROUTER, lpAmount)).wait();
      const expired = (await helpers.time.latest()) - 1;

      await expect(
        router.removeLiquidityETH(DAI, lpAmount, 0, 0, whale.address, expired)
      ).to.be.revertedWith("UniswapV2Router: EXPIRED");
    });
  });

  describe("removeLiquidityETHWithPermit", function () {
    it("happy: DAI increases and LP goes to 0 (no prior approve)", async function () {
      const { signer, lpAmount, lpAsSigner, routerAsSigner } =
        await loadFixture(withSignerDaiWethLpFixture);
      const deadline = Math.floor(Date.now() / 1000) + 60 * 10;

      const daiAsSigner = await ethers.getContractAt("IERC20", DAI, signer);
      const daiBefore   = await daiAsSigner.balanceOf(signer.address);

      // Build EIP-2612 permit — sign with chainId: 1 to match the pair's
      // DOMAIN_SEPARATOR (computed on mainnet at deployment time)
      const pairWithNonces = new ethers.Contract(
        DAI_WETH_PAIR,
        ["function nonces(address) view returns (uint256)"],
        ethers.provider
      );
      const nonce = await pairWithNonces.nonces(signer.address);

      const domain = {
        name: "Uniswap V2",
        version: "1",
        chainId: 1,
        verifyingContract: DAI_WETH_PAIR,
      };
      const types = {
        Permit: [
          { name: "owner",    type: "address" },
          { name: "spender",  type: "address" },
          { name: "value",    type: "uint256" },
          { name: "nonce",    type: "uint256" },
          { name: "deadline", type: "uint256" },
        ],
      };
      const permitValues = {
        owner:    signer.address,
        spender:  ROUTER,
        value:    lpAmount,
        nonce,
        deadline: BigInt(deadline),
      };

      const sig = await signer.signTypedData(domain, types, permitValues);
      const { v, r, s } = ethers.Signature.from(sig);

      // No prior LP approve — the router calls permit() internally
      await (await routerAsSigner.removeLiquidityETHWithPermit(
        DAI, lpAmount, 0, 0, signer.address, deadline,
        false, v, r, s
      )).wait();

      expect(await daiAsSigner.balanceOf(signer.address)).to.be.gt(daiBefore);
      expect(await lpAsSigner.balanceOf(signer.address)).to.equal(0n);
    });
  });

  // ── Group D: View / Pure ────────────────────────────────────────────────────
  // USDC/DAI pair: reserve0 = DAI, reserve1 = USDC

  describe("quote", function () {
    it("happy: returns proportional DAI amount ≈ 1000e18 for 1000 USDC in", async function () {
      const { router, reserve0, reserve1 } = await loadFixture(viewFixture);
      const amountIn = ethers.parseUnits("1000", 6);
      const result   = await router.quote(amountIn, reserve1, reserve0);

      expect(result).to.be.gt(0n);
      // USDC and DAI are near parity: within 5% of 1000e18
      const expected = ethers.parseUnits("1000", 18);
      expect(result).to.be.gt((expected * 95n) / 100n);
      expect(result).to.be.lt((expected * 105n) / 100n);
    });

    it("edge: zero reserveIn reverts", async function () {
      const { router, reserve0 } = await loadFixture(viewFixture);
      await expect(
        router.quote(ethers.parseUnits("1000", 6), 0n, reserve0)
      ).to.be.revertedWith("UniswapV2Library: INSUFFICIENT_LIQUIDITY");
    });

    it("edge: zero amountIn reverts", async function () {
      const { router, reserve0, reserve1 } = await loadFixture(viewFixture);
      await expect(
        router.quote(0n, reserve1, reserve0)
      ).to.be.revertedWith("UniswapV2Library: INSUFFICIENT_AMOUNT");
    });
  });

  describe("getAmountOut", function () {
    it("happy: result < quote result (0.3% fee deducted)", async function () {
      const { router, reserve0, reserve1 } = await loadFixture(viewFixture);
      const amountIn    = ethers.parseUnits("1000", 6);
      const quoteResult = await router.quote(amountIn, reserve1, reserve0);
      const amountOut   = await router.getAmountOut(amountIn, reserve1, reserve0);

      expect(amountOut).to.be.gt(0n);
      expect(amountOut).to.be.lt(quoteResult);
    });

    it("edge: zero amountIn reverts", async function () {
      const { router, reserve0, reserve1 } = await loadFixture(viewFixture);
      await expect(
        router.getAmountOut(0n, reserve1, reserve0)
      ).to.be.revertedWith("UniswapV2Library: INSUFFICIENT_INPUT_AMOUNT");
    });
  });

  describe("getAmountIn", function () {
    it("happy: result > quote result (more input required due to fee)", async function () {
      const { router, reserve0, reserve1 } = await loadFixture(viewFixture);
      const amountOut = ethers.parseUnits("1000", 18);
      // quote: proportional USDC for 1000 DAI at ideal rate (no fee)
      const quoteResult = await router.quote(amountOut, reserve0, reserve1);
      // getAmountIn: actual USDC needed to receive 1000 DAI (includes fee)
      const amountIn = await router.getAmountIn(amountOut, reserve1, reserve0);

      expect(amountIn).to.be.gt(quoteResult);
    });

    it("edge: zero amountOut reverts", async function () {
      const { router, reserve0, reserve1 } = await loadFixture(viewFixture);
      await expect(
        router.getAmountIn(0n, reserve1, reserve0)
      ).to.be.revertedWith("UniswapV2Library: INSUFFICIENT_OUTPUT_AMOUNT");
    });
  });

  describe("getAmountsOut", function () {
    it("happy: returns [amountIn, >0] for USDC → DAI", async function () {
      const { router } = await loadFixture(viewFixture);
      const amountIn = ethers.parseUnits("1000", 6);
      const amounts  = await router.getAmountsOut(amountIn, [USDC, DAI]);

      expect(amounts.length).to.equal(2);
      expect(amounts[0]).to.equal(amountIn);
      expect(amounts[1]).to.be.gt(0n);
    });
  });

  describe("getAmountsIn", function () {
    it("happy: returns [>0, amountOut] for USDC → DAI", async function () {
      const { router } = await loadFixture(viewFixture);
      const amountOut = ethers.parseUnits("1000", 18);
      const amounts   = await router.getAmountsIn(amountOut, [USDC, DAI]);

      expect(amounts.length).to.equal(2);
      expect(amounts[1]).to.equal(amountOut);
      expect(amounts[0]).to.be.gt(0n);
    });
  });
});
