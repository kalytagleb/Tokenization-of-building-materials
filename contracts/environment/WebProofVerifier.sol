// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IAccessControl} from "@openzeppelin/contracts/access/IAccessControl.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";

import {OrchestratorGuard} from "../access/OrchestratorGuard.sol";
import {Roles} from "../access/Roles.sol";

contract WebProofVerifier is OrchestratorGuard, EIP712 {
    struct EnvironmentalProof {
        uint32 batchId;
        bytes32[] indicatorIds;
        uint128[] values;
        uint48 validUntil;
        bytes32 sourceHash;
        bytes32 evidenceHash;
        uint48 issuedAt;
        uint48 deadline;
    }

    bytes32 public constant PROOF_TYPEHASH = keccak256(
        "EnvironmentalProof(uint32 batchId,bytes32[] indicatorIds,uint128[] values,uint48 validUntil,bytes32 sourceHash,bytes32 evidenceHash,uint48 issuedAt,uint48 deadline)"
    );

    mapping(address => bool) public isAttestor;
    uint8 public attestorCount;
    uint8 public threshold;
    mapping(bytes32 => bool) public used;

    event AttestorAdded(address indexed attestor);
    event AttestorRemoved(address indexed attestor);
    event ThresholdChanged(uint8 threshold);

    error NotAdmin(address caller);
    error AlreadyAttestor(address attestor);
    error NotAnAttestor(address attestor);
    error BadThreshold(uint8 threshold, uint8 attestorCount);
    error NotEnoughSignatures(uint256 got, uint8 needed);
    error SignerNotAttestor(address signer);
    error SignersNotSorted();
    error ProofFromTheFuture(uint48 issuedAt);
    error ProofExpired(uint48 deadline);
    error ProofAlreadyUsed(bytes32 digest);

    constructor(address actorRegistry, uint8 initialThreshold)
        OrchestratorGuard(actorRegistry)
        EIP712("MaterialPassportWebProof", "1")
    {
        if (initialThreshold == 0) revert BadThreshold(initialThreshold, 0);
        threshold = initialThreshold;
    }

    modifier onlyAdmin() {
        if (!actors.hasRole(0x00, msg.sender)) revert NotAdmin(msg.sender);
        _;
    }

    function addAttestor(address attestor) external onlyAdmin {
        if (isAttestor[attestor]) revert AlreadyAttestor(attestor);
        isAttestor[attestor] = true;
        attestorCount += 1;
        emit AttestorAdded(attestor);
    }

    function removeAttestor(address attestor) external onlyAdmin {
        if (!isAttestor[attestor]) revert NotAnAttestor(attestor);
        if (attestorCount - 1 < threshold) revert BadThreshold(threshold, attestorCount - 1);
        isAttestor[attestor] = false;
        attestorCount -= 1;
        emit AttestorRemoved(attestor);
    }

    function setThreshold(uint8 newThreshold) external onlyAdmin {
        if (newThreshold == 0 || newThreshold > attestorCount) revert BadThreshold(newThreshold, attestorCount);
        threshold = newThreshold;
        emit ThresholdChanged(newThreshold);
    }

    function hashProof(EnvironmentalProof calldata proof) public view returns (bytes32) {
        return _hashTypedDataV4(
            keccak256(
                abi.encode(
                    PROOF_TYPEHASH,
                    proof.batchId,
                    keccak256(abi.encodePacked(proof.indicatorIds)),
                    keccak256(abi.encodePacked(proof.values)),
                    proof.validUntil,
                    proof.sourceHash,
                    proof.evidenceHash,
                    proof.issuedAt,
                    proof.deadline
                )
            )
        );
    }

    function consume(EnvironmentalProof calldata proof, bytes[] calldata signatures)
        external
        onlyOrchestrator
        returns (bytes32 digest)
    {
        if (proof.issuedAt > block.timestamp) revert ProofFromTheFuture(proof.issuedAt);
        if (proof.deadline < block.timestamp) revert ProofExpired(proof.deadline);
        if (signatures.length < threshold) revert NotEnoughSignatures(signatures.length, threshold);

        digest = hashProof(proof);
        if (used[digest]) revert ProofAlreadyUsed(digest);

        address previous = address(0);
        for (uint256 i=0; i<signatures.length; i++) {
            address signer = ECDSA.recover(digest, signatures[i]);
            if (!isAttestor[signer]) revert SignerNotAttestor(signer);
            if (signer <= previous) revert SignersNotSorted();
            previous = signer;
        }

        used[digest] = true;
    }
}