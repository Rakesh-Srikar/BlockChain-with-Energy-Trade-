// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title EnergyTrade
 * @dev A smart contract for a simple peer-to-peer energy trading platform.
 */
contract EnergyTrade {

    // Defines the structure for every energy offer listed on the market.
    struct EnergyOffer {
        uint id;                  // A unique ID for the offer.
        address payable seller;   // The address of the energy seller.
        uint amount;              // The amount of energy in Watt-hours (Wh).
        uint price;               // The price in Wei (the smallest unit of Ether).
        bool isAvailable;         // A flag to see if the offer can still be bought.
    }

    uint public nextOfferId;

    // A mapping to store and retrieve offers by their unique ID.
    // 'public' creates a getter function to view offers.
    mapping(uint => EnergyOffer) public offers;

    // Events to notify the frontend application when important actions occur.
    event OfferCreated(uint id, address seller, uint amount, uint price);
    event OfferSold(uint id, address buyer, uint price);

    /**
     * @dev Allows a user to create a new energy offer and list it on the market.
     * @param _amount The amount of energy to sell (in Wh).
     * @param _price The price of the energy (in Wei).
     */
    function createOffer(uint _amount, uint _price) public {
        // Require that the amount and price are greater than zero.
        require(_amount > 0, "Energy amount must be greater than 0");
        require(_price > 0, "Price must be greater than 0");

        // Create the new offer and store it in the 'offers' mapping.
        offers[nextOfferId] = EnergyOffer({
            id: nextOfferId,
            seller: payable(msg.sender),
            amount: _amount,
            price: _price,
            isAvailable: true
        });
        
        // Emit an event to notify listeners that a new offer was made.
        emit OfferCreated(nextOfferId, msg.sender, _amount, _price);
        
        // Increment the ID for the next offer.
        nextOfferId++;
    }

    /**
     * @dev Allows a user to buy an available energy offer.
     * @param _offerId The ID of the offer they want to purchase.
     */
    function buyEnergy(uint _offerId) public payable {
        // Retrieve the specific offer from storage for easier access.
        EnergyOffer storage offer = offers[_offerId];

        // --- Security Checks ---
        // 1. Ensure the offer exists and is still available.
        require(offer.isAvailable, "Offer is no longer available.");
        // 2. Ensure the buyer sent the exact payment amount.
        require(msg.value == offer.price, "Incorrect payment amount sent.");
        // 3. Prevent the seller from buying their own offer.
        require(msg.sender != offer.seller, "Seller cannot buy their own offer.");

        // --- State Updates ---
        // Mark the offer as sold and no longer available.
        offer.isAvailable = false;
        
        // Transfer the payment (Ether) to the seller's address.
        offer.seller.transfer(msg.value); 

        // Emit an event to notify listeners that the offer was sold.
        emit OfferSold(_offerId, msg.sender, offer.price);
    }
}