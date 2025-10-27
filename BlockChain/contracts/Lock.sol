// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title Lock
 * @dev Simple contract used by the Ignition module for demonstration.
 * The constructor accepts an unlock time and is payable so ignition can fund it on deploy.
 */
contract Lock {
    uint public unlockTime;
    address payable public owner;

    constructor(uint _unlockTime) payable {
        require(_unlockTime > block.timestamp, "Unlock time should be in the future");
        unlockTime = _unlockTime;
        owner = payable(msg.sender);
    }

    function withdraw() public {
        require(block.timestamp >= unlockTime, "Not yet unlocked");
        require(msg.sender == owner, "Not owner");
        payable(msg.sender).transfer(address(this).balance);
    }
}
