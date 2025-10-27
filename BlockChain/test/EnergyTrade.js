const { expect } = require("chai");
const { ethers } = require("hardhat");

/**
 * @dev Test suite for the EnergyTrade contract.
 */
describe("EnergyTrade", function () {
  // We define variables here that will be used across multiple tests.
  let energyTrade;
  let owner, buyer;

  /**
   * @dev This hook runs once before each test case (it block).
   * It deploys a fresh instance of the contract for each test to ensure isolation.
   */
  beforeEach(async function () {
    // Get test accounts provided by Hardhat.
    // 'owner' will be the deployer and first seller.
    // 'buyer' will be the first buyer.
    [owner, buyer] = await ethers.getSigners();

    // Get the contract factory for "EnergyTrade".
    const EnergyTrade = await ethers.getContractFactory("EnergyTrade");
    // Deploy a new instance of the contract.
    energyTrade = await EnergyTrade.deploy();
    // Wait for deployment to be mined (works well with ethers v6 + Hardhat)
    await energyTrade.waitForDeployment();
  });

  // Test case 1: Test the offer creation functionality.
  it("Should allow a user to create a new energy offer", async function () {
  const amount = 100n; // 100 Watt-hours (BigInt for ethers v6/Hardhat)
    const price = ethers.parseEther("0.1"); // Price is 0.1 ETH in Wei

    // 'owner' account calls the createOffer function.
    await energyTrade.createOffer(amount, price);

    // Retrieve the offer we just created (it will have an ID of 0).
    const offer = await energyTrade.offers(0);

    // --- Assertions ---
    // We use 'expect' to check if the contract's state is what we want it to be.
    expect(offer.seller).to.equal(owner.address);
    expect(offer.amount).to.equal(amount);
    expect(offer.price).to.equal(price);
    expect(offer.isAvailable).to.be.true; // The offer should be available.
  });

  // Test case 2: Test the complete buying process.
  it("Should allow a user to buy an energy offer", async function () {
  const amount = 100n;
    const price = ethers.parseEther("0.1");

    // Step 1: Owner creates the offer first.
    await energyTrade.createOffer(amount, price);

    // Get the seller's balance before the purchase.
    const sellerInitialBalance = await ethers.provider.getBalance(owner.address);

    // Step 2: 'buyer' account connects to the contract and calls buyEnergy.
    // We must send the exact 'price' along with the transaction.
    await energyTrade.connect(buyer).buyEnergy(0, { value: price });
    
    // --- Assertions ---
    // Retrieve the offer again to check its updated state.
    const offer = await energyTrade.offers(0);
    expect(offer.isAvailable).to.be.false; // Offer should now be unavailable.

    // Check if the seller's balance has increased by the price of the offer.
    const sellerFinalBalance = await ethers.provider.getBalance(owner.address);
    expect(sellerFinalBalance).to.equal(sellerInitialBalance + price);
  });
});