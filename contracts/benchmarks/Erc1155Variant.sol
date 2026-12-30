// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC1155} from "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";
import {OrchestratorGuard} from "../access/OrchestratorGuard.sol";

contract Erc1155Variant is ERC1155, OrchestratorGuard {
    error UnitsAreLocked(address owner, uint256 batchId);

    mapping(address => mapping(uint256 => uint256)) public lockedUnits;

    constructor(address actorRegistry) ERC1155("") OrchestratorGuard(actorRegistry) {}

    function mintBatch(address to, uint256 batchId, uint256 amount) external onlyOrchestrator {
        _mint(to, batchId, amount, "");
    }

    function reserve(address manufacturer, address escrow, uint256 batchId, uint256 amount) external onlyOrchestrator {
        _safeTransferFrom(manufacturer, escrow, batchId, amount, "");
    }

    function deliver(address escrow, address builder, uint256 batchId, uint256 amount) external onlyOrchestrator {
        _safeTransferFrom(escrow, builder, batchId, amount, "");
    }

    function lock(address owner, uint256 batchId, uint256 amount) external onlyOrchestrator {
        lockedUnits[owner][batchId] += amount;
    }

    function returnToStock(address escrow, address manufacturer, uint256 batchId, uint256 amount) external onlyOrchestrator {
        _safeTransferFrom(escrow, manufacturer, batchId, amount, "");
    }

    function _beforeTokenTransfer(address, address from, address, uint256[] memory ids, uint256[] memory amounts, bytes memory)
        internal
        view
        override
    {
        if (from == address(0)) return;
        for (uint256 i = 0; i < ids.length; i++) {
            if (balanceOf(from, ids[i]) - amounts[i] < lockedUnits[from][ids[i]]) revert UnitsAreLocked(from, ids[i]);
        }
    }
}