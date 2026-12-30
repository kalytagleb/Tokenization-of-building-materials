// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {OrchestratorGuard} from "../access/OrchestratorGuard.sol";

contract Erc6909Variant is OrchestratorGuard {
    error UnitsAreLocked(address owner, uint256 id);
    error InsufficientBalance(address owner, uint256 id);

    event Transfer(address caller, address indexed sender, address indexed receiver, uint256 indexed id, uint256 amount);

    mapping(address => mapping(uint256 => uint256)) public balanceOf;
    mapping(address => mapping(uint256 => uint256)) public lockedUnits;

    constructor(address actorRegistry) OrchestratorGuard(actorRegistry) {}

    function mintBatch(address to, uint256 batchId, uint256 amount) external onlyOrchestrator {
        balanceOf[to][batchId] += amount;
        emit Transfer(msg.sender, address(0), to, batchId, amount);
    }

    function reserve(address manufacturer, address escrow, uint256 batchId, uint256 amount) external onlyOrchestrator {
        _move(manufacturer, escrow, batchId, amount);
    }

    function deliver(address escrow, address builder, uint256 batchId, uint256 amount) external onlyOrchestrator {
        _move(escrow, builder, batchId, amount);
    }

    function lock(address owner, uint256 batchId, uint256 amount) external onlyOrchestrator {
        lockedUnits[owner][batchId] += amount;
    }

    function returnToStock(address escrow, address manufacturer, uint256 batchId, uint256 amount) external onlyOrchestrator {
        _move(escrow, manufacturer, batchId, amount);
    }

    function _move(address from, address to, uint256 id, uint256 amount) private {
        uint256 balance = balanceOf[from][id];
        if (balance < amount) revert InsufficientBalance(from, id);
        if (balance - amount < lockedUnits[from][id]) revert UnitsAreLocked(from, id);
        unchecked {
            balanceOf[from][id] = balance - amount;
        }
        balanceOf[to][id] += amount;
        emit Transfer(msg.sender, from, to, id, amount);
    }
}